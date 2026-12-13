import { useCallback, useMemo } from 'react'
import { arrayUnion, collection, doc, runTransaction, serverTimestamp, type DocumentReference, type Transaction } from 'firebase/firestore'
import { db } from '../firebase/config'
import { useCollection } from './useCollection'
import { logActivity, removeDoc, saveDoc, updateDocHelper } from '../firebase/firestore'
import { useAuthStore } from '../stores/authStore'
import { toLocalISODate } from '../utils/date'
import { currentTimeHHMM } from '../utils/clinicalPrint'
import { applyDelta, quantityText, type Quantity } from '../utils/stock'
import type { Medication, MedicationInput, MedicationMovement, MovementType } from '../types/medication'
import type { RecordEntry } from '../types/medicalRecord'

type MovementExtra = Partial<Pick<MedicationMovement, 'patientId' | 'patientName' | 'recordId' | 'entryId' | 'note'>>

export interface DeliveryInput {
  medication: Medication
  quantity: Quantity
  patientId: string
  patientName: string
  note: string
  /** Si la entrega sale de una prescripción de la evolución 005. */
  prescription?: { entry: RecordEntry; index: number }
}

const medRef = (id: string) => doc(db, 'medications', id)

async function readStock(tx: Transaction, ref: DocumentReference): Promise<Quantity> {
  const snap = await tx.get(ref)
  if (!snap.exists()) throw new Error('El producto ya no existe.')
  const data = snap.data()
  return { boxes: Number(data.boxes) || 0, units: Number(data.units) || 0 }
}

function writeMovement(tx: Transaction, med: Medication, type: MovementType, delta: Quantity, extra: MovementExtra) {
  const user = useAuthStore.getState().user
  tx.set(doc(collection(db, 'medicationMovements')), {
    centerId: useAuthStore.getState().currentCenter,
    medicationId: med.id,
    medicationName: med.name,
    type,
    boxes: delta.boxes,
    units: delta.units,
    patientId: null,
    patientName: null,
    recordId: null,
    entryId: null,
    note: '',
    ...extra,
    date: toLocalISODate(new Date()),
    time: currentTimeHHMM(),
    userId: user?.uid ?? null,
    userName: user?.name ?? null,
    createdAt: serverTimestamp(),
  })
}

const log = (message: string, submessage: string, refId: string) =>
  logActivity({ type: 'inventory', message, submessage, refId, color: 'bg-teal-500', icon: '💊' })

/** Cambia el stock y anota el movimiento en una sola transacción, sobre el stock
 * ACTUAL del servidor: dos personas a la vez no se pisan ni queda en negativo. */
async function move(
  med: Medication,
  type: MovementType,
  change: (current: Quantity) => Quantity,
  extra: MovementExtra = {},
  fields: Record<string, unknown> = {},
) {
  await runTransaction(db, async (tx) => {
    const ref = medRef(med.id)
    const current = await readStock(tx, ref)
    const delta = change(current)
    const next = applyDelta(current, delta)
    tx.update(ref, { ...next, ...fields, updatedAt: serverTimestamp() })
    writeMovement(tx, med, type, delta, extra)
  })
}

export function useMedications() {
  const { data, loading, error } = useCollection<Medication>('medications')
  const medications = useMemo(() => [...data].sort((a, b) => a.name.localeCompare(b.name, 'es')), [data])

  const create = useCallback(async (input: MedicationInput) => {
    const id = await saveDoc('medications', input)
    await log('Producto agregado al inventario', `${input.name} — ${quantityText(input.boxes, input.units)}`, id)
  }, [])

  /** Datos del producto (no cantidades: esas solo cambian con movimientos). */
  const updateInfo = useCallback(async (id: string, input: Omit<MedicationInput, 'boxes' | 'units'>) => {
    await updateDocHelper('medications', id, { ...input })
  }, [])

  const remove = useCallback(async (med: Medication) => {
    await removeDoc('medications', med.id)
    await log('Producto eliminado del inventario', med.name, med.id)
  }, [])

  const receive = useCallback(async (med: Medication, quantity: Quantity, note: string) => {
    await move(med, 'ingreso', () => quantity, { note })
    await log('Ingreso de medicación', `${med.name} — ${quantityText(quantity.boxes, quantity.units)}`, med.id)
  }, [])

  const openBox = useCallback(async (med: Medication, unitsPerBox: number) => {
    await move(med, 'abrir_caja', () => ({ boxes: -1, units: unitsPerBox }), {}, { unitsPerBox })
    await log('Caja abierta', `${med.name} — ${unitsPerBox} und`, med.id)
  }, [])

  const adjust = useCallback(async (med: Medication, target: Quantity, note: string) => {
    await move(med, 'ajuste', (c) => ({ boxes: target.boxes - c.boxes, units: target.units - c.units }), { note })
    await log('Ajuste de inventario', `${med.name} — queda ${quantityText(target.boxes, target.units)} · ${note}`, med.id)
  }, [])

  /** Entrega a un paciente. Con prescripción, en el mismo paso marca "administrado"
   * y agrega la nota de enfermería en la evolución. */
  const deliver = useCallback(async ({ medication, quantity, patientId, patientName, note, prescription }: DeliveryInput) => {
    const user = useAuthStore.getState().user
    const delta = { boxes: -quantity.boxes, units: -quantity.units }
    const amount = quantityText(quantity.boxes, quantity.units)
    await runTransaction(db, async (tx) => {
      const ref = medRef(medication.id)
      const entry = prescription?.entry
      const entryRef = entry ? doc(db, 'medicalRecords', entry.recordId, 'entries', entry.id) : null
      // Firestore exige todas las lecturas antes de la primera escritura.
      const current = await readStock(tx, ref)
      const entrySnap = entryRef ? await tx.get(entryRef) : null
      const next = applyDelta(current, delta)

      if (prescription && entry && entryRef) {
        if (!entrySnap?.exists()) throw new Error('La evolución ya no existe.')
        const list = (entrySnap.data().prescripciones ?? []) as NonNullable<RecordEntry['prescripciones']>
        const target = list[prescription.index]
        if (target?.medicamento !== entry.prescripciones?.[prescription.index]?.medicamento) {
          throw new Error('La prescripción cambió mientras tanto. Revise la lista e intente de nuevo.')
        }
        tx.update(entryRef, {
          prescripciones: list.map((p, i) => (i === prescription.index ? { ...p, administrado: true } : p)),
          notasEnfermeria: arrayUnion({
            id: crypto.randomUUID(),
            fecha: toLocalISODate(new Date()),
            hora: currentTimeHHMM(),
            texto: `Entregado: ${amount} de ${medication.name}.${note ? ` ${note}` : ''}`,
            autorId: user?.uid ?? null,
            autorNombre: user?.name ?? null,
          }),
          updatedAt: serverTimestamp(),
        })
      }

      tx.update(ref, { ...next, updatedAt: serverTimestamp() })
      writeMovement(tx, medication, 'entrega', delta, {
        patientId,
        patientName,
        note,
        recordId: entry?.recordId ?? null,
        entryId: entry?.id ?? null,
      })
    })
    await log('Medicación entregada', `${patientName} — ${amount} de ${medication.name}`, medication.id)
  }, [])

  return { medications, loading, error, create, updateInfo, remove, receive, openBox, adjust, deliver }
}

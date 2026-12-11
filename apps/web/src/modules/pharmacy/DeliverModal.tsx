import { useState } from 'react'
import Modal from '../../components/ui/Modal'
import PatientSelect from '../../components/ui/PatientSelect'
import { useMedications } from '../../hooks/useMedications'
import { usePatients } from '../../hooks/usePatients'
import { useToast } from '../../components/ui/ToastProvider'
import { quantityText } from '../../utils/stock'
import { toLocalISODate } from '../../utils/date'
import type { Medication } from '../../types/medication'
import type { RecordEntry } from '../../types/medicalRecord'

interface Props {
  onClose: () => void
  /** Producto ya elegido (desde la lista de stock). */
  medicationId?: string
  patientId?: string
  prescription?: { entry: RecordEntry; index: number }
}

const firstWord = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? ''

/** Producto que se puede preseleccionar sin riesgo: el de nombre idéntico o, si no,
 * el ÚNICO que empieza igual. Con dudas ("Digeril" / "Digeril Forte") elige la persona. */
function suggest(list: Medication[], prescribed: string): Medication | undefined {
  if (!prescribed.trim()) return undefined
  const exact = list.find((m) => m.name.trim().toLowerCase() === prescribed.trim().toLowerCase())
  if (exact) return exact
  const similar = list.filter((m) => firstWord(m.name) === firstWord(prescribed))
  return similar.length === 1 ? similar[0] : undefined
}

/** Se monta solo mientras está abierto, así empieza siempre en blanco. */
export default function DeliverModal({ onClose, medicationId, patientId, prescription }: Props) {
  const { medications, loading, deliver } = useMedications()
  const { patients } = usePatients()
  const toast = useToast()
  const prescribed = prescription?.entry.prescripciones?.[prescription.index]?.medicamento ?? ''

  const [chosen, setChosen] = useState(medicationId ?? '')
  const [patient, setPatient] = useState<string | null>(patientId ?? null)
  const [quantity, setQuantity] = useState(1)
  const [kind, setKind] = useState<'units' | 'boxes'>('units')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const suggested = suggest(medications, prescribed)
  const med: Medication | undefined = medications.find((m) => m.id === (chosen || suggested?.id))
  const expired = Boolean(med?.expiryDate && med.expiryDate < toLocalISODate(new Date()))
  const patientName = patients.find((p) => p.id === patient)?.name

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!med || !patient || !patientName || expired || !Number.isInteger(quantity) || quantity < 1) return
    setSaving(true)
    try {
      await deliver({
        medication: med,
        quantity: { boxes: kind === 'boxes' ? quantity : 0, units: kind === 'units' ? quantity : 0 },
        patientId: patient,
        patientName,
        note: note.trim(),
        prescription,
      })
      toast.success('Entrega registrada y stock actualizado.')
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar la entrega.')
      setSaving(false)
    }
  }

  return (
    <Modal open title="Entregar medicación" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {prescribed && (
          <p className="text-sm text-slate-600">
            Prescrito: <strong>{prescribed}</strong>
          </p>
        )}
        <div>
          <label className="form-label">Producto del stock *</label>
          <select value={med?.id ?? ''} onChange={(e) => setChosen(e.target.value)} className="form-input" required>
            <option value="">{loading ? 'Cargando…' : 'Seleccione…'}</option>
            {medications.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — hay {quantityText(m.boxes, m.units)}
              </option>
            ))}
          </select>
          {expired && (
            <p className="mt-1 text-sm font-semibold text-red-700">Producto vencido ({med?.expiryDate}): no se puede entregar.</p>
          )}
        </div>
        {!prescription && (
          <div>
            <label className="form-label">Paciente *</label>
            <PatientSelect patients={patients} value={patient} onChange={setPatient} required />
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Cantidad *</label>
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="form-input"
              required
            />
          </div>
          <div>
            <label className="form-label">En</label>
            <select value={kind} onChange={(e) => setKind(e.target.value as 'units' | 'boxes')} className="form-input">
              <option value="units">Unidades sueltas</option>
              <option value="boxes">Cajas completas</option>
            </select>
          </div>
        </div>
        <div>
          <label className="form-label">Observación</label>
          <input value={note} onChange={(e) => setNote(e.target.value)} className="form-input" />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={saving || !med || !patient || expired} className="btn-primary">
            {saving ? 'Guardando…' : 'Entregar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

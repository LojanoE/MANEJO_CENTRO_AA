import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from './config'
import { useAuthStore } from '../stores/authStore'
import { CENTER_SCOPED, centersOf, PATIENT_SUBCOLLECTIONS } from '../config/centers'

type Row = Record<string, unknown> & { id: string }

const GLOBAL_COLLECTIONS = ['users', 'professionals']

async function readRows(...path: [string, ...string[]]): Promise<Row[]> {
  const snap = await getDocs(collection(db, ...path))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/**
 * Con las reglas por centro no se puede leer una colección completa: se pide
 * un centro a la vez, los del usuario. Antes del etiquetado se lee todo.
 */
async function readScoped(name: string): Promise<Row[]> {
  const { centerTagsDone, user } = useAuthStore.getState()
  if (!centerTagsDone) return readRows(name)
  const rows: Row[] = []
  for (const center of centersOf(user)) {
    const snap = await getDocs(query(collection(db, name), where('centerId', '==', center)))
    rows.push(...snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  }
  return rows
}

async function readSettings(): Promise<Row[]> {
  // Se lee documento por documento: con las reglas por centro no se puede listar.
  const { user } = useAuthStore.getState()
  const ids = ['system', ...centersOf(user).map((c) => (c === 'mujeres' ? 'main' : c))]
  const rows: Row[] = []
  for (const id of ids) {
    const snap = await getDoc(doc(db, 'settings', id))
    if (snap.exists()) rows.push({ id: snap.id, ...snap.data() })
  }
  return rows
}

/** Todo lo que el usuario puede leer, incluidas las subcolecciones clínicas. */
export async function collectSnapshot(): Promise<Record<string, unknown>> {
  const snapshot: Record<string, unknown> = {}
  for (const name of GLOBAL_COLLECTIONS) snapshot[name] = await readRows(name)
  for (const name of CENTER_SCOPED) snapshot[name] = await readScoped(name)
  snapshot.settings = await readSettings()

  const entriesByRecord: Record<string, Row[]> = {}
  for (const rec of snapshot.medicalRecords as Row[]) {
    entriesByRecord[rec.id] = await readRows('medicalRecords', rec.id, 'entries')
  }
  snapshot.medicalRecordEntries = entriesByRecord

  const patientData: Record<string, Record<string, Row[]>> = {}
  for (const patient of snapshot.patients as Row[]) {
    const subs = await Promise.all(PATIENT_SUBCOLLECTIONS.map((sub) => readRows('patients', patient.id, sub)))
    patientData[patient.id] = Object.fromEntries(PATIENT_SUBCOLLECTIONS.map((sub, i) => [sub, subs[i]]))
  }
  snapshot.patientSubcollections = patientData

  return snapshot
}

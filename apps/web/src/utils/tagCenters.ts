/**
 * Etiquetado único de los registros anteriores al Centro de Hombres.
 *
 * Solo AGREGA `centerId` donde falta (y `centers` a usuarios y profesionales):
 * no borra ni cambia ningún otro dato, así que se puede repetir si se corta.
 * Debe completarse antes de desplegar las reglas por centro: con ellas un
 * documento sin etiqueta deja de ser legible.
 */
import {
  collection,
  collectionGroup,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { CENTER_IDS, CENTER_SCOPED, LEGACY_CENTER, PATIENT_SUBCOLLECTIONS } from '../config/centers'

export interface TagReport {
  tagged: number
  /** Documentos que siguen sin etiqueta, por colección. Vacío = todo listo. */
  missing: Record<string, number>
}

const BATCH_LIMIT = 450

type Snap = QueryDocumentSnapshot<DocumentData>

async function patch(docs: Snap[], data: (d: Snap) => DocumentData) {
  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db)
    docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.update(d.ref, data(d)))
    await batch.commit()
  }
}

/** Centro de cada paciente y ficha, para que sus subcolecciones lo hereden. */
async function parentCenters(): Promise<Map<string, string>> {
  const centers = new Map<string, string>()
  for (const name of ['patients', 'medicalRecords']) {
    const snap = await getDocs(collection(db, name))
    snap.docs.forEach((d) => centers.set(d.ref.path, d.data().centerId ?? LEGACY_CENTER))
  }
  return centers
}

const lacksCenterId = (d: Snap) => !d.data().centerId

/** Cada grupo de documentos que necesita etiqueta, con los que aún no la tienen. */
async function pendingGroups(): Promise<{ name: string; docs: Snap[]; data: (d: Snap) => DocumentData }[]> {
  const parents = await parentCenters()
  const groups: { name: string; docs: Snap[]; data: (d: Snap) => DocumentData }[] = []

  for (const name of CENTER_SCOPED) {
    const snap = await getDocs(collection(db, name))
    groups.push({ name, docs: snap.docs.filter(lacksCenterId), data: () => ({ centerId: LEGACY_CENTER }) })
  }
  for (const name of [...PATIENT_SUBCOLLECTIONS, 'entries']) {
    const snap = await getDocs(collectionGroup(db, name))
    groups.push({
      name,
      docs: snap.docs.filter(lacksCenterId),
      data: (d) => ({ centerId: parents.get(d.ref.parent.parent?.path ?? '') ?? LEGACY_CENTER }),
    })
  }

  const professionals = await getDocs(collection(db, 'professionals'))
  groups.push({
    name: 'professionals',
    docs: professionals.docs.filter((d) => !d.data().centers),
    data: () => ({ centers: [LEGACY_CENTER] }),
  })
  const users = await getDocs(collection(db, 'users'))
  groups.push({
    name: 'users',
    docs: users.docs.filter((d) => !d.data().centers),
    data: (d) => ({ centers: d.data().role === 'admin' ? CENTER_IDS : [LEGACY_CENTER] }),
  })
  return groups
}

/**
 * Al terminar el etiquetado la app pasa a consultar por centro. Sin los índices
 * de `firestore.indexes.json` esas consultas fallan, así que se prueban antes.
 */
async function assertIndexesReady() {
  const byCenter = where('centerId', '==', LEGACY_CENTER)
  try {
    await getDocs(query(collection(db, 'activityLog'), byCenter, orderBy('timestamp', 'desc'), limit(1)))
    for (const name of ['entries', 'psychology', 'socialWork', 'occupational']) {
      await getDocs(query(collectionGroup(db, name), byCenter, limit(1)))
    }
  } catch (err) {
    if ((err as { code?: string }).code !== 'failed-precondition') throw err
    throw new Error('Los índices de la base de datos todavía no están listos. Despliégalos (firestore:indexes), espera a que terminen y vuelve a intentar. No se cambió nada.')
  }
}

export async function tagExistingRecords(onProgress: (message: string) => void): Promise<TagReport> {
  onProgress('Comprobando índices…')
  await assertIndexesReady()
  onProgress('Buscando registros sin centro…')
  const groups = await pendingGroups()
  let tagged = 0
  for (const group of groups) {
    if (group.docs.length === 0) continue
    onProgress(`Etiquetando ${group.name} (${group.docs.length})…`)
    await patch(group.docs, group.data)
    tagged += group.docs.length
  }

  onProgress('Verificando…')
  const missing: Record<string, number> = {}
  for (const group of await pendingGroups()) {
    if (group.docs.length > 0) missing[group.name] = group.docs.length
  }
  if (Object.keys(missing).length === 0) {
    await setDoc(
      doc(db, 'settings', 'system'),
      { centerTagsDone: true, updatedAt: serverTimestamp() },
      { merge: true },
    )
  }
  return { tagged, missing }
}

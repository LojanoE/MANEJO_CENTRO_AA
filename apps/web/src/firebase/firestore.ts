import {
  collection,
  collectionGroup,
  getDocs,
  query,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  writeBatch,
  runTransaction,
  type DocumentData,
  type WithFieldValue,
  type PartialWithFieldValue,
} from 'firebase/firestore'
import { db } from './config'
import type { ActivityEntry } from '../types/activity'
import type { MspFormType, RecordEntry } from '../types/medicalRecord'
import type { PsychEntry } from '../types/psychology'
import type { SocialWorkEntry } from '../types/socialWork'
import type { OccupationalEntry } from '../types/occupational'
import { useAuthStore } from '../stores/authStore'
import { centerWhere, inCurrentCenter, withCenter } from './centerQueries'

/** Generic save helper */
export async function saveDoc<T extends DocumentData>(
  name: string,
  data: T,
): Promise<string> {
  const ref = await addDoc(collection(db, name), {
    ...withCenter(name, data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

/**
 * Save with a caller-chosen document id (overwrites if it already exists).
 *
 * Unlike `saveDoc`, which lets Firestore mint the id, this makes a write
 * idempotent when the id is derived from the data itself — e.g. a checklist mark
 * keyed by week+item+day, where a double click must not create two records.
 */
export async function saveDocWithId<T extends DocumentData>(
  name: string,
  id: string,
  data: T,
): Promise<string> {
  await setDoc(doc(db, name, id), {
    ...withCenter(name, data),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return id
}

// Firestore caps a batch at 500 operations; stay under that with margin to spare.
const BATCH_LIMIT = 450

/**
 * Save many documents to a collection atomically, in chunks of up to 450.
 * Each chunk either fully commits or fully fails — no more half-imported datasets
 * from a bulk import loop dying partway through.
 */
export async function saveDocsBatch<T extends DocumentData>(name: string, items: T[]): Promise<string[]> {
  const ids: string[] = []
  for (let i = 0; i < items.length; i += BATCH_LIMIT) {
    const chunk = items.slice(i, i + BATCH_LIMIT)
    const batch = writeBatch(db)
    const refs = chunk.map((item) => {
      const ref = doc(collection(db, name))
      batch.set(ref, { ...withCenter(name, item), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      return ref
    })
    await batch.commit()
    ids.push(...refs.map((r) => r.id))
  }
  return ids
}

/** Save into a subcollection. */
export async function saveSubDoc<T extends DocumentData>(
  parent: string,
  parentId: string,
  child: string,
  data: T,
): Promise<string> {
  const ref = await addDoc(collection(doc(db, parent, parentId), child), {
    ...data,
    // Las subcolecciones pertenecen al centro del paciente o de la ficha, que es el activo.
    centerId: useAuthStore.getState().currentCenter,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

/**
 * Read-modify-write of a subcollection doc inside a transaction: `change` gets
 * the CURRENT data from the server, so a concurrent write is never overwritten
 * with a stale copy held by the screen.
 */
export async function updateSubDocTx(
  parent: string,
  parentId: string,
  child: string,
  childId: string,
  change: (current: DocumentData) => DocumentData,
): Promise<void> {
  const ref = doc(db, parent, parentId, child, childId)
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('El registro ya no existe.')
    tx.update(ref, { ...change(snap.data()), updatedAt: serverTimestamp() })
  })
}

/** Update a doc inside a subcollection. */
export async function updateSubDoc<T extends PartialWithFieldValue<DocumentData>>(
  parent: string,
  parentId: string,
  child: string,
  childId: string,
  data: T,
): Promise<void> {
  await updateDoc(doc(db, parent, parentId, child, childId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

/**
 * Entradas MSP (002/005/006) de todas las historias clínicas, en una lectura puntual.
 *
 * Collection group SIN `where` a propósito: filtrar un collection group por
 * `formType` exige un índice de campo único con scope COLLECTION_GROUP que
 * Firestore no crea solo, y sin él la consulta falla ("The query requires a
 * COLLECTION_GROUP_ASC index..."). El filtro se aplica en cliente.
 * `recordId` se toma de la ruta del documento si la entrada no lo tiene guardado.
 */
export async function fetchMspEntries(formType?: MspFormType): Promise<RecordEntry[]> {
  const snap = await getDocs(query(collectionGroup(db, 'entries'), ...centerWhere()))
  return snap.docs
    .filter((d) => d.ref.parent.parent?.parent.id === 'medicalRecords' && inCurrentCenter(d.data()))
    .map((d) => {
      const data = d.data() as RecordEntry
      return { ...data, id: d.id, recordId: data.recordId || d.ref.parent.parent!.id }
    })
    .filter((e) => (formType ? e.formType === formType : Boolean(e.formType)))
}

/**
 * Registros de psicología de todos los pacientes (`patients/{id}/psychology`),
 * en una lectura puntual sin filtros (ver `fetchMspEntries` sobre índices).
 */
export async function fetchPsychologyEntries(): Promise<PsychEntry[]> {
  const snap = await getDocs(query(collectionGroup(db, 'psychology'), ...centerWhere()))
  return snap.docs
    .filter((d) => d.ref.parent.parent?.parent.id === 'patients' && inCurrentCenter(d.data()))
    .map((d) => {
      const data = d.data() as PsychEntry
      return { ...data, id: d.id, patientId: data.patientId || d.ref.parent.parent!.id }
    })
}

/** Registros de trabajo social de todos los pacientes (`patients/{id}/socialWork`), lectura puntual. */
export async function fetchSocialWorkEntries(): Promise<SocialWorkEntry[]> {
  const snap = await getDocs(query(collectionGroup(db, 'socialWork'), ...centerWhere()))
  return snap.docs
    .filter((d) => d.ref.parent.parent?.parent.id === 'patients' && inCurrentCenter(d.data()))
    .map((d) => {
      const data = d.data() as SocialWorkEntry
      return { ...data, id: d.id, patientId: data.patientId || d.ref.parent.parent!.id }
    })
}

/** Evaluaciones ocupacionales de todos los pacientes (`patients/{id}/occupational`), lectura puntual. */
export async function fetchOccupationalEntries(): Promise<OccupationalEntry[]> {
  const snap = await getDocs(query(collectionGroup(db, 'occupational'), ...centerWhere()))
  return snap.docs
    .filter((d) => d.ref.parent.parent?.parent.id === 'patients' && inCurrentCenter(d.data()))
    .map((d) => {
      const data = d.data() as OccupationalEntry
      return { ...data, id: d.id, patientId: data.patientId || d.ref.parent.parent!.id }
    })
}

/** Remove a doc inside a subcollection. */
export async function removeSubDoc(
  parent: string,
  parentId: string,
  child: string,
  childId: string,
): Promise<void> {
  await deleteDoc(doc(db, parent, parentId, child, childId))
}

export async function updateDocHelper<T extends PartialWithFieldValue<DocumentData>>(
  name: string,
  id: string,
  data: T,
): Promise<void> {
  await updateDoc(doc(db, name, id), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function removeDoc(name: string, id: string): Promise<void> {
  await deleteDoc(doc(db, name, id))
}

/** Append to activityLog */
export async function logActivity(
  entry: Omit<ActivityEntry, 'id' | 'timestamp' | 'userId' | 'userName'>,
): Promise<void> {
  const user = useAuthStore.getState().user
  await addDoc(collection(db, 'activityLog'), {
    ...withCenter('activityLog', entry),
    userId: user?.uid ?? null,
    userName: user?.name ?? null,
    timestamp: serverTimestamp(),
  } as WithFieldValue<ActivityEntry>)
}
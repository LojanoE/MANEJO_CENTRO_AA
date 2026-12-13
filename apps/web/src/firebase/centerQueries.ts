import { collection, getDocs, query, where, type QueryConstraint } from 'firebase/firestore'
import { db } from './config'
import { useAuthStore } from '../stores/authStore'
import { isCenterScoped, LEGACY_CENTER } from '../config/centers'

/** `where` por centro activo; vacío mientras los registros antiguos no estén etiquetados. */
export function centerWhere(): QueryConstraint[] {
  const { centerTagsDone, currentCenter } = useAuthStore.getState()
  return centerTagsDone ? [where('centerId', '==', currentCenter)] : []
}

export function inCurrentCenter(data: { centerId?: string }): boolean {
  return (data.centerId ?? LEGACY_CENTER) === useAuthStore.getState().currentCenter
}

/** Agrega el centro activo a un documento nuevo de una colección separada por centro. */
export function withCenter<T extends object>(collectionName: string, data: T): T {
  if (!isCenterScoped(collectionName)) return data
  return { ...data, centerId: useAuthStore.getState().currentCenter }
}

/** Lectura puntual de una colección, limitada al centro activo si corresponde. */
export async function getCenterDocs<T>(collectionName: string): Promise<(T & { id: string })[]> {
  const scoped = isCenterScoped(collectionName)
  const base = collection(db, collectionName)
  const snap = await getDocs(scoped ? query(base, ...centerWhere()) : base)
  return snap.docs
    .filter((d) => !scoped || inCurrentCenter(d.data()))
    .map((d) => ({ ...(d.data() as T), id: d.id }))
}

import { useCallback, useEffect, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  updateDoc,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { centerWhere } from '../firebase/centerQueries'
import { isCenterScoped } from '../config/centers'

export const ADMIN_COLLECTIONS = [
  'users',
  'patients',
  'professionals',
  'payments',
  'expenses',
  'visits',
  'medicalAuths',
  'medications',
  'medicationMovements',
  'medicalRecords',
  'tasks',
  'workLogs',
  'checklistItems',
  'checklistMarks',
  'activityLog',
] as const

export type AdminCollection = (typeof ADMIN_COLLECTIONS)[number]

const PAGE_SIZE = 25

export interface AdminDoc {
  id: string
  data: DocumentData
}

export function useAdminDatabase(collectionName: AdminCollection) {
  const [docs, setDocs] = useState<AdminDoc[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null)
  const [hasMore, setHasMore] = useState(true)
  const [count, setCount] = useState<number | null>(null)
  // Cursor to start each visited page: history[0] is always the first page (no cursor).
  const [history, setHistory] = useState<(QueryDocumentSnapshot<DocumentData> | undefined)[]>([undefined])
  const [pageIndex, setPageIndex] = useState(0)

  const load = useCallback(
    async (after?: QueryDocumentSnapshot<DocumentData>) => {
      setLoading(true)
      setError(null)
      try {
        const base = collection(db, collectionName)
        // Las colecciones separadas por centro muestran solo el centro activo.
        const scope = isCenterScoped(collectionName) ? centerWhere() : []
        const q = after
          ? query(base, ...scope, orderBy('__name__', 'asc'), startAfter(after), limit(PAGE_SIZE))
          : query(base, ...scope, orderBy('__name__', 'asc'), limit(PAGE_SIZE))
        const snap = await getDocs(q)
        const items = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
        setDocs(items)
        setLastDoc(snap.docs[snap.docs.length - 1] ?? null)
        setHasMore(snap.docs.length === PAGE_SIZE)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cargar documentos')
      } finally {
        setLoading(false)
      }
    },
    [collectionName],
  )

  const next = useCallback(() => {
    if (lastDoc && hasMore) {
      setHistory((h) => (h.length > pageIndex + 1 ? h : [...h, lastDoc]))
      setPageIndex((i) => i + 1)
      return load(lastDoc)
    }
  }, [lastDoc, hasMore, load, pageIndex])

  const prev = useCallback(() => {
    if (pageIndex === 0) return
    const targetIndex = pageIndex - 1
    setPageIndex(targetIndex)
    return load(history[targetIndex])
  }, [pageIndex, history, load])

  const refresh = useCallback(() => {
    setHistory([undefined])
    setPageIndex(0)
    return load()
  }, [load])

  const update = useCallback(
    async (id: string, data: DocumentData) => {
      await updateDoc(doc(db, collectionName, id), data)
    },
    [collectionName],
  )

  const remove = useCallback(
    async (id: string) => {
      await deleteDoc(doc(db, collectionName, id))
    },
    [collectionName],
  )

  useEffect(() => {
    setDocs([])
    setLastDoc(null)
    setHasMore(true)
    setCount(null)
    setHistory([undefined])
    setPageIndex(0)
    load()

    const base = collection(db, collectionName)
    getCountFromServer(isCenterScoped(collectionName) ? query(base, ...centerWhere()) : base)
      .then((snap) => setCount(snap.data().count))
      .catch(() => setCount(null))
  }, [collectionName, load])

  return {
    docs,
    loading,
    error,
    hasMore,
    hasPrev: pageIndex > 0,
    page: pageIndex + 1,
    count,
    load,
    next,
    prev,
    refresh,
    update,
    remove,
  }
}

export function matchesSearch(doc: AdminDoc, term: string): boolean {
  if (!term) return true
  const lower = term.toLowerCase()
  const values = [doc.id, ...Object.values(doc.data)]
  return values.some((v) => {
    if (v === null || v === undefined) return false
    return String(v).toLowerCase().includes(lower)
  })
}

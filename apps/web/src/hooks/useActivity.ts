import { limit } from 'firebase/firestore'
import { useCollection, newest } from './useCollection'
import { useAuthStore } from '../stores/authStore'
import type { ActivityEntry } from '../types/activity'

/** Live feed of activity entries, newest first — bounded server-side so the
 * dashboard doesn't download the whole (unboundedly growing) audit log on every visit. */
export function useActivity(limitCount = 20) {
  // Sin etiquetas, el filtro por centro es en el cliente: se pide de más para no dejar el feed corto.
  const tagsDone = useAuthStore((s) => s.centerTagsDone)
  const { data, loading, error } = useCollection<ActivityEntry>(
    'activityLog',
    newest('timestamp'),
    limit(tagsDone ? limitCount : limitCount * 5),
  )
  return { data: data.slice(0, limitCount), loading, error }
}
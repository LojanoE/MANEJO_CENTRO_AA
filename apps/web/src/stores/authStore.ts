import { create } from 'zustand'
import type { UserProfile } from '../types/user'
import { centersOf, LEGACY_CENTER, type CenterId } from '../config/centers'

const CENTER_STORAGE_KEY = 'centro-aa:center'

/** El último centro usado, si el usuario todavía tiene acceso; si no, el primero permitido. */
function initialCenter(user: UserProfile): CenterId {
  const allowed = centersOf(user)
  const stored = localStorage.getItem(CENTER_STORAGE_KEY) as CenterId | null
  return stored && allowed.includes(stored) ? stored : allowed[0]
}

interface AuthState {
  user: UserProfile | null
  loading: boolean
  error: string | null
  /** Centro en el que se está trabajando: filtra lo que se lee y sella lo que se escribe. */
  currentCenter: CenterId
  /**
   * ¿Ya todos los registros antiguos llevan `centerId`? (`settings/system`).
   * `null` mientras no se sabe. En `false` se lee sin filtro en el servidor y se
   * filtra en el cliente, para que los datos sin etiquetar no desaparezcan.
   */
  centerTagsDone: boolean | null
  setUser: (user: UserProfile | null) => void
  setCenter: (center: CenterId) => void
  setCenterTagsDone: (done: boolean | null) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clear: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: true,
  error: null,
  currentCenter: LEGACY_CENTER,
  centerTagsDone: null,
  setUser: (user) => set({ user, loading: false, ...(user ? { currentCenter: initialCenter(user) } : {}) }),
  setCenter: (center) => {
    if (!centersOf(get().user).includes(center)) return
    localStorage.setItem(CENTER_STORAGE_KEY, center)
    set({ currentCenter: center })
  },
  setCenterTagsDone: (centerTagsDone) => set({ centerTagsDone }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error, loading: false }),
  clear: () => set({ user: null, error: null, loading: false, centerTagsDone: null }),
}))

import { Fragment, useEffect } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuthStore } from '../../stores/authStore'

/**
 * Envuelve las pantallas con sesión: averigua si los registros ya están
 * etiquetados por centro y, al cambiar de centro, monta todo de nuevo para que
 * ninguna pantalla conserve datos del centro anterior.
 */
export default function CenterScope({ children }: { children: React.ReactNode }) {
  const center = useAuthStore((s) => s.currentCenter)
  const uid = useAuthStore((s) => s.user?.uid)
  const setCenterTagsDone = useAuthStore((s) => s.setCenterTagsDone)
  // Las lecturas puntuales no se repiten: hay que saber si filtrar antes de montar.
  const ready = useAuthStore((s) => s.centerTagsDone !== null)

  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'settings', 'system'),
      (snap) => setCenterTagsDone(snap.data()?.centerTagsDone === true),
      () => setCenterTagsDone(false),
    )
  }, [uid, setCenterTagsDone])

  if (!ready) return <p className="p-8 text-center text-sm text-slate-500">Cargando…</p>

  return <Fragment key={center}>{children}</Fragment>
}

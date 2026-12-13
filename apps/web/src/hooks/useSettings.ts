import { useCallback, useEffect, useState } from 'react'
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase/config'
import { useAuthStore } from '../stores/authStore'
import { CENTERS, type CenterId } from '../config/centers'
import type { Settings } from '../types/professional'

/** Cada centro guarda su configuración en su propio documento. */
const settingsDoc = (center: CenterId) => doc(db, 'settings', CENTERS[center].settingsDocId)

const defaultsFor = (center: CenterId): Settings =>
  center === 'mujeres' ? DEFAULT_SETTINGS : { ...DEFAULT_SETTINGS, centerName: CENTERS[center].label }

export function useSettings() {
  const center = useAuthStore((s) => s.currentCenter)

  const get = useCallback(async () => {
    const snap = await getDoc(settingsDoc(center))
    return snap.exists() ? snap.data() : null
  }, [center])

  const save = useCallback(
    async (data: Record<string, unknown>) => {
      await setDoc(settingsDoc(center), { ...data, updatedAt: serverTimestamp() }, { merge: true })
    },
    [center],
  )

  return { get, save }
}

export const DEFAULT_SETTINGS: Settings = {
  centerName: 'Centro de Rehabilitación',
  monthlyFee: 150,
  taskCategories: [],
}

/** Live-subscribed settings with sensible defaults, for screens that just need to
 * read the configured center name / monthly fee (print headers, forms). */
export function useSettingsLive() {
  const center = useAuthStore((s) => s.currentCenter)
  const [settings, setSettings] = useState<Settings>(() => defaultsFor(center))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsub = onSnapshot(
      settingsDoc(center),
      (snap) => {
        setSettings({ ...defaultsFor(center), ...(snap.data() as Partial<Settings> | undefined) })
        setLoading(false)
      },
      () => setLoading(false),
    )
    return unsub
  }, [center])

  return { settings, loading }
}
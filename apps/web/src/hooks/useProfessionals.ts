import { useCallback, useMemo } from 'react'
import { useAuthStore } from '../stores/authStore'
import { LEGACY_CENTER } from '../config/centers'
import { useCollection } from './useCollection'
import { saveDoc, updateDocHelper, removeDoc, logActivity } from '../firebase/firestore'
import type { Professional, ProfessionalInput } from '../types/professional'

export function useProfessionals() {
  // `professionals` trae a todos (firmas de documentos antiguos); para listas y
  // selectores se usa `centerProfessionals`.
  const { data: professionals, loading, error } = useCollection<Professional>('professionals')
  const center = useAuthStore((s) => s.currentCenter)
  const centerProfessionals = useMemo(
    () => professionals.filter((p) => (p.centers ?? [LEGACY_CENTER]).includes(center)),
    [professionals, center],
  )

  const create = useCallback(async (input: ProfessionalInput) => {
    const id = await saveDoc('professionals', { ...input, centers: input.centers ?? [useAuthStore.getState().currentCenter] })
    await logActivity({
      type: 'new_user',
      message: `Nuevo profesional: ${input.name}`,
      submessage: `${input.role} · ${input.specialty ?? ''}`,
      refId: id,
      color: 'bg-blue-500',
      icon: '🩺',
    })
    return id
  }, [])

  const update = useCallback(async (id: string, patch: Partial<ProfessionalInput>) => {
    await updateDocHelper('professionals', id, patch)
  }, [])

  const remove = useCallback(async (p: Professional) => {
    await removeDoc('professionals', p.id)
    await logActivity({
      type: 'new_user',
      message: `Profesional eliminado: ${p.name}`,
      submessage: p.role,
      refId: p.id,
      color: 'bg-red-400',
      icon: '🗑️',
    })
  }, [])

  return { professionals, centerProfessionals, loading, error, create, update, remove }
}

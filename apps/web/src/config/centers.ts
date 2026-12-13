/**
 * Centros (sedes). Cada centro tiene sus propios pacientes, contabilidad,
 * fichas, farmacia, tareas y configuración; el personal puede tener acceso a
 * uno o a los dos (`UserProfile.centers`).
 */
export type CenterId = 'mujeres' | 'hombres'

export interface Center {
  id: CenterId
  label: string
  shortLabel: string
  /** Documento en `settings/` con el membrete y la configuración del centro. */
  settingsDocId: string
  defaultSex: 'F' | 'M'
}

export const CENTERS: Record<CenterId, Center> = {
  // Mujeres conserva `settings/main`: es la configuración que ya existía.
  mujeres: { id: 'mujeres', label: 'CETAD Femenino', shortLabel: 'Mujeres', settingsDocId: 'main', defaultSex: 'F' },
  hombres: { id: 'hombres', label: 'CETAD Masculino', shortLabel: 'Hombres', settingsDocId: 'hombres', defaultSex: 'M' },
}

export const CENTER_IDS: CenterId[] = ['mujeres', 'hombres']

/** Centro de todo lo registrado antes de que existiera `centerId`. */
export const LEGACY_CENTER: CenterId = 'mujeres'

/** Colecciones de primer nivel cuyos documentos pertenecen a un solo centro. */
export const CENTER_SCOPED = [
  'patients',
  'payments',
  'expenses',
  'visits',
  'medicalAuths',
  'medicalRecords',
  'tasks',
  'workLogs',
  'medications',
  'medicationMovements',
  'checklistItems',
  'checklistMarks',
  'activityLog',
] as const

/** Subcolecciones: heredan el centro del paciente o de la ficha. */
export const PATIENT_SUBCOLLECTIONS = ['admissions', 'changes', 'psychology', 'socialWork', 'occupational'] as const

export function isCenterScoped(collectionName: string): boolean {
  return (CENTER_SCOPED as readonly string[]).includes(collectionName)
}

/** Centros a los que puede entrar un usuario (sin el campo: los de antes). */
export function centersOf(user: { role?: string; centers?: CenterId[] } | null | undefined): CenterId[] {
  if (user?.centers?.length) return user.centers
  return user?.role === 'admin' ? CENTER_IDS : [LEGACY_CENTER]
}

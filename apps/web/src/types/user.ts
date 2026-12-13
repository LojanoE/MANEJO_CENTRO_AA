import type { CenterId } from '../config/centers'
import type { PermissionOverrides } from '../config/permissions'

export type Role = 'admin' | 'medico' | 'psicologo' | 'trabajo_social' | 'terapia_ocupacional' | 'administrativo' | 'enfermeria'

export interface UserProfile {
  uid: string
  username: string
  name: string
  email: string
  role: Role
  /** Centros a los que puede entrar; sin el campo ver `centersOf`. */
  centers?: CenterId[]
  /** Cambios sobre la plantilla del rol, configurados por usuario. */
  permissionOverrides?: PermissionOverrides
  status: 'Activo' | 'Inactivo'
  lastLogin: string | null
  photoDriveId?: string | null
  createdAt?: unknown
  updatedAt?: unknown
}
export type Role = 'admin' | 'medico' | 'psicologo' | 'trabajo_social' | 'terapia_ocupacional' | 'administrativo' | 'enfermeria'

export interface UserProfile {
  uid: string
  username: string
  name: string
  email: string
  role: Role
  status: 'Activo' | 'Inactivo'
  lastLogin: string | null
  photoDriveId?: string | null
  createdAt?: unknown
  updatedAt?: unknown
}
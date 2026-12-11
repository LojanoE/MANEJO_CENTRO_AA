export type MedicationCategory = 'Medicamento' | 'Insumo'

/** Producto del inventario (colección `medications`). El stock se lleva como en
 * la hoja del centro: cajas cerradas y fracciones (unidades sueltas). */
export interface Medication {
  id: string
  name: string
  category: MedicationCategory
  code: string
  laboratory: string
  compound: string
  boxes: number
  units: number
  /** Unidades que trae una caja; se aprende al abrir la primera. */
  unitsPerBox?: number | null
  manufactureDate: string
  expiryDate: string
  createdAt?: unknown
  updatedAt?: unknown
}

export type MedicationInput = Omit<Medication, 'id' | 'createdAt' | 'updatedAt'>

export type MovementType = 'ingreso' | 'entrega' | 'abrir_caja' | 'ajuste'

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  ingreso: 'Ingreso',
  entrega: 'Entrega',
  abrir_caja: 'Caja abierta',
  ajuste: 'Ajuste',
}

/** Cada cambio de stock (colección `medicationMovements`). No se edita ni se
 * borra: un error se corrige con un ajuste. `boxes`/`units` llevan signo. */
export interface MedicationMovement {
  id: string
  medicationId: string
  medicationName: string
  type: MovementType
  boxes: number
  units: number
  patientId?: string | null
  patientName?: string | null
  recordId?: string | null
  entryId?: string | null
  note: string
  date: string
  time: string
  userId: string | null
  userName: string | null
  createdAt?: unknown
}

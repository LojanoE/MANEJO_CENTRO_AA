import type { Task } from './task'

export interface ActivityEntry {
  id: string
  type:
    | 'new_patient'
    | 'new_payment'
    | 'visit_pending'
    | 'visit_approved'
    | 'visit_denied'
    | 'auth_issued'
    | 'new_user'
    | 'user_updated'
    | 'user_deleted'
    | 'new_task'
    | 'task_done'
    | 'new_record'
    | 'inventory'
    | 'new_expense'
    | 'db_admin_edit'
    | 'db_admin_delete'
    | 'patients_imported'
    | 'records_exported'
    | 'record_updated'
    | 'record_deleted'
    | 'patient_discharged'
    | 'patient_discharge_undone'
  message: string
  submessage?: string | null
  userId?: string | null
  userName?: string | null
  refId?: string | null
  color?: string
  icon?: string
  timestamp: unknown
}

export interface DashboardStats {
  activePatients: number
  monthlyRevenue: number
  todayVisits: number
  yearlyDischarges: number
  pendingPayments: number
  openTasks: number
  taskOverdue: number
}

export interface SeededTask extends Task {}
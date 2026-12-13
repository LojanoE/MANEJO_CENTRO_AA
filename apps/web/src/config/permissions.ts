import type { Role, UserProfile } from '../types/user'

/**
 * Matriz central de permisos: rol → módulo → acción.
 *
 * Fuente única de verdad para "¿quién puede hacer qué?". Los componentes no
 * comprueban `user.role === 'admin'`: preguntan `can('finances', 'create')` a
 * través de `hooks/usePermissions.ts`. El menú lateral también se deriva de
 * aquí (`config/nav.ts`), para que no haya dos listas que mantener a mano.
 *
 * ⚠️ Esto es control de UX en el cliente, no una frontera de seguridad: las
 * reglas de Firestore siguen siendo `auth != null` durante el piloto (ver
 * AGENTS.md §6), así que cualquier usuario autenticado puede escribir por
 * fuera de la interfaz.
 */

/** Ids alineados con los del menú lateral (`config/nav.ts`). */
export type ModuleId =
  | 'dashboard'
  | 'patients'
  | 'records'
  | 'finances'
  | 'visits'
  | 'medical'
  | 'psychology'
  | 'social'
  | 'occupational'
  | 'tasks'
  | 'users'
  | 'professionals'
  | 'reports'
  | 'weekly-report'
  | 'worklog'
  | 'admin-database'
  | 'settings'
  /** Inventario de medicamentos e insumos. */
  | 'pharmacy'

/**
 * Además del CRUD básico, las acciones específicas cubren afordancias que no
 * son "editar" a secas y que conviene poder conceder por separado.
 */
export type Action =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  /** Users: cambiar el rol de otro usuario. */
  | 'changeRole'
  /** Finanzas: marcar un pago pendiente como pagado. */
  | 'markPaid'
  /** Visitas y Autorizaciones: aprobar, denegar o cambiar estado. */
  | 'authorize'
  /** Tareas: editar la plantilla del checklist semanal. */
  | 'manageTemplate'
  /** Pacientes: entrar a la ficha detallada. */
  | 'viewDetail'
  /** Pacientes: importación masiva desde Excel (operación en bloque). */
  | 'import'
  /** Base de Datos: disparar respaldos y edición cruda de documentos. */
  | 'backup'
  /** Historia clínica: notas de enfermería y administración de fármacos en la evolución 005. */
  | 'annotate'
  /**
   * Aparece en el menú lateral. Sin definir vale lo mismo que `view`; en
   * `false` se oculta del menú sin quitar el acceso (p. ej. desde la ficha).
   */
  | 'menu'

export type ModulePermissions = Partial<Record<Action, boolean>>

/** Cambios sobre la plantilla del rol que el administrador fija para un usuario. */
export type PermissionOverrides = Partial<Record<ModuleId, ModulePermissions>>

/** Sin acceso: el módulo ni siquiera aparece en el menú. */
const NONE: ModulePermissions = {}

export const PERMISSIONS: Record<Role, Record<ModuleId, ModulePermissions>> = {
  admin: {
    dashboard: { view: true },
    patients: { view: true, create: true, edit: true, delete: true, viewDetail: true, import: true },
    records: { view: true, create: true, edit: true, delete: true, annotate: true },
    finances: { view: true, create: true, edit: true, delete: true, markPaid: true },
    visits: { view: true, create: true, edit: true, delete: true, authorize: true },
    medical: { view: true, create: true, edit: true, delete: true, authorize: true },
    psychology: { view: true, create: true, edit: true, delete: true },
    social: { view: true, create: true, edit: true, delete: true },
    occupational: { view: true, create: true, edit: true, delete: true },
    tasks: { view: true, create: true, edit: true, delete: true, manageTemplate: true },
    users: { view: true, create: true, edit: true, delete: true, changeRole: true },
    professionals: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    'weekly-report': { view: true },
    worklog: { view: true, create: true, edit: true, delete: true },
    'admin-database': { view: true, edit: true, delete: true, backup: true },
    pharmacy: { view: true, create: true, edit: true, delete: true },
    settings: { view: true, edit: true },
  },
  medico: {
    dashboard: { view: true },
    // El equipo clínico ve a todos los pacientes y su ficha unificada. El
    // filtro "Solo mis asignados" de Patients.tsx es opcional, no un límite.
    patients: { view: true, create: true, edit: true, viewDetail: true },
    records: { view: true, create: true, edit: true, annotate: true },
    finances: NONE,
    visits: { view: true, create: true, edit: true, delete: true, authorize: true },
    medical: { view: true, create: true, edit: true, delete: true, authorize: true },
    // Lee la evaluación y la evolución psicológica para el manejo clínico.
    psychology: { view: true },
    // Lee la ficha socioeconómica y la evaluación ocupacional del equipo.
    social: { view: true },
    occupational: { view: true },
    tasks: { view: true, create: true, edit: true },
    users: NONE,
    professionals: { view: true, create: true, edit: true },
    reports: { view: true },
    'weekly-report': { view: true },
    worklog: { view: true, create: true, edit: true, delete: true },
    'admin-database': NONE,
    pharmacy: { view: true, create: true, edit: true },
    settings: NONE,
  },
  psicologo: {
    dashboard: { view: true },
    patients: { view: true, viewDetail: true },
    // Consulta la historia médica y los formatos del expediente; no la escribe.
    records: { view: true },
    finances: NONE,
    visits: { view: true },
    medical: { view: true },
    psychology: { view: true, create: true, edit: true, delete: true },
    social: { view: true },
    occupational: { view: true },
    tasks: { view: true, create: true, edit: true },
    users: NONE,
    professionals: { view: true },
    reports: NONE,
    'weekly-report': { view: true },
    worklog: { view: true, create: true, edit: true, delete: true },
    'admin-database': NONE,
    pharmacy: NONE,
    settings: NONE,
  },
  trabajo_social: {
    dashboard: { view: true },
    patients: { view: true, viewDetail: true },
    records: { view: true },
    finances: NONE,
    // Coordina visitas familiares y seguimiento post-alta; no autoriza.
    visits: { view: true },
    medical: { view: true },
    // Parte del equipo clínico: lee psicología, no la escribe.
    psychology: { view: true },
    social: { view: true, create: true, edit: true, delete: true },
    occupational: { view: true },
    tasks: { view: true, create: true, edit: true },
    users: NONE,
    professionals: { view: true },
    reports: NONE,
    'weekly-report': { view: true },
    worklog: { view: true, create: true, edit: true, delete: true },
    'admin-database': NONE,
    pharmacy: NONE,
    settings: NONE,
  },
  terapia_ocupacional: {
    dashboard: { view: true },
    patients: { view: true, viewDetail: true },
    records: { view: true },
    finances: NONE,
    visits: { view: true },
    medical: { view: true },
    // Parte del equipo clínico: lee psicología, no la escribe.
    psychology: { view: true },
    social: { view: true },
    occupational: { view: true, create: true, edit: true, delete: true },
    tasks: { view: true, create: true, edit: true },
    users: NONE,
    professionals: { view: true },
    reports: NONE,
    'weekly-report': { view: true },
    worklog: { view: true, create: true, edit: true, delete: true },
    'admin-database': NONE,
    pharmacy: NONE,
    settings: NONE,
  },
  administrativo: {
    dashboard: { view: true },
    patients: { view: true, create: true, edit: true, viewDetail: true },
    // Área clínica: solo lectura. Escribir historia clínica es del médico.
    records: { view: true },
    // Gestión completa de ingresos y egresos, incluida la eliminación.
    finances: { view: true, create: true, edit: true, delete: true, markPaid: true },
    // Registra, edita y resuelve solicitudes de visita.
    visits: { view: true, create: true, edit: true, authorize: true },
    // Área clínica: solo lectura, tampoco cambia estados de autorización.
    medical: { view: true },
    // Notas psicológicas: confidenciales, fuera del alcance administrativo.
    psychology: NONE,
    // Ficha socioeconómica y evaluación ocupacional: lectura, como el resto del área clínica.
    social: { view: true },
    occupational: { view: true },
    tasks: { view: true, create: true, edit: true, manageTemplate: true },
    users: NONE,
    professionals: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    'weekly-report': { view: true },
    worklog: NONE,
    'admin-database': NONE,
    pharmacy: NONE,
    settings: NONE,
  },
  enfermeria: {
    dashboard: { view: true },
    patients: { view: true, viewDetail: true },
    // Lee la historia clínica; solo agrega notas debajo de la evolución 005 y
    // marca la administración de lo prescrito. No escribe evoluciones.
    records: { view: true, annotate: true },
    finances: NONE,
    visits: { view: true },
    medical: { view: true },
    psychology: NONE,
    social: NONE,
    occupational: NONE,
    tasks: { view: true, create: true, edit: true },
    users: NONE,
    professionals: { view: true },
    reports: NONE,
    'weekly-report': NONE,
    // La bitácora solo se ve dentro del Resumen Semanal, que enfermería no tiene.
    worklog: NONE,
    'admin-database': NONE,
    pharmacy: { view: true, create: true, edit: true },
    settings: NONE,
  },
}

/** Permisos reales de un usuario: la plantilla de su rol más sus cambios propios. */
export function effectivePermissions(
  user: Pick<UserProfile, 'role' | 'permissionOverrides'>,
): Record<ModuleId, ModulePermissions> {
  const template = PERMISSIONS[user.role]
  const result = {} as Record<ModuleId, ModulePermissions>
  for (const module of Object.keys(PERMISSIONS.admin) as ModuleId[]) {
    const merged: ModulePermissions = { ...template?.[module], ...user.permissionOverrides?.[module] }
    // Sin acceso no hay entrada en el menú, diga lo que diga `menu`.
    merged.menu = merged.view === true && merged.menu !== false
    result[module] = merged
  }
  return result
}

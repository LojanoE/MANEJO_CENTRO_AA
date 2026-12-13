import { useState } from 'react'
import Modal from '../../components/ui/Modal'
import { NAV_ITEMS, ROLE_LABELS } from '../../config/nav'
import {
  effectivePermissions,
  PERMISSIONS,
  type Action,
  type ModuleId,
  type PermissionOverrides,
} from '../../config/permissions'
import { CENTERS, CENTER_IDS, centersOf, type CenterId } from '../../config/centers'
import type { UserProfile } from '../../types/user'

/** El Dashboard siempre está disponible: es la pantalla de inicio. */
const MODULES: { id: ModuleId; label: string }[] = [
  ...NAV_ITEMS.filter((i) => i.moduleId !== 'dashboard').map((i) => ({ id: i.moduleId, label: i.label })),
  { id: 'worklog', label: 'Bitácora (en Resumen Semanal)' },
]
const IN_MENU = new Set<ModuleId>(NAV_ITEMS.map((i) => i.moduleId))

const ACTION_LABELS: Record<Action, string> = {
  menu: 'En el menú',
  view: 'Ver',
  create: 'Crear',
  edit: 'Editar',
  delete: 'Eliminar',
  changeRole: 'Cambiar roles',
  markPaid: 'Marcar pagado',
  authorize: 'Autorizar',
  manageTemplate: 'Editar plantilla',
  viewDetail: 'Ver ficha',
  import: 'Importar',
  backup: 'Respaldar',
  annotate: 'Notas de enfermería',
}
const ACTION_ORDER = Object.keys(ACTION_LABELS) as Action[]

/** Las acciones que existen en un módulo: las que algún rol tiene concedidas. */
function actionsFor(module: ModuleId): Action[] {
  const used = new Set<Action>()
  Object.values(PERMISSIONS).forEach((byModule) => Object.keys(byModule[module]).forEach((a) => used.add(a as Action)))
  if (IN_MENU.has(module)) used.add('menu')
  return ACTION_ORDER.filter((a) => used.has(a))
}

type Grid = Record<ModuleId, Partial<Record<Action, boolean>>>

interface Props {
  user: UserProfile
  onClose: () => void
  onSave: (centers: CenterId[], overrides: PermissionOverrides) => Promise<void>
}

export default function UserPermissionsModal({ user, onClose, onSave }: Props) {
  const template = effectivePermissions({ role: user.role })
  const [centers, setCenters] = useState<CenterId[]>(() => centersOf(user))
  const [grid, setGrid] = useState<Grid>(() => effectivePermissions(user))
  const [saving, setSaving] = useState(false)

  const isCustom = (module: ModuleId, action: Action) => Boolean(grid[module][action]) !== Boolean(template[module][action])

  function toggle(module: ModuleId, action: Action) {
    setGrid((current) => {
      const next = { ...current[module], [action]: !current[module][action] }
      // Sin "Ver" no hay nada más; conceder cualquier otra cosa implica "Ver".
      if (action === 'view' && !next.view) return { ...current, [module]: {} }
      if (action !== 'view' && next[action]) next.view = true
      if (action === 'view') next.menu = IN_MENU.has(module)
      return { ...current, [module]: next }
    })
  }

  function toggleCenter(center: CenterId) {
    setCenters((current) =>
      CENTER_IDS.filter((c) => (c === center ? !current.includes(c) : current.includes(c))),
    )
  }

  async function handleSave() {
    // Solo se guarda lo que difiere del rol: si la plantilla cambia, el resto la sigue.
    const overrides: PermissionOverrides = {}
    for (const { id } of MODULES) {
      for (const action of actionsFor(id)) {
        if (isCustom(id, action)) overrides[id] = { ...overrides[id], [action]: Boolean(grid[id][action]) }
      }
    }
    setSaving(true)
    try {
      await onSave(centers, overrides)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open title={`Permisos: ${user.name}`} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className="form-label">Centros a los que puede entrar *</p>
          <div className="flex flex-wrap gap-4">
            {CENTER_IDS.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={centers.includes(c)} onChange={() => toggleCenter(c)} />
                {CENTERS[c].label}
              </label>
            ))}
          </div>
          {centers.length === 0 && <p className="mt-1 text-xs text-red-600">Elige al menos un centro.</p>}
        </div>

        <div>
          <p className="form-label">Módulos (partiendo del rol {ROLE_LABELS[user.role]})</p>
          <p className="mb-2 text-xs text-slate-500">
            Lo marcado en ámbar es distinto al rol. Quitar "En el menú" oculta el módulo sin quitar el acceso desde la ficha del paciente.
          </p>
          <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {MODULES.map(({ id, label }) => (
              <div key={id} className="rounded-xl border border-slate-200 px-3 py-2">
                <p className="text-sm font-bold text-slate-800">{label}</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {actionsFor(id).map((action) => (
                    <label
                      key={action}
                      className={`flex items-center gap-1.5 rounded px-1 text-xs ${isCustom(id, action) ? 'bg-amber-100 font-bold text-amber-800' : 'text-slate-600'}`}
                    >
                      <input type="checkbox" checked={Boolean(grid[id][action])} onChange={() => toggle(id, action)} />
                      {ACTION_LABELS[action]}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500">Los cambios se aplican cuando el usuario vuelve a abrir la aplicación.</p>

        <div className="flex flex-wrap gap-3">
          <button onClick={handleSave} disabled={saving || centers.length === 0} className="btn-primary">
            {saving ? 'Guardando…' : 'Guardar permisos'}
          </button>
          <button onClick={() => setGrid(template)} className="btn-secondary">Restablecer al rol</button>
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
        </div>
      </div>
    </Modal>
  )
}

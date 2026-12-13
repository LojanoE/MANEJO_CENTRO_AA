import { useCallback, useMemo } from 'react'
import { useAuthStore } from '../stores/authStore'
import { effectivePermissions, type Action, type ModuleId } from '../config/permissions'
import { centersOf } from '../config/centers'

/**
 * Permisos del usuario en sesión: la plantilla de su rol
 * (`config/permissions.ts`) más los cambios hechos en Usuarios. Los componentes
 * preguntan `can('finances', 'create')` en vez de comprobar el rol a mano.
 *
 * Se seleccionan campos sueltos y no el `user` completo, para no re-renderizar
 * cada vez que cambie un campo ajeno como `lastLogin`. Sin sesión `can()`
 * devuelve `false` en todo, así que los llamadores no necesitan tratar ese caso.
 */
export function usePermissions() {
  const user = useAuthStore((s) => s.user)
  const role = user?.role
  const overrides = user?.permissionOverrides
  const currentCenter = useAuthStore((s) => s.currentCenter)

  const effective = useMemo(
    () => (role ? effectivePermissions({ role, permissionOverrides: overrides }) : null),
    [role, overrides],
  )

  const can = useCallback(
    (module: ModuleId, action: Action): boolean => effective?.[module]?.[action] === true,
    [effective],
  )

  const centers = useMemo(() => centersOf(user), [user])

  return useMemo(() => ({ role, can, centers, currentCenter }), [role, can, centers, currentCenter])
}

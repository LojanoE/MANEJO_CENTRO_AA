import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { signOut } from '../../firebase/auth'
import { ROLE_LABELS, ROLE_BADGE_CLASS } from '../../config/nav'
import logoMark from '../../assets/logo-av.png'
import { CENTERS, centersOf, type CenterId } from '../../config/centers'

interface HeaderProps {
  onMenuClick: () => void
  onCollapseClick: () => void
  collapsed: boolean
}

export default function Header({ onMenuClick, onCollapseClick, collapsed }: HeaderProps) {
  const user = useAuthStore((s) => s.user)
  const clear = useAuthStore((s) => s.clear)
  const center = useAuthStore((s) => s.currentCenter)
  const setCenter = useAuthStore((s) => s.setCenter)
  const navigate = useNavigate()

  if (!user) return null

  const initials = user.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const centers = centersOf(user)
  // Color distinto por centro, para saber siempre en cuál se está trabajando.
  const centerClass = center === 'hombres' ? 'border-blue-300 bg-blue-50 text-blue-800' : 'border-pink-300 bg-pink-50 text-pink-800'

  function handleCenterChange(next: CenterId) {
    // Primero salir de la pantalla actual: puede ser el detalle de un paciente del otro centro.
    navigate('/')
    setCenter(next)
  }

  async function handleLogout() {
    await signOut()
    clear()
    navigate('/login', { replace: true })
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 lg:px-6 py-3 backdrop-blur-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition"
            aria-label="Abrir menú"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <button
            onClick={onCollapseClick}
            className="hidden md:flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
            aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expandir menú (mostrar nombres)' : 'Colapsar menú (solo iconos)'}
          >
            <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span>{collapsed ? 'Mostrar nombres' : 'Ocultar nombres'}</span>
            <svg
              className={`h-4 w-4 shrink-0 transition-transform ${collapsed ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <img src={logoMark} alt="Alma y Vida" className="h-9 w-9 lg:h-10 lg:w-10 rounded-xl bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200" />
          <div>
            <h1 className={`text-base lg:text-lg font-bold leading-tight ${center === 'hombres' ? 'text-blue-700' : 'text-pink-700'}`}>Alma y Vida</h1>
            <p className="text-xs text-slate-500 hidden lg:block">{CENTERS[center].label} · Sistema de Gestión</p>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:gap-4">
          {centers.length > 1 ? (
            <select
              value={center}
              onChange={(e) => handleCenterChange(e.target.value as CenterId)}
              className={`rounded-lg border px-2 py-2 text-sm font-bold min-h-[40px] ${centerClass}`}
              aria-label="Centro"
            >
              {centers.map((c) => (
                <option key={c} value={c}>
                  {CENTERS[c].shortLabel}
                </option>
              ))}
            </select>
          ) : (
            <span className={`rounded-lg border px-2 py-1 text-xs font-bold ${centerClass}`}>{CENTERS[center].shortLabel}</span>
          )}
          <span className={`status-badge ${ROLE_BADGE_CLASS[user.role]} uppercase tracking-wide hidden sm:inline-flex`}>
            {ROLE_LABELS[user.role]}
          </span>
          <div className="flex h-8 w-8 lg:h-9 lg:w-9 rounded-full bg-emerald-700 items-center justify-center text-xs lg:text-sm font-bold text-white shadow">
            {initials}
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 transition min-h-[40px]"
          >
            Salir
          </button>
        </div>
      </div>
    </header>
  )
}
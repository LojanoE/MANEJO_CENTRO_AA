import { useMemo, useState } from 'react'
import { useMedications } from '../../hooks/useMedications'
import { useCollection } from '../../hooks/useCollection'
import { usePermissions } from '../../hooks/usePermissions'
import { useConfirm } from '../../components/ui/ConfirmProvider'
import { useToast } from '../../components/ui/ToastProvider'
import { matchesQuery } from '../../utils/search'
import { toLocalISODate } from '../../utils/date'
import { quantityText, stockAlerts, type StockAlert } from '../../utils/stock'
import { exportMedicationsToExcel } from '../../utils/medicationExcel'
import { MOVEMENT_LABELS, type Medication, type MedicationMovement } from '../../types/medication'
import DeliverModal from './DeliverModal'
import ImportModal from './ImportModal'
import { ProductModal, StockActionModal, type StockAction } from './StockModals'

type Open =
  | { kind: 'product'; med: Medication | null }
  | { kind: 'stock'; action: StockAction; med: Medication }
  | { kind: 'deliver'; med: Medication }
  | { kind: 'import' }
  | null

const ALERT_CLASS: Record<StockAlert, string> = {
  Vencido: 'bg-red-100 text-red-700',
  'Por vencer': 'bg-amber-100 text-amber-700',
  Agotado: 'bg-slate-200 text-slate-600',
}

const FILTERS = ['Todos', 'Medicamento', 'Insumo', 'Con avisos'] as const

const actionClass = 'rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100'
const cell = 'px-4 py-3'

/** Cantidad de un movimiento con su signo: "+ 1 caja(s)", "− 2 und". */
function movementAmount(m: MedicationMovement): string {
  if (m.type === 'abrir_caja') return `1 caja → ${m.units} und`
  const parts = [
    m.boxes ? `${m.boxes > 0 ? '+' : '−'} ${quantityText(Math.abs(m.boxes), 0)}` : '',
    m.units ? `${m.units > 0 ? '+' : '−'} ${quantityText(0, Math.abs(m.units))}` : '',
  ]
  return parts.filter(Boolean).join(' · ') || 'sin cambio'
}

export default function Pharmacy() {
  const { medications, loading, error, remove } = useMedications()
  const { data: movementData } = useCollection<MedicationMovement>('medicationMovements')
  const { can } = usePermissions()
  const confirm = useConfirm()
  const toast = useToast()
  const [tab, setTab] = useState<'stock' | 'movements'>('stock')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Todos')
  const [open, setOpen] = useState<Open>(null)
  const today = toLocalISODate(new Date())
  const close = () => setOpen(null)

  const movements = useMemo(
    () => [...movementData].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
    [movementData],
  )
  const visible = medications.filter(
    (m) =>
      matchesQuery(search, m.name, m.code) &&
      (filter === 'Todos' || (filter === 'Con avisos' ? stockAlerts(m, today).length > 0 : m.category === filter)),
  )
  const visibleMovements = movements.filter((m) => matchesQuery(search, m.medicationName, m.patientName ?? ''))

  const counts: Record<StockAlert, number> = { Vencido: 0, 'Por vencer': 0, Agotado: 0 }
  for (const m of medications) for (const a of stockAlerts(m, today)) counts[a]++
  const cards: [string, number][] = [
    ['Productos', medications.length],
    ['Vencidos', counts.Vencido],
    ['Por vencer (90 días)', counts['Por vencer']],
    ['Agotados', counts.Agotado],
  ]

  async function handleDelete(m: Medication) {
    const ok = await confirm({
      title: 'Eliminar producto',
      message: `¿Eliminar "${m.name}" del inventario? Sus movimientos se conservan.`,
    })
    if (!ok) return
    try {
      await remove(m)
      toast.success('Producto eliminado.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar.')
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Medicación</h2>
          <p className="text-slate-500">Stock de medicamentos e insumos del centro</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('pharmacy', 'delete') && (
            <button onClick={() => setOpen({ kind: 'import' })} className="btn-secondary">
              📤 Importar Excel
            </button>
          )}
          <button
            onClick={() => exportMedicationsToExcel(medications, movements, today)}
            disabled={loading || medications.length === 0}
            className="btn-secondary"
          >
            📥 Descargar Excel
          </button>
          {can('pharmacy', 'create') && (
            <button onClick={() => setOpen({ kind: 'product', med: null })} className="btn-primary">
              + Agregar producto
            </button>
          )}
        </div>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-800">{value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex gap-6 border-b border-slate-200">
        {(['stock', 'movements'] as const).map((id) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`border-b-2 px-1 py-3 text-sm font-bold ${tab === id ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'}`}
          >
            {id === 'stock' ? 'Stock' : 'Movimientos'}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tab === 'stock' ? '🔍 Buscar producto o código…' : '🔍 Buscar producto o paciente…'}
          className="form-input w-full sm:w-72"
        />
        {tab === 'stock' && (
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="form-input w-full sm:w-auto">
            {FILTERS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
        {tab === 'stock' ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase text-slate-400">
                {['Producto', 'Cajas', 'Fracciones', 'Vence', 'Acciones'].map((h) => (
                  <th key={h} className={cell}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {visible.map((m) => (
                <tr key={m.id} className="table-row">
                  <td className={cell}>
                    <p className="font-semibold text-slate-800">{m.name}</p>
                    <p className="text-xs text-slate-400">
                      {[m.category, m.code && `cód. ${m.code}`, m.laboratory].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className={`${cell} font-bold`}>{m.boxes}</td>
                  <td className={`${cell} font-bold`}>{m.units}</td>
                  <td className={cell}>
                    <p className="whitespace-nowrap text-slate-600">{m.expiryDate || '—'}</p>
                    {stockAlerts(m, today).map((a) => (
                      <span key={a} className={`mr-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${ALERT_CLASS[a]}`}>
                        {a}
                      </span>
                    ))}
                  </td>
                  <td className={cell}>
                    <div className="flex flex-wrap gap-1">
                      {can('pharmacy', 'edit') && (
                        <>
                          <button className={actionClass} onClick={() => setOpen({ kind: 'deliver', med: m })}>
                            Entregar
                          </button>
                          <button className={actionClass} onClick={() => setOpen({ kind: 'stock', action: 'receive', med: m })}>
                            Ingreso
                          </button>
                          {m.boxes > 0 && (
                            <button className={actionClass} onClick={() => setOpen({ kind: 'stock', action: 'open', med: m })}>
                              Abrir caja
                            </button>
                          )}
                          <button className={actionClass} onClick={() => setOpen({ kind: 'stock', action: 'adjust', med: m })}>
                            Ajuste
                          </button>
                          <button className={actionClass} onClick={() => setOpen({ kind: 'product', med: m })} title="Editar datos">
                            ✏️
                          </button>
                        </>
                      )}
                      {can('pharmacy', 'delete') && (
                        <button className={actionClass} onClick={() => handleDelete(m)} title="Eliminar">
                          🗑️
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    {loading
                      ? 'Cargando…'
                      : medications.length === 0
                        ? 'Aún no hay productos. Use "Importar Excel" o "Agregar producto".'
                        : 'Ningún producto coincide.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase text-slate-400">
                {['Fecha', 'Movimiento', 'Producto', 'Cantidad', 'Paciente', 'Responsable', 'Nota'].map((h) => (
                  <th key={h} className={cell}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {visibleMovements.map((m) => (
                <tr key={m.id} className="table-row">
                  <td className={`${cell} whitespace-nowrap text-xs text-slate-500`}>
                    {m.date} {m.time}
                  </td>
                  <td className={cell}>{MOVEMENT_LABELS[m.type]}</td>
                  <td className={`${cell} font-semibold`}>{m.medicationName}</td>
                  <td className={`${cell} whitespace-nowrap`}>{movementAmount(m)}</td>
                  <td className={cell}>{m.patientName ?? '—'}</td>
                  <td className={cell}>{m.userName ?? '—'}</td>
                  <td className={`${cell} text-slate-500`}>{m.note}</td>
                </tr>
              ))}
              {visibleMovements.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                    Sin movimientos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {open?.kind === 'product' && <ProductModal med={open.med} onClose={close} />}
      {open?.kind === 'stock' && <StockActionModal action={open.action} med={open.med} onClose={close} />}
      {open?.kind === 'deliver' && <DeliverModal medicationId={open.med.id} onClose={close} />}
      {open?.kind === 'import' && <ImportModal existing={medications} onClose={close} />}
    </div>
  )
}

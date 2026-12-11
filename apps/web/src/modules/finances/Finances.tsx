import { useMemo, useState } from 'react'
import { usePayments } from '../../hooks/usePayments'
import { useExpenses } from '../../hooks/useExpenses'
import { useSettings, useSettingsLive } from '../../hooks/useSettings'
import { useToast } from '../../components/ui/ToastProvider'
import { exportFinancesToExcel } from '../../utils/financesExcel'
import { toLocalISODate } from '../../utils/date'
import Incomes from './Incomes'
import Expenses from '../expenses/Expenses'

type Tab = 'incomes' | 'expenses'

/** First and last day of the current month, in local time. */
function currentMonth() {
  const now = new Date()
  return {
    from: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: toLocalISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  }
}

export default function Finances() {
  const [tab, setTab] = useState<Tab>('incomes')
  const { payments, loading: loadingPayments } = usePayments()
  const { expenses, loading: loadingExpenses } = useExpenses()
  const [range, setRange] = useState(currentMonth)

  const toast = useToast()
  const { settings } = useSettingsLive()
  const { save } = useSettings()
  const [editingOpening, setEditingOpening] = useState(false)
  const [openingInput, setOpeningInput] = useState('')
  const opening = settings.openingBalance ?? 0

  const totals = useMemo(() => {
    const income = payments.filter((p) => p.status === 'Pagado').reduce((a, b) => a + (b.amount || 0), 0)
    const expense = expenses.reduce((a, b) => a + (b.amount || 0), 0)
    return { income, expense, balance: opening + income - expense }
  }, [payments, expenses, opening])

  async function saveOpening() {
    const value = Number(openingInput.replace(',', '.'))
    if (!Number.isFinite(value)) {
      toast.error('Ingresa un monto válido')
      return
    }
    try {
      await save({ openingBalance: Math.round(value * 100) / 100 })
      toast.success('Saldo inicial guardado')
      setEditingOpening(false)
    } catch {
      toast.error('No se pudo guardar el saldo inicial')
    }
  }

  function downloadExcel() {
    if (range.from && range.to && range.from > range.to) {
      toast.error('La fecha "Desde" no puede ser mayor que "Hasta"')
      return
    }
    try {
      const downloaded = exportFinancesToExcel(payments, expenses, { ...range, openingBalance: opening })
      if (downloaded) toast.success('Excel descargado')
      else toast.error('No hay movimientos en ese rango')
    } catch {
      toast.error('No se pudo generar el Excel')
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Finanzas</h2>
          <p className="text-slate-500">Ingresos, egresos y saldo del centro</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <label className="flex w-full items-center gap-2 text-xs text-slate-500 sm:w-auto">
            Desde
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
              className="form-input"
            />
          </label>
          <label className="flex w-full items-center gap-2 text-xs text-slate-500 sm:w-auto">
            Hasta
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
              className="form-input"
            />
          </label>
          <button
            onClick={downloadExcel}
            disabled={loadingPayments || loadingExpenses}
            className="btn-primary w-full sm:w-auto"
          >
            📥 Descargar Excel
          </button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-hover rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Ingresos</p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">${totals.income.toFixed(2)}</p>
          <p className="mt-1 text-xs text-slate-400">Pagos recibidos</p>
        </div>
        <div className="card-hover rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Egresos</p>
          <p className="mt-2 text-2xl font-extrabold text-rose-700">${totals.expense.toFixed(2)}</p>
          <p className="mt-1 text-xs text-slate-400">Gastos del centro</p>
        </div>
        <div className="card-hover rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Saldo</p>
          <p className={`mt-2 text-2xl font-extrabold ${totals.balance >= 0 ? 'text-blue-700' : 'text-amber-700'}`}>
            ${totals.balance.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Saldo inicial + Ingresos − Egresos</p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white px-5 py-3 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Saldo inicial (mes anterior)</span>
        {editingOpening ? (
          <>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveOpening()}
              className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button onClick={saveOpening} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white">
              Guardar
            </button>
            <button onClick={() => setEditingOpening(false)} className="text-sm text-slate-500">
              Cancelar
            </button>
          </>
        ) : (
          <>
            <span className="text-lg font-extrabold text-slate-800">${opening.toFixed(2)}</span>
            <button
              onClick={() => {
                setOpeningInput(opening ? String(opening) : '')
                setEditingOpening(true)
              }}
              className="text-sm font-bold text-emerald-700 hover:underline"
            >
              {settings.openingBalance === undefined ? 'Definir' : 'Editar'}
            </button>
          </>
        )}
      </div>

      <div className="mb-4 border-b border-slate-200">
        <nav className="-mb-px flex gap-6" aria-label="Tabs">
          <button
            onClick={() => setTab('incomes')}
            className={`whitespace-nowrap border-b-2 px-1 py-3 text-sm font-bold transition
              ${tab === 'incomes'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}
          >
            Ingresos
          </button>
          <button
            onClick={() => setTab('expenses')}
            className={`whitespace-nowrap border-b-2 px-1 py-3 text-sm font-bold transition
              ${tab === 'expenses'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}
          >
            Egresos
          </button>
        </nav>
      </div>

      {tab === 'incomes' ? <Incomes /> : <Expenses showSummary={false} />}
    </div>
  )
}

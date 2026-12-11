import * as XLSX from 'xlsx'
import type { Payment } from '../types/payment'
import type { Expense } from '../types/expense'
import { todayISO } from './date'

export interface FinancesExportMeta {
  /** ISO yyyy-mm-dd; empty means no lower bound. */
  from: string
  /** ISO yyyy-mm-dd; empty means no upper bound. */
  to: string
  openingBalance: number
}

const money = (n: number): number => Math.round(n * 100) / 100

function sheet(rows: Record<string, unknown>[], headers: string[], widths: number[]): XLSX.WorkSheet {
  // `header` keeps the column titles even when there are no rows.
  const ws = XLSX.utils.json_to_sheet(rows, { header: headers })
  ws['!cols'] = widths.map((wch) => ({ wch }))
  return ws
}

/**
 * Export incomes and expenses within a date range to a workbook with the sheets
 * `Resumen`, `Ingresos` and `Egresos`.
 *
 * Returns `false`, without downloading anything, when the range has no records.
 */
export function exportFinancesToExcel(
  payments: Payment[],
  expenses: Expense[],
  { from, to, openingBalance }: FinancesExportMeta,
): boolean {
  const inRange = (r: { date: string }) => (!from || r.date >= from) && (!to || r.date <= to)
  const byDate = (a: { date: string }, b: { date: string }) => (a.date ?? '').localeCompare(b.date ?? '')

  const incomeList = payments.filter(inRange).sort(byDate)
  const expenseList = expenses.filter(inRange).sort(byDate)
  if (incomeList.length === 0 && expenseList.length === 0) return false

  const sumStatus = (status: Payment['status']) =>
    incomeList.filter((p) => p.status === status).reduce((a, b) => a + (b.amount || 0), 0)
  // Same rule as the cards on screen: only paid payments count as income.
  const income = sumStatus('Pagado')
  const expense = expenseList.reduce((a, b) => a + (b.amount || 0), 0)

  const summary = [
    { Campo: 'Desde', Valor: from || 'Todo' },
    { Campo: 'Hasta', Valor: to || 'Todo' },
    { Campo: 'Saldo inicial', Valor: money(openingBalance) },
    { Campo: 'Total ingresos (pagados)', Valor: money(income) },
    { Campo: 'Total pendiente por cobrar', Valor: money(sumStatus('Pendiente')) },
    { Campo: 'Total egresos', Valor: money(expense) },
    { Campo: 'Saldo (inicial + ingresos − egresos)', Valor: money(openingBalance + income - expense) },
    { Campo: 'Número de ingresos', Valor: incomeList.length },
    { Campo: 'Número de egresos', Valor: expenseList.length },
  ]

  const incomeRows = incomeList.map((p) => ({
    Fecha: p.date,
    Paciente: p.patientName,
    Concepto: p.concept,
    Monto: p.amount ?? 0,
    Método: p.method,
    Estado: p.status,
    'Próximo pago': p.nextPaymentDate ?? '',
    Comprobante: p.receiptUrl ?? '',
  }))

  const expenseRows = expenseList.map((e) => ({
    Fecha: e.date,
    Concepto: e.concept,
    Categoría: e.category,
    Monto: e.amount ?? 0,
    Método: e.method,
    Descripción: e.description ?? '',
    Comprobante: e.receiptUrl ?? '',
  }))

  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet(summary, ['Campo', 'Valor'], [36, 16]), 'Resumen')
  XLSX.utils.book_append_sheet(
    book,
    sheet(
      incomeRows,
      ['Fecha', 'Paciente', 'Concepto', 'Monto', 'Método', 'Estado', 'Próximo pago', 'Comprobante'],
      [12, 32, 28, 10, 14, 12, 14, 40],
    ),
    'Ingresos',
  )
  XLSX.utils.book_append_sheet(
    book,
    sheet(
      expenseRows,
      ['Fecha', 'Concepto', 'Categoría', 'Monto', 'Método', 'Descripción', 'Comprobante'],
      [12, 32, 18, 10, 14, 40, 40],
    ),
    'Egresos',
  )

  const range = from || to ? `${from || 'inicio'}_${to || todayISO()}` : `todo-${todayISO()}`
  XLSX.writeFile(book, `finanzas-${range}.xlsx`)
  return true
}

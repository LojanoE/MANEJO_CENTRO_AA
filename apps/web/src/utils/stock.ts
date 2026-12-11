import type { Medication } from '../types/medication'

export interface Quantity {
  boxes: number
  units: number
}

/** Stock resultante; lanza si alguna cantidad quedaría en negativo. */
export function applyDelta(stock: Quantity, delta: Quantity): Quantity {
  const next = { boxes: stock.boxes + delta.boxes, units: stock.units + delta.units }
  if (next.boxes < 0) throw new Error(`No hay suficientes cajas (quedan ${stock.boxes}).`)
  if (next.units < 0) {
    const hint = stock.boxes > 0 ? ' Abra una caja desde Medicación.' : ''
    throw new Error(`No hay suficientes unidades sueltas (quedan ${stock.units}).${hint}`)
  }
  return next
}

/** "X 20 TAB" en el nombre sugiere cuántas unidades trae la caja. */
export function unitsPerBoxFromName(name: string): number | null {
  const m = name.match(/\bX\s*(\d+)\s*(TABS?|CAPS?|COMP?|SOBRE|SOB|AMP|OVULO)\b/i)
  return m ? Number(m[1]) : null
}

export const addDays = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export type StockAlert = 'Vencido' | 'Por vencer' | 'Agotado'

export function stockAlerts(m: Pick<Medication, 'boxes' | 'units' | 'expiryDate'>, today: string): StockAlert[] {
  const alerts: StockAlert[] = []
  if (m.expiryDate && m.expiryDate < today) alerts.push('Vencido')
  else if (m.expiryDate && m.expiryDate <= addDays(today, 90)) alerts.push('Por vencer')
  if (m.boxes + m.units === 0) alerts.push('Agotado')
  return alerts
}

export const quantityText = (boxes: number, units: number): string =>
  [boxes ? `${boxes} caja(s)` : '', units ? `${units} und` : ''].filter(Boolean).join(' + ') || '0'

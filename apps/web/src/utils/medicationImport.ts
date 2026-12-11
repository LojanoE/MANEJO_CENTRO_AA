import * as XLSX from 'xlsx'
import type { MedicationCategory, MedicationInput } from '../types/medication'
import { unitsPerBoxFromName } from './stock'

const SHEETS: [string, MedicationCategory][] = [
  ['MEDICAMENTOS', 'Medicamento'],
  ['INSUMOS', 'Insumo'],
]

const text = (v: unknown) => String(v ?? '').trim()
const count = (v: unknown) => Math.max(0, Math.round(Number(v) || 0))

/** Fecha de Excel (número de serie) o texto ISO → yyyy-mm-dd, sin zonas horarias. */
function isoDate(v: unknown): string {
  if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v)
    return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : ''
  }
  const s = text(v)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''
}

export const normalizeName = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase()

/**
 * Lee las hojas MEDICAMENTOS e INSUMOS del libro del centro. Las demás hojas se
 * ignoran. Omite filas sin nombre y nombres repetidos.
 */
export function parseMedicationExcel(buffer: ArrayBuffer): MedicationInput[] {
  const book = XLSX.read(buffer, { type: 'array' })
  const seen = new Set<string>()
  const out: MedicationInput[] = []
  for (const [sheetName, category] of SHEETS) {
    const sheet = book.Sheets[book.SheetNames.find((n) => normalizeName(n) === sheetName) ?? '']
    if (!sheet) continue
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
    // La fila de títulos no siempre es la primera (la hoja del centro empieza con una vacía).
    const headerRow = rows.findIndex((r) => r.some((c) => normalizeName(String(c)) === 'NOMBRE'))
    if (headerRow < 0) continue
    const header = rows[headerRow].map((h) => normalizeName(String(h)))
    const col = (prefix: string) => header.findIndex((h) => h.startsWith(prefix))
    const idx = {
      code: col('CODIGO'),
      laboratory: col('LABORATORIO'),
      name: col('NOMBRE'),
      compound: col('COMPUESTO'),
      boxes: col('CAJAS'),
      units: col('FRACCIONES'),
      manufacture: col('FECHA ELAB'),
      // La hoja dice "FECHA VECIMIENTO" (sin la N).
      expiry: col('FECHA VEC') >= 0 ? col('FECHA VEC') : col('FECHA VENC'),
    }
    if (idx.name < 0) continue
    for (const row of rows.slice(headerRow + 1)) {
      const name = text(row[idx.name]).replace(/\s+/g, ' ')
      if (!name || seen.has(normalizeName(name))) continue
      seen.add(normalizeName(name))
      out.push({
        name,
        category,
        code: text(row[idx.code]),
        laboratory: text(row[idx.laboratory]),
        compound: text(row[idx.compound]),
        boxes: count(row[idx.boxes]),
        units: count(row[idx.units]),
        unitsPerBox: unitsPerBoxFromName(name),
        manufactureDate: isoDate(row[idx.manufacture]),
        expiryDate: isoDate(row[idx.expiry]),
      })
    }
  }
  return out
}

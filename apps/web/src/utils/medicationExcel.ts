import * as XLSX from 'xlsx'
import { MOVEMENT_LABELS, type Medication, type MedicationMovement } from '../types/medication'
import { stockAlerts } from './stock'

export function exportMedicationsToExcel(medications: Medication[], movements: MedicationMovement[], today: string): void {
  const book = XLSX.utils.book_new()
  const stock = XLSX.utils.json_to_sheet(
    medications.map((m) => ({
      Tipo: m.category,
      Código: m.code,
      Nombre: m.name,
      Laboratorio: m.laboratory,
      Compuesto: m.compound,
      Cajas: m.boxes,
      Fracciones: m.units,
      Elaboración: m.manufactureDate,
      Vencimiento: m.expiryDate,
      Avisos: stockAlerts(m, today).join(', '),
    })),
  )
  stock['!cols'] = [12, 10, 36, 18, 22, 8, 11, 12, 12, 22].map((wch) => ({ wch }))
  XLSX.utils.book_append_sheet(book, stock, 'Stock')

  const log = XLSX.utils.json_to_sheet(
    movements.map((m) => ({
      Fecha: m.date,
      Hora: m.time,
      Movimiento: MOVEMENT_LABELS[m.type],
      Producto: m.medicationName,
      Cajas: m.boxes,
      Fracciones: m.units,
      Paciente: m.patientName ?? '',
      Responsable: m.userName ?? '',
      Nota: m.note,
    })),
  )
  log['!cols'] = [12, 8, 14, 36, 8, 11, 30, 22, 36].map((wch) => ({ wch }))
  XLSX.utils.book_append_sheet(book, log, 'Movimientos')
  XLSX.writeFile(book, `medicacion-${today}.xlsx`)
}

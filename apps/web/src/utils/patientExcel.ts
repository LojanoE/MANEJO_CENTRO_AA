import * as XLSX from 'xlsx'
import type { PatientDossier } from './patientDossier'
import type { Attention } from './weeklyReport'
import type { WorkLogEntry } from '../types/workLog'
import {
  entryFormLabel,
  diagnosticosText,
  tratamientoText,
  evolucionText,
  observacionesText,
  signosVitalesText,
  antecedentesText,
  antecedentesPersonalesText,
  ginecoObstetricosText,
  marcasCorporalesText,
  revisionSistemasText,
  notasEnfermeriaText,
  examenFisicoText,
  prescripcionesText,
} from './mspEntry'

const clean = (v: unknown): string => (typeof v === 'string' ? v : '')

/**
 * Export one or many dossiers to a single .xlsx workbook.
 *
 * Every sheet starts with `PACIENTE` (upper case) so the sheets can be cross
 * referenced; patients are listed A→Z. Headers are upper-case Spanish.
 */
export function exportDossiersToExcel(dossiers: PatientDossier[], filename: string): void {
  const book = XLSX.utils.book_new()
  const upper = (name: string) => name.trim().toLocaleUpperCase('es')
  dossiers = [...dossiers].sort((a, b) =>
    a.patient.name.trim().localeCompare(b.patient.name.trim(), 'es', { sensitivity: 'base' }),
  )

  const patients = dossiers.map(({ patient: p }) => ({
    PACIENTE: upper(p.name),
    'CÉDULA': p.idCard ?? '',
    'FECHA DE NACIMIENTO': p.birthDate ?? '',
    'EDAD': p.age,
    'ESTADO CIVIL': p.maritalStatus ?? '',
    'RELIGIÓN': p.religion ?? '',
    'OCUPACIÓN': p.occupation ?? '',
    'INSTRUCCIÓN': p.education ?? '',
    'TELÉFONO': p.phone,
    'CORREO': p.email ?? '',
    'DIRECCIÓN': p.address ?? '',
    'PADRINO': p.sponsor ?? '',
    'REPRESENTANTE': p.representativeName ?? '',
    'TELÉFONO DEL REPRESENTANTE': p.representativePhone ?? '',
    'FECHA DE INGRESO': p.admission,
    'FASE': p.stage,
    'ESTADO': p.status,
    'MÉDICO ASIGNADO': p.assignedDoctorName ?? '',
    'CUOTA MENSUAL': p.monthlyFee ?? '',
    'PRÓXIMO PAGO': p.nextPaymentDate ?? '',
  }))

  const entries = dossiers.flatMap(({ patient, entries: list }) =>
    list.map((e) => ({
      PACIENTE: upper(patient.name),
      'FECHA': e.date,
      'FORMULARIO': entryFormLabel(e),
      'TÍTULO': e.title,
      'MOTIVO DE CONSULTA': clean(e.motivoConsulta),
      'ENFERMEDAD ACTUAL': clean(e.enfermedadActual),
      'ANTECEDENTES PERSONALES': antecedentesPersonalesText(e),
      'GINECO OBSTÉTRICOS Y ANDROLÓGICOS': ginecoObstetricosText(e),
      'ANTECEDENTES FAMILIARES': antecedentesText(e.antecedentesFamiliaresMarcados, e.antecedentesFamiliares),
      'SIGNOS VITALES': signosVitalesText(e),
      'REVISIÓN DE ÓRGANOS Y SISTEMAS': revisionSistemasText(e),
      'EXAMEN FÍSICO': examenFisicoText(e),
      'MARCAS CORPORALES': marcasCorporalesText(e),
      'ANÁLISIS': clean(e.analisis),
      'DIAGNÓSTICOS': diagnosticosText(e),
      'EVOLUCIÓN': evolucionText(e),
      'PRESCRIPCIONES': prescripcionesText(e),
      'NOTAS DE ENFERMERÍA': notasEnfermeriaText(e),
      'PLAN DE TRATAMIENTO': tratamientoText(e),
      'OBSERVACIONES': observacionesText(e),
    })),
  )

  const payments = dossiers.flatMap(({ patient, payments: list }) =>
    list.map((p) => ({
      PACIENTE: upper(patient.name),
      'FECHA': p.date,
      'CONCEPTO': p.concept,
      'MONTO': p.amount ?? 0,
      'ESTADO': p.status,
      'MÉTODO': p.method,
      'PRÓXIMO PAGO': p.nextPaymentDate ?? '',
    })),
  )

  const visits = dossiers.flatMap(({ patient, visits: list }) =>
    list.map((v) => ({
      PACIENTE: upper(patient.name),
      'FECHA': v.date,
      'HORA': v.time,
      'VISITANTE': v.visitor,
      'TIPO': v.type,
      'ESTADO': v.status,
      'MÉDICO': v.doctorName ?? '',
      'NOTAS': v.notes ?? '',
    })),
  )

  const auths = dossiers.flatMap(({ patient, auths: list }) =>
    list.map((a) => ({
      PACIENTE: upper(patient.name),
      'FECHA': a.date,
      'TIPO': a.type,
      'ESTADO': a.status,
      'MÉDICO': a.doctorName ?? '',
      'NOTAS': a.notes ?? '',
    })),
  )

  const tasks = dossiers.flatMap(({ patient, tasks: list }) =>
    list.map((t) => ({
      PACIENTE: upper(patient.name),
      'TÍTULO': t.title,
      'DESCRIPCIÓN': t.description ?? '',
      'CATEGORÍA': t.category,
      'ASIGNADO A': t.assignedToName ?? '',
      'VENCIMIENTO': t.dueDate ?? '',
      'PRIORIDAD': t.priority,
      'ESTADO': t.status,
      'COMPLETADA EL': t.completedAt ?? '',
    })),
  )

  const sheets: [string, Record<string, unknown>[]][] = [
    ['Pacientes', patients],
    ['Historia clínica', entries],
    ['Pagos', payments],
    ['Visitas', visits],
    ['Autorizaciones', auths],
    ['Tareas', tasks],
  ]

  for (const [name, rows] of sheets) {
    // A sheet built from [] has no header row at all; keep the sheet anyway so
    // the workbook shape is identical for every export.
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name)
  }

  XLSX.writeFile(book, filename)
}

/** `expediente-juan-perez-2026-08-24.xlsx` */
export function dossierFilename(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `expediente-${slug || 'pacientes'}-${new Date().toISOString().slice(0, 10)}.xlsx`
}

export interface WeeklyReportMeta {
  professionalName: string
  from: string
  to: string
}

/**
 * Export a professional's week to a workbook: `Atenciones` (one row per
 * clinical entry), `Otras actividades` (the bitácora) and `Resumen` (totals
 * for the covering letter / quick check against the printed PDF).
 */
export function exportWeeklyToExcel(
  attentions: Attention[],
  activities: WorkLogEntry[],
  meta: WeeklyReportMeta,
  filename: string,
): void {
  const book = XLSX.utils.book_new()

  const rows = attentions.map((a) => ({
    fecha: a.date,
    paciente: a.patientName,
    cedula: a.patientIdCard,
    edad: a.patientAge,
    fase: a.patientStage,
    estado: a.patientStatus,
    tipoAtencion: a.type,
    titulo: a.title,
    diagnostico: a.diagnostico,
    tratamiento: a.tratamiento,
    evolucion: a.evolucion,
    observaciones: a.observaciones,
    profesional: a.authorName ?? meta.professionalName,
  }))
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Atenciones')

  if (activities.length > 0) {
    const activityRows = activities.map((a) => ({
      fecha: a.date,
      actividad: a.activity,
      paciente: a.patientName ?? '',
      descripcion: a.description,
    }))
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(activityRows), 'Otras actividades')
  }

  const uniquePatients = new Set(attentions.map((a) => a.patientId)).size
  const byType = new Map<string, number>()
  for (const a of attentions) byType.set(a.type, (byType.get(a.type) ?? 0) + 1)

  const summaryRows: Record<string, unknown>[] = [
    { campo: 'Profesional', valor: meta.professionalName },
    { campo: 'Semana desde', valor: meta.from },
    { campo: 'Semana hasta', valor: meta.to },
    { campo: 'Total de atenciones', valor: attentions.length },
    { campo: 'Pacientes distintos', valor: uniquePatients },
    { campo: 'Otras actividades', valor: activities.length },
    ...Array.from(byType.entries()).map(([tipo, count]) => ({ campo: `Tipo — ${tipo}`, valor: count })),
  ]
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(summaryRows), 'Resumen')

  XLSX.writeFile(book, filename)
}

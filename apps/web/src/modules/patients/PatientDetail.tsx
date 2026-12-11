import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { usePatients } from '../../hooks/usePatients'
import { usePayments } from '../../hooks/usePayments'
import { useVisits } from '../../hooks/useVisits'
import { useRecords, useRecordEntries } from '../../hooks/useRecords'
import { usePatientAdmissions } from '../../hooks/useAdmissions'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/ui/ToastProvider'
import { useConfirm } from '../../components/ui/ConfirmProvider'
import { buildDossiersFor } from '../../utils/patientDossier'
import { exportDossiersToExcel, dossierFilename } from '../../utils/patientExcel'
import { logActivity } from '../../firebase/firestore'
import { daysBetween, formatTimestamp, todayISO } from '../../utils/date'
import StatusBadge from '../../components/ui/StatusBadge'
import { compareEntriesAsc, entryDateTime, entryDisplaySections, entryFormBadge, entryVisual } from '../../utils/mspEntry'
import { admissionMissingFields } from '../../utils/admission'
import { sexLabel } from '../../utils/clinicalPrint'
import type { Payment } from '../../types/payment'
import type { Visit } from '../../types/visit'

type Tab = 'resumen' | 'pagos' | 'historial' | 'internamientos' | 'visitas'

export default function PatientDetail() {
  const { patientId } = useParams<{ patientId: string }>()
  const navigate = useNavigate()
  const { can } = usePermissions()
  // La ficha también la abre el equipo clínico, que no tiene acceso a finanzas.
  const showFinance = can('finances', 'view')

  const toast = useToast()
  const confirm = useConfirm()

  const [tab, setTab] = useState<Tab>('resumen')
  const [exporting, setExporting] = useState(false)

  const { patients, loading: patientsLoading } = usePatients()
  const { payments, loading: paymentsLoading } = usePayments()
  const { visits, loading: visitsLoading } = useVisits()
  const { records, loading: recordsLoading } = useRecords()

  const patient = useMemo(() => patients.find((p) => p.id === patientId), [patients, patientId])
  const { admissions, undoDischarge } = usePatientAdmissions(patient)

  const patientPayments = useMemo(
    () => payments.filter((p) => p.patientId === patientId).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [payments, patientId],
  )

  const patientVisits = useMemo(
    () => visits.filter((v) => v.patientId === patientId).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [visits, patientId],
  )

  const record = useMemo(() => records.find((r) => r.patientId === patientId), [records, patientId])
  const { entries, loading: entriesLoading } = useRecordEntries(record?.id)

  const stats = useMemo(() => {
    const paid = patientPayments.filter((p) => p.status === 'Pagado').reduce((sum, p) => sum + (p.amount ?? 0), 0)
    const pending = patientPayments.filter((p) => p.status === 'Pendiente').reduce((sum, p) => sum + (p.amount ?? 0), 0)
    return {
      totalPayments: patientPayments.length,
      paid,
      pending,
      totalVisits: patientVisits.length,
      totalEntries: entries.length,
    }
  }, [patientPayments, patientVisits, entries])

  const sortedEntries = useMemo(() => [...entries].sort(compareEntriesAsc), [entries])

  const loading = patientsLoading || paymentsLoading || visitsLoading || recordsLoading

  /** Deshace un alta equivocada: reabre el internamiento y devuelve el estado.
   * La epicrisis se conserva; borrarla es una decisión aparte. */
  async function handleUndoDischarge() {
    if (!patient) return
    const ok = await confirm({
      title: 'Anular el alta',
      message: `Se reabrirá el internamiento de ${patient.name} y volverá al estado "Activo". La epicrisis (MSP 006) se conserva en el historial clínico: si también fue un error, elimínela desde ahí.`,
    })
    if (!ok) return
    try {
      await undoDischarge()
      toast.success('Alta anulada: el internamiento vuelve a estar abierto.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo anular el alta.')
    }
  }

  /** Download this patient's whole dossier as a workbook, and leave a trace in
   * the activity log — extracting clinical records is itself auditable. */
  async function handleExportExcel() {
    if (!patient) return
    setExporting(true)
    try {
      const dossiers = await buildDossiersFor([patient])
      exportDossiersToExcel(dossiers, dossierFilename(patient.name))
      await logActivity({
        type: 'records_exported',
        message: 'Expediente exportado (Excel)',
        submessage: patient.name,
        refId: patient.id,
        color: 'bg-slate-500',
        icon: '📊',
      })
      toast.success('Expediente exportado.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo exportar el expediente.')
    } finally {
      setExporting(false)
    }
  }

  if (loading && !patient) {
    return (
      <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-slate-500">Cargando ficha del paciente…</div>
    )
  }

  if (!patient) {
    return (
      <div>
        <button onClick={() => navigate('/patients')} className="text-sm font-medium text-slate-500 hover:text-emerald-700 transition mb-4">
          ← Volver a Pacientes
        </button>
        <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-slate-500">Paciente no encontrado.</div>
      </div>
    )
  }

  // Pendientes del flujo del expediente para este paciente.
  const missingAdmission = admissionMissingFields(patient)
  // Alta del internamiento mas reciente: la cierra la epicrisis (MSP 006) y
  // queda en la admision; la ficha guarda una copia del ultimo egreso.
  const lastAdmission = admissions[admissions.length - 1]
  const lastClosed = [...admissions].reverse().find((a) => a.dischargeDate)
  const dischargeDate = patient.dischargeDate ?? lastClosed?.dischargeDate ?? null
  const dischargeType = patient.dischargeType ?? lastClosed?.dischargeType ?? null
  const isDischarged = patient.status === 'Alta' || (patient.status === 'Inactivo' && Boolean(dischargeDate))
  const epicrisisById = (id?: string | null) => (id ? sortedEntries.find((e) => e.id === id) : undefined)
  // La del internamiento actual; las anteriores a un reingreso no cuentan.
  const epicrisis =
    epicrisisById(lastClosed?.epicrisisEntryId) ??
    [...sortedEntries].reverse().find((e) => e.formType === '006' && (!lastAdmission || (e.fechaEgreso ?? e.date) >= lastAdmission.date))
  const needsEpicrisis = patient.status === 'Alta' && !entriesLoading && !epicrisis
  const canDischarge = can('records', 'create') && !isDischarged

  return (
    <div>
      <div className="mb-4">
        <button onClick={() => navigate('/patients')} className="text-sm font-medium text-slate-500 hover:text-emerald-700 transition">
          ← Volver a Pacientes
        </button>
      </div>

      {/* Header */}
      <div className="mb-6 rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex items-center gap-4">
            {patient.photoUrl ? (
              <img src={patient.photoUrl} alt={patient.name} className="h-16 w-16 rounded-full object-cover border border-slate-200" />
            ) : (
              <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center text-2xl border border-slate-200">👤</div>
            )}
            <div>
              <h2 className="text-2xl font-bold text-slate-800">{patient.name}</h2>
              <p className="text-sm text-slate-500">
                {patient.idCard ?? '—'} · {patient.phone} · Ingreso: {patient.admission}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <StatusBadge status={patient.stage} variant="custom" />
                <StatusBadge status={patient.status} />
                {showFinance && patient.nextPaymentDate && (
                  <span className="status-badge bg-blue-50 text-blue-700">Próximo pago: {patient.nextPaymentDate}</span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full sm:w-auto">
            {/* Cada atajo pertenece a un módulo distinto, así que se consulta
                el permiso de su propio módulo en vez de agruparlos. */}
            {can('finances', 'create') && (
              <button onClick={() => navigate('/finances')} className="btn-secondary text-xs w-full sm:w-auto">
                💰 Registrar pago
              </button>
            )}
            {can('visits', 'create') && (
              <button onClick={() => navigate('/visits')} className="btn-secondary text-xs w-full sm:w-auto">
                📅 Nueva visita
              </button>
            )}
            {/* Ver la ficha es de lectura; abrirla la crea, y eso sí requiere permiso. */}
            {(record || can('records', 'create')) && (
              <button
                onClick={() => navigate(record ? `/records/${record.id}` : `/records/new/${patient.id}`)}
                className="btn-secondary text-xs w-full sm:w-auto"
              >
                📝 {record ? 'Ver ficha médica' : 'Abrir ficha médica'}
              </button>
            )}
            <button
              onClick={() => navigate(`/medical/formatos?paciente=${patient.id}`)}
              className="btn-secondary text-xs w-full sm:w-auto"
            >
              🗂️ Formatos
            </button>
            <button
              onClick={() => navigate(`/patients/${patient.id}/admision`)}
              className="btn-secondary text-xs w-full sm:w-auto"
            >
              🪪 Admisión (001)
            </button>
            {canDischarge && (
              <button
                onClick={() => record && navigate(`/records/${record.id}/entry?form=006`)}
                disabled={!record}
                title={record ? 'Registrar la epicrisis (MSP 006) y cerrar el internamiento' : 'Primero abra la ficha medica del paciente'}
                className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 transition disabled:cursor-not-allowed disabled:opacity-50 w-full sm:w-auto"
              >
                🏁 Dar de alta
              </button>
            )}
            {can('psychology', 'view') && (
              <button
                onClick={() => navigate(`/psychology/${patient.id}`)}
                className="btn-secondary text-xs w-full sm:w-auto"
              >
                🧠 Psicología
              </button>
            )}
            {can('social', 'view') && (
              <button
                onClick={() => navigate(`/social/${patient.id}`)}
                className="btn-secondary text-xs w-full sm:w-auto"
              >
                🏠 Trabajo Social
              </button>
            )}
            {can('occupational', 'view') && (
              <button
                onClick={() => navigate(`/occupational/${patient.id}`)}
                className="btn-secondary text-xs w-full sm:w-auto"
              >
                🧩 Ocupacional
              </button>
            )}
            <a
              href={`#/print/patient/${patient.id}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary text-xs w-full sm:w-auto text-center"
            >
              🖨️ Imprimir ficha
            </a>
            {/* Exportación del expediente íntegro (auditoría): disponible para
                los tres roles, por eso va fuera del bloque `canManage`. */}
            <a
              href={`#/print/patient-file/${patient.id}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary text-xs w-full sm:w-auto text-center"
            >
              📄 Expediente completo
            </a>
            <button
              onClick={handleExportExcel}
              disabled={exporting}
              className="btn-secondary text-xs w-full sm:w-auto disabled:opacity-60"
            >
              {exporting ? 'Exportando…' : '📊 Exportar Excel'}
            </button>
          </div>
        </div>
      </div>

      {isDischarged && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-rose-50 border border-rose-200 px-5 py-4">
          <div>
            <p className="font-bold text-rose-800">
              🏁 {patient.status === 'Alta' ? 'Dado de alta' : 'Egreso'} {dischargeDate ? `el ${dischargeDate}` : '(fecha sin registrar)'}
              {dischargeType ? ` · ${dischargeType}` : ''}
            </p>
            <p className="mt-0.5 text-sm text-rose-700">
              {lastClosed && dischargeDate
                ? `Internamiento del ${lastClosed.date} al ${dischargeDate} (${daysBetween(lastClosed.date, dischargeDate) ?? '—'} dias). `
                : ''}
              Todo el expediente sigue disponible para consulta.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {record && epicrisis && (
              <a
                href={`#/print/msp/${record.id}/${epicrisis.id}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary text-xs text-center"
              >
                📄 Ver epicrisis
              </a>
            )}
            <button onClick={() => setTab('internamientos')} className="btn-secondary text-xs">
              🗂️ Internamientos
            </button>
            {can('records', 'edit') && (
              <button onClick={handleUndoDischarge} className="btn-secondary text-xs">
                ✖ Anular alta
              </button>
            )}
            {can('patients', 'edit') && (
              <button onClick={() => navigate(`/patients/${patient.id}/admision?reingreso=1`)} className="btn-primary text-xs">
                ↩ Registrar reingreso
              </button>
            )}
          </div>
        </div>
      )}

      {(needsEpicrisis || missingAdmission.length > 0) && (
        <div className="mb-6 space-y-2">
          {needsEpicrisis && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
              <span>
                🏁 <strong>Paciente de alta sin epicrisis (MSP 006).</strong>{' '}
                {record ? 'Se genera como borrador con su historia clínica.' : 'No tiene historia clínica abierta.'}
              </span>
              {record && can('records', 'create') && (
                <button
                  onClick={() => navigate(`/records/${record.id}/entry?form=006`)}
                  className="btn-secondary text-xs self-start sm:self-auto"
                >
                  Crear epicrisis
                </button>
              )}
            </div>
          )}
          {missingAdmission.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
              <span>
                🪪 <strong>Admisión incompleta:</strong> faltan {missingAdmission.length} datos del MSP 001 (
                {missingAdmission.slice(0, 3).join(', ')}
                {missingAdmission.length > 3 ? '…' : ''}).
              </span>
              <button
                onClick={() => navigate(`/patients/${patient.id}/admision`)}
                className="btn-secondary text-xs self-start sm:self-auto"
              >
                Completar admisión
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-4 border-b border-slate-200 overflow-x-auto">
        <nav className="-mb-px flex gap-6 whitespace-nowrap" aria-label="Tabs">
          {[
            { key: 'resumen', label: 'Resumen' },
            ...(showFinance ? [{ key: 'pagos', label: 'Pagos' }] : []),
            { key: 'historial', label: 'Historial clínico' },
            { key: 'internamientos', label: `Internamientos (${admissions.length})` },
            { key: 'visitas', label: 'Visitas' },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as Tab)}
              className={`whitespace-nowrap border-b-2 px-1 py-3 text-sm font-bold transition shrink-0
                ${tab === t.key ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Resumen */}
      {tab === 'resumen' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {showFinance ? (
              <>
                <StatCard label="Pagos registrados" value={stats.totalPayments} color="emerald" />
                <StatCard label="Total pagado" value={`$${stats.paid.toFixed(2)}`} color="emerald" />
                <StatCard label="Pendiente" value={`$${stats.pending.toFixed(2)}`} color={stats.pending > 0 ? 'amber' : 'slate'} />
              </>
            ) : (
              <>
                <StatCard label="Entradas clínicas" value={stats.totalEntries} color="emerald" />
                <StatCard label="Fase" value={patient.stage} color="slate" />
                <StatCard label="Estado" value={patient.status} color="slate" />
              </>
            )}
            <StatCard label="Visitas" value={stats.totalVisits} color="blue" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
              <h3 className="font-bold text-slate-800 mb-3">Información general</h3>
              <div className="space-y-2.5 text-sm">
                <InfoRow label="Edad" value={`${patient.age} años`} />
                <InfoRow label="Sexo" value={sexLabel(patient.sex) || '—'} />
                <InfoRow label="Estado civil" value={patient.maritalStatus ?? '—'} />
                <InfoRow label="Religión" value={patient.religion ?? '—'} />
                <InfoRow label="Ocupación" value={patient.occupation ?? '—'} />
                <InfoRow label="Educación" value={patient.education ?? '—'} />
                <InfoRow label="Dirección" value={patient.address ?? '—'} />
                <InfoRow label="Email" value={patient.email ?? '—'} />
                <InfoRow label="Padrino" value={patient.sponsor ?? '—'} />
                <InfoRow label="Representante" value={patient.representativeName || '—'} />
                <InfoRow label="Teléfono representante" value={patient.representativePhone || '—'} />
                <InfoRow label="Doctor asignado" value={patient.assignedDoctorName ?? '—'} />
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
              <h3 className="font-bold text-slate-800 mb-3">Resumen médico y visitas</h3>
              <div className="space-y-2.5 text-sm">
                <InfoRow label="Ficha médica" value={record ? 'Abierta' : 'Sin abrir'} />
                <InfoRow label="Entradas clínicas" value={String(stats.totalEntries)} />
                <InfoRow
                  label="Admisión (MSP 001)"
                  value={missingAdmission.length === 0 ? 'Completa' : `Faltan ${missingAdmission.length} datos`}
                />
                <InfoRow
                  label="Epicrisis (MSP 006)"
                  value={epicrisis ? `Egreso ${epicrisis.fechaEgreso ?? epicrisis.date}` : 'Sin registrar'}
                />
                <InfoRow label="Última actualización" value={formatTimestamp(record?.updatedAt)} />
                {showFinance && (
                  <>
                    <InfoRow label="Próximo pago" value={patient.nextPaymentDate ?? '—'} />
                    <InfoRow label="Cuota mensual" value={`$${(patient.monthlyFee ?? 0).toFixed(2)}`} />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pagos */}
      {tab === 'pagos' && showFinance && (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase text-slate-400">
                  <th className="px-4 lg:px-6 py-3.5">Fecha</th>
                  <th className="px-4 lg:px-6 py-3.5">Concepto</th>
                  <th className="px-4 lg:px-6 py-3.5">Monto</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden md:table-cell">Método</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden lg:table-cell">Próximo pago</th>
                  <th className="px-4 lg:px-6 py-3.5">Estado</th>
                  <th className="px-4 lg:px-6 py-3.5">Comp.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {patientPayments.map((p) => (
                  <PaymentRow key={p.id} payment={p} />
                ))}
                {patientPayments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-sm text-slate-400">
                      No hay pagos registrados para este paciente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Historial clínico */}
      {tab === 'historial' && (
        <div>
          {!record && (
            <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-slate-500 mb-6">
              <p className="mb-4">Este paciente aún no tiene ficha médica abierta.</p>
              {can('records', 'create') && (
                <button onClick={() => navigate(`/records/new/${patient.id}`)} className="btn-primary">
                  Abrir ficha médica
                </button>
              )}
            </div>
          )}

          {record && entriesLoading && (
            <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-slate-500">Cargando entradas…</div>
          )}

          {record && !entriesLoading && sortedEntries.length === 0 && (
            <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-slate-500 mb-6">
              La ficha médica está abierta pero aún no tiene entradas.
            </div>
          )}

          <div className="space-y-4">
            {sortedEntries.map((entry, idx) => (
              <div key={entry.id} className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 relative">
                <div className="flex items-start gap-4">
                  <div className="relative shrink-0">
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold ${entryVisual(entry).circleClass}`}
                    >
                      {entryVisual(entry).icon}
                    </div>
                    {idx < sortedEntries.length - 1 && (
                      <div
                        className="absolute left-1/2 top-10 -translate-x-1/2 w-0.5 bg-slate-200"
                        style={{ height: 'calc(100% + 1rem)' }}
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <StatusBadge status={entryFormBadge(entry)} variant={entryVisual(entry).badgeVariant} />
                      <span className="text-xs text-slate-400">{entryDateTime(entry)}</span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mb-3">{entry.title}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {entryDisplaySections(entry).map(({ label, value }) => (
                        <div key={label} className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                          <p className="text-xs font-bold uppercase text-slate-400 mb-1">{label}</p>
                          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visitas */}
      {/* Internamientos: ingresos, altas y reingresos (MSP 001 seccion 2) */}
      {tab === 'internamientos' && (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase text-slate-400">
                  <th className="px-4 lg:px-6 py-3.5">N°</th>
                  <th className="px-4 lg:px-6 py-3.5">Ingreso</th>
                  <th className="px-4 lg:px-6 py-3.5">Tipo</th>
                  <th className="px-4 lg:px-6 py-3.5">Egreso</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden md:table-cell">Días</th>
                  <th className="px-4 lg:px-6 py-3.5">Epicrisis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {admissions.map((a, i) => {
                  const epi = epicrisisById(a.epicrisisEntryId)
                  return (
                    <tr key={a.id} className="table-row">
                      <td className="px-4 lg:px-6 py-3.5 text-slate-400">{i + 1}</td>
                      <td className="px-4 lg:px-6 py-3.5 whitespace-nowrap">{a.date}</td>
                      <td className="px-4 lg:px-6 py-3.5">
                        <span className={`status-badge ${a.kind === 'Primera' ? 'status-activo' : 'status-nuevo'}`}>
                          {a.kind === 'Primera' ? 'Primer ingreso' : 'Reingreso'}
                        </span>
                      </td>
                      <td className="px-4 lg:px-6 py-3.5">
                        {a.dischargeDate ? (
                          <span className="whitespace-nowrap">
                            {a.dischargeDate}
                            {a.dischargeType && <span className="block text-xs text-slate-400">{a.dischargeType}</span>}
                          </span>
                        ) : (
                          <span className="status-badge status-pendiente">Internado</span>
                        )}
                      </td>
                      <td className="px-4 lg:px-6 py-3.5 text-slate-600 hidden md:table-cell">
                        {daysBetween(a.date, a.dischargeDate ?? todayISO()) ?? '—'}
                      </td>
                      <td className="px-4 lg:px-6 py-3.5">
                        {record && epi ? (
                          <a
                            href={`#/print/msp/${record.id}/${epi.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            📄 Ver
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {admissions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-400">
                      Sin internamientos registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 lg:px-6 py-3 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>El alta la registra la epicrisis (MSP 006); un reingreso abre un internamiento nuevo sin borrar los anteriores.</span>
            <button onClick={() => navigate(`/patients/${patient.id}/admision`)} className="font-semibold text-emerald-700 hover:underline">
              Ver admisión (MSP 001) →
            </button>
          </div>
        </div>
      )}

      {tab === 'visitas' && (
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase text-slate-400">
                  <th className="px-4 lg:px-6 py-3.5">Fecha</th>
                  <th className="px-4 lg:px-6 py-3.5">Hora</th>
                  <th className="px-4 lg:px-6 py-3.5">Visitante</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden md:table-cell">Tipo</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden lg:table-cell">Médico</th>
                  <th className="px-4 lg:px-6 py-3.5">Estado</th>
                  <th className="px-4 lg:px-6 py-3.5 hidden xl:table-cell">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {patientVisits.map((v) => (
                  <VisitRow key={v.id} visit={v} />
                ))}
                {patientVisits.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-sm text-slate-400">
                      No hay visitas registradas para este paciente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: 'emerald' | 'blue' | 'amber' | 'slate' }) {
  const colorClass = {
    emerald: 'text-emerald-700',
    blue: 'text-blue-700',
    amber: 'text-amber-700',
    slate: 'text-slate-700',
  }[color]

  return (
    <div className="card-hover rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-2 text-2xl font-extrabold ${colorClass}`}>{value}</p>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-800 text-right">{value}</span>
    </div>
  )
}

function PaymentRow({ payment }: { payment: Payment }) {
  return (
    <tr className="table-row">
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500">{payment.date}</td>
      <td className="px-4 lg:px-6 py-3.5 text-slate-600">{payment.concept}</td>
      <td className="px-4 lg:px-6 py-3.5 font-bold text-slate-800">${(payment.amount ?? 0).toFixed(2)}</td>
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500 hidden md:table-cell">{payment.method}</td>
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500 hidden lg:table-cell">{payment.nextPaymentDate ?? '—'}</td>
      <td className="px-4 lg:px-6 py-3.5">
        <StatusBadge status={payment.status} />
      </td>
      <td className="px-4 lg:px-6 py-3.5">
        {payment.receiptUrl ? (
          <a
            href={payment.receiptUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-600 hover:bg-blue-100"
          >
            📎 Ver
          </a>
        ) : (
          <span className="text-xs text-slate-300">—</span>
        )}
      </td>
    </tr>
  )
}

function VisitRow({ visit }: { visit: Visit }) {
  return (
    <tr className="table-row">
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500">{visit.date}</td>
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500">{visit.time}</td>
      <td className="px-4 lg:px-6 py-3.5 font-semibold text-slate-800">{visit.visitor}</td>
      <td className="px-4 lg:px-6 py-3.5 hidden md:table-cell">
        <StatusBadge status={visit.type} variant="custom" />
      </td>
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500 hidden lg:table-cell">{visit.doctorName ?? '—'}</td>
      <td className="px-4 lg:px-6 py-3.5">
        <StatusBadge status={visit.status} />
      </td>
      <td className="px-4 lg:px-6 py-3.5 text-xs text-slate-500 hidden xl:table-cell max-w-xs truncate">{visit.notes ?? '—'}</td>
    </tr>
  )
}

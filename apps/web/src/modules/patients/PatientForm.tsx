import { useEffect, useState } from 'react'
import Modal from '../../components/ui/Modal'
import ImageUpload from '../../components/ui/ImageUpload'
import { useProfessionals } from '../../hooks/useProfessionals'
import { useAuthStore } from '../../stores/authStore'
import { CENTERS } from '../../config/centers'
import type { Patient, PatientInput, PatientSex, PatientStatus, PatientStage } from '../../types/patient'
import { validatePatientInput } from '../../schemas/patient'
import { ageFromBirthDate } from '../../utils/date'
import { composeName } from '../../utils/admission'

interface PatientFormProps {
  open: boolean
  editing: Patient | null
  onClose: () => void
  onSubmit: (input: PatientInput, id?: string) => Promise<void>
}

const STAGES: PatientStage[] = ['Fase 1', 'Fase 2', 'Fase 3', 'Fase 4']
const STATUSES: PatientStatus[] = ['Activo', 'Nuevo', 'Alta', 'Inactivo']

const EMPTY: PatientInput = {
  name: '',
  fatherSurname: '',
  motherSurname: '',
  firstName: '',
  middleName: '',
  age: 18,
  stage: 'Fase 1',
  status: 'Nuevo',
  admission: new Date().toISOString().slice(0, 10),
  phone: '',
  idCard: '',
  sex: '',
  birthDate: '',
  maritalStatus: '',
  religion: '',
  occupation: '',
  education: '',
  email: '',
  address: '',
  sponsor: '',
  representativeName: '',
  representativePhone: '',
  assignedDoctorId: null,
  monthlyFee: 150,
  nextPaymentDate: '',
  photoFileId: null,
  photoUrl: null,
}

/** En el orden en que se escribe el nombre: apellidos y luego nombres. */
const NAME_FIELDS = [
  { key: 'fatherSurname', label: 'Apellido paterno', required: true },
  { key: 'motherSurname', label: 'Apellido materno', required: false },
  { key: 'firstName', label: 'Primer nombre', required: true },
  { key: 'middleName', label: 'Segundo nombre', required: false },
] as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
        {title}
      </h4>
      {children}
    </div>
  )
}

export default function PatientForm({ open, editing, onClose, onSubmit }: PatientFormProps) {
  const { centerProfessionals } = useProfessionals()
  const doctors = centerProfessionals.filter((p) => p.role === 'medico' && p.active)
  const [form, setForm] = useState<PatientInput>(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (editing) {
      const {
        name,
        fatherSurname,
        motherSurname,
        firstName,
        middleName,
        age,
        stage,
        status,
        admission,
        phone,
        idCard,
        sex,
        birthDate,
        maritalStatus,
        religion,
        occupation,
        education,
        email,
        address,
        sponsor,
        representativeName,
        representativePhone,
        assignedDoctorId,
        monthlyFee,
        nextPaymentDate,
        photoFileId,
        photoUrl,
      } = editing
      setForm({
        name,
        fatherSurname: fatherSurname ?? '',
        motherSurname: motherSurname ?? '',
        firstName: firstName ?? '',
        middleName: middleName ?? '',
        age,
        stage,
        status,
        admission,
        phone: phone ?? '',
        idCard: idCard ?? '',
        sex: sex ?? '',
        birthDate: birthDate ?? '',
        maritalStatus: maritalStatus ?? '',
        religion: religion ?? '',
        occupation: occupation ?? '',
        education: education ?? '',
        email: email ?? '',
        address: address ?? '',
        sponsor: sponsor ?? '',
        representativeName: representativeName ?? '',
        representativePhone: representativePhone ?? '',
        assignedDoctorId: assignedDoctorId ?? null,
        monthlyFee: monthlyFee ?? 150,
        nextPaymentDate: nextPaymentDate ?? '',
        photoFileId: photoFileId ?? null,
        photoUrl: photoUrl ?? null,
      })
    } else {
      setForm({ ...EMPTY, sex: CENTERS[useAuthStore.getState().currentCenter].defaultSex })
    }
    setError(null)
  }, [editing, open])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const payload: PatientInput = {
        ...form,
        name: composeName(form) || form.name,
        age: form.birthDate ? ageFromBirthDate(form.birthDate) : Number(form.age) || 0,
      }
      const validationError = validatePatientInput(payload)
      if (validationError) {
        setError(validationError)
        setSubmitting(false)
        return
      }
      await onSubmit(payload, editing?.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setSubmitting(false)
    }
  }

  const inputCls = 'form-input min-h-[44px]'
  // Paciente registrado antes con el nombre en un solo campo: sigue siendo editable
  // y los apellidos y nombres separados son opcionales.
  const oldFullName = Boolean(editing && !editing.fatherSurname && !editing.firstName)
  const composed = composeName(form)
  const textareaCls = 'form-textarea'

  return (
    <Modal open={open} title={editing ? `Editar: ${editing.name}` : 'Nuevo Paciente'} onClose={onClose} size="xl">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-700">{error}</div>
        )}

        <Section title="Fotografía del paciente">
          <ImageUpload
            folderPath={editing ? `patients/${editing.id}` : 'patients/pending'}
            fileName={editing ? `patient-${editing.id}.jpg` : undefined}
            value={{ fileId: form.photoFileId ?? null, url: form.photoUrl ?? null }}
            onChange={({ fileId, url }) => setForm({ ...form, photoFileId: fileId, photoUrl: url })}
            label="Foto del paciente"
          />
        </Section>

        <Section title="Datos personales">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {NAME_FIELDS.map(({ key, label, required }) => (
              <div key={key}>
                <label className="form-label">
                  {label}
                  {required && !oldFullName && ' *'}
                </label>
                <input
                  required={required && !oldFullName}
                  value={form[key] ?? ''}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className={`${inputCls} uppercase`}
                />
              </div>
            ))}
            <div className="lg:col-span-2">
              <label className="form-label">Nombre completo (apellidos y nombres)</label>
              <input
                value={composed || form.name}
                readOnly={!oldFullName || Boolean(composed)}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={`${inputCls} uppercase read-only:bg-slate-50 read-only:text-slate-500`}
                placeholder="Se arma solo con los apellidos y nombres"
              />
            </div>
            <div>
              <label className="form-label">Cédula</label>
              <input
                value={form.idCard ?? ''}
                onChange={(e) => setForm({ ...form, idCard: e.target.value })}
                className={inputCls}
                placeholder="Número de cédula"
              />
            </div>
            <div>
              <label className="form-label">Fecha de nacimiento</label>
              <input
                type="date"
                value={form.birthDate ?? ''}
                onChange={(e) => {
                  const birthDate = e.target.value
                  const age = birthDate ? ageFromBirthDate(birthDate) : form.age
                  setForm({ ...form, birthDate, age })
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className="form-label">Edad</label>
              <input
                type="number"
                min={0}
                max={120}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="form-label">Sexo</label>
              <select
                value={form.sex ?? ''}
                onChange={(e) => setForm({ ...form, sex: e.target.value as PatientSex })}
                className={inputCls}
              >
                <option value="">Sin registrar</option>
                <option value="M">Masculino</option>
                <option value="F">Femenino</option>
              </select>
            </div>
            <div>
              <label className="form-label">Estado civil</label>
              <input
                value={form.maritalStatus ?? ''}
                onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}
                className={inputCls}
                placeholder="Soltero/a, Casado/a, etc."
              />
            </div>
            <div>
              <label className="form-label">Religión</label>
              <input
                value={form.religion ?? ''}
                onChange={(e) => setForm({ ...form, religion: e.target.value })}
                className={inputCls}
                placeholder="Ej. Católica"
              />
            </div>
          </div>
        </Section>

        <Section title="Contacto y ubicación">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Teléfono</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
                placeholder="0991234567"
              />
            </div>
            <div>
              <label className="form-label">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
                placeholder="correo@ejemplo.com"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="form-label">Dirección</label>
              <textarea
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={textareaCls}
                placeholder="Dirección completa"
                rows={2}
              />
            </div>
          </div>
        </Section>

        <Section title="Información adicional">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Ocupación</label>
              <input
                value={form.occupation ?? ''}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                className={inputCls}
                placeholder="Ej. Comerciante"
              />
            </div>
            <div>
              <label className="form-label">Instrucción</label>
              <input
                value={form.education ?? ''}
                onChange={(e) => setForm({ ...form, education: e.target.value })}
                className={inputCls}
                placeholder="Ej. Secundaria"
              />
            </div>
            <div>
              <label className="form-label">Padrino</label>
              <input
                value={form.sponsor}
                onChange={(e) => setForm({ ...form, sponsor: e.target.value })}
                className={inputCls}
                placeholder="Nombre del padrino"
              />
            </div>
            <div>
              <label className="form-label">Representante</label>
              <input
                value={form.representativeName ?? ''}
                onChange={(e) => setForm({ ...form, representativeName: e.target.value })}
                className={inputCls}
                placeholder="Nombre del representante"
              />
            </div>
            <div>
              <label className="form-label">Teléfono del representante</label>
              <input
                type="tel"
                value={form.representativePhone ?? ''}
                onChange={(e) => setForm({ ...form, representativePhone: e.target.value })}
                className={inputCls}
                placeholder="0991234567"
              />
            </div>
          </div>
        </Section>

        <Section title="Gestión del centro">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Fecha de ingreso</label>
              <input
                type="date"
                value={form.admission}
                onChange={(e) => setForm({ ...form, admission: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="form-label">Fase *</label>
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value as PatientStage })}
                className={inputCls}
              >
                {STAGES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Estado</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PatientStatus })}
                className={inputCls}
              >
                {/* "Alta" no se elige a mano: la registra la epicrisis (MSP 006) con
                    fecha y tipo de egreso. Solo se muestra si ya está de alta. */}
                {STATUSES.map((s) => (
                  <option key={s} disabled={s === 'Alta' && editing?.status !== 'Alta'}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-400">El alta se registra con la epicrisis (MSP 006) desde la ficha del paciente.</p>
            </div>
            <div>
              <label className="form-label">Doctor asignado</label>
              <select
                value={form.assignedDoctorId ?? ''}
                onChange={(e) => setForm({ ...form, assignedDoctorId: e.target.value || null })}
                className={inputCls}
              >
                <option value="">Sin asignar</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Cuota mensual ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.monthlyFee ?? ''}
                onChange={(e) => setForm({ ...form, monthlyFee: e.target.value === '' ? null : Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="form-label">Próximo pago</label>
              <input
                type="date"
                value={form.nextPaymentDate ?? ''}
                onChange={(e) => setForm({ ...form, nextPaymentDate: e.target.value || null })}
                className={inputCls}
              />
            </div>
          </div>
        </Section>

        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary w-full sm:w-auto">
            Cancelar
          </button>
          <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto">
            {submitting ? 'Guardando…' : editing ? 'Guardar Cambios' : 'Crear Paciente'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

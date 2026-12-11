import { useState } from 'react'
import { useRecords } from '../../hooks/useRecords'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/ui/ToastProvider'
import { useConfirm } from '../../components/ui/ConfirmProvider'
import { prescripcionText } from '../../utils/mspEntry'
import DeliverModal from '../pharmacy/DeliverModal'
import type { NotaEnfermeria, RecordEntry } from '../../types/medicalRecord'

/**
 * Debajo de cada evolución 005: administración de lo prescrito y las notas de
 * enfermería, en orden de llegada. Una nota guardada no se edita; solo quien
 * puede eliminar registros (admin) la puede quitar.
 */
export default function NursingNotes({ entry }: { entry: RecordEntry }) {
  const { records, addNursingNote, removeNursingNote, setAdministrado } = useRecords()
  const { can } = usePermissions()
  const toast = useToast()
  const confirm = useConfirm()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [delivering, setDelivering] = useState<number | null>(null)

  const canAnnotate = can('records', 'annotate')
  const canDeliver = canAnnotate && can('pharmacy', 'edit')
  const patientId = records.find((r) => r.id === entry.recordId)?.patientId
  const notes = entry.notasEnfermeria ?? []
  const prescripciones = (entry.prescripciones ?? []).map((p, i) => ({ p, i })).filter(({ p }) => p.medicamento?.trim())

  async function handleAdd() {
    if (!text.trim()) return
    setSaving(true)
    try {
      await addNursingNote(entry, text.trim())
      setText('')
      toast.success('Nota de enfermería agregada.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la nota.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove(note: NotaEnfermeria) {
    const ok = await confirm({ title: 'Eliminar nota', message: `¿Eliminar la nota de ${note.autorNombre ?? 'enfermería'} del ${note.fecha} ${note.hora}?` })
    if (!ok) return
    try {
      await removeNursingNote(entry, note)
      toast.success('Nota eliminada.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar la nota.')
    }
  }

  async function handleAdministrado(index: number, value: boolean) {
    try {
      await setAdministrado(entry, index, value)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar la administración.')
    }
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-4">
      {prescripciones.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase text-slate-500">Administración de lo prescrito</p>
          {prescripciones.map(({ p, i }) => (
            <div key={i} className="flex flex-wrap items-start justify-between gap-2">
              <label className="flex flex-1 items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={p.administrado ?? false}
                  disabled={!canAnnotate}
                  onChange={(e) => handleAdministrado(i, e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded text-red-600 focus:ring-red-500"
                />
                <span className={p.administrado ? 'font-semibold text-red-700' : ''}>{prescripcionText(p)}</span>
              </label>
              {canDeliver && patientId && (
                <button type="button" onClick={() => setDelivering(i)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                  💊 Entregar
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase text-slate-500">Notas de enfermería</p>
        {notes.length === 0 && <p className="text-sm text-slate-400">Sin notas de enfermería.</p>}
        {notes.map((n, i) => (
          <div key={n.id ?? `${n.fecha}-${n.hora}-${i}`} className="rounded-lg border border-slate-100 bg-white px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                <span className="font-semibold text-slate-700">{n.fecha} · {n.hora}</span> — {n.autorNombre ?? 'Sin nombre'}
              </p>
              {can('records', 'delete') && (
                <button
                  type="button"
                  onClick={() => handleRemove(n)}
                  className="rounded p-1 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="Eliminar nota"
                >
                  🗑️
                </button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{n.texto}</p>
          </div>
        ))}
      </div>

      {canAnnotate && (
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Escriba la nota de enfermería (control, administración, novedades del paciente)…"
            className="form-textarea"
          />
          <button type="button" onClick={handleAdd} disabled={saving || !text.trim()} className="btn-primary text-sm">
            {saving ? 'Guardando…' : '+ Agregar nota'}
          </button>
        </div>
      )}
      {delivering !== null && patientId && (
        <DeliverModal patientId={patientId} prescription={{ entry, index: delivering }} onClose={() => setDelivering(null)} />
      )}
    </div>
  )
}

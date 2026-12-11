import { useState } from 'react'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../components/ui/ToastProvider'
import { useMedications } from '../../hooks/useMedications'
import { quantityText, unitsPerBoxFromName } from '../../utils/stock'
import type { Medication, MedicationCategory } from '../../types/medication'

export type StockAction = 'receive' | 'open' | 'adjust'

const TITLES: Record<StockAction, string> = { receive: 'Ingreso (compra)', open: 'Abrir caja', adjust: 'Ajuste de inventario' }

const whole = (s: string) => Math.max(0, Math.round(Number(s) || 0))

function useSave(onClose: () => void) {
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  async function save(task: () => Promise<void>, ok: string) {
    setSaving(true)
    try {
      await task()
      toast.success(ok)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar.')
      setSaving(false)
    }
  }
  return { saving, save }
}

function Buttons({ saving, onClose }: { saving: boolean; onClose: () => void }) {
  return (
    <div className="flex gap-3 pt-2">
      <button type="button" onClick={onClose} className="btn-secondary">
        Cancelar
      </button>
      <button type="submit" disabled={saving} className="btn-primary">
        {saving ? 'Guardando…' : 'Guardar'}
      </button>
    </div>
  )
}

export function StockActionModal({ action, med, onClose }: { action: StockAction; med: Medication; onClose: () => void }) {
  const { receive, openBox, adjust } = useMedications()
  const { saving, save } = useSave(onClose)
  const [boxes, setBoxes] = useState(action === 'adjust' ? String(med.boxes) : '')
  const [units, setUnits] = useState(action === 'adjust' ? String(med.units) : '')
  const [perBox, setPerBox] = useState(String(med.unitsPerBox ?? unitsPerBoxFromName(med.name) ?? ''))
  const [note, setNote] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = { boxes: whole(boxes), units: whole(units) }
    if (action === 'open') {
      if (whole(perBox) > 0) void save(() => openBox(med, whole(perBox)), 'Caja abierta.')
    } else if (action === 'receive') {
      if (q.boxes + q.units > 0) void save(() => receive(med, q, note.trim()), 'Ingreso registrado.')
    } else if (note.trim()) {
      void save(() => adjust(med, q, note.trim()), 'Inventario ajustado.')
    }
  }

  return (
    <Modal open title={TITLES[action]} onClose={onClose} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          <strong>{med.name}</strong> — hay {quantityText(med.boxes, med.units)}
        </p>
        {action === 'open' ? (
          <div>
            <label className="form-label">Unidades que trae la caja *</label>
            <input type="number" min="1" step="1" value={perBox} onChange={(e) => setPerBox(e.target.value)} className="form-input" required />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">{action === 'adjust' ? 'Cajas que hay' : 'Cajas que entran'}</label>
                <input type="number" min="0" step="1" value={boxes} onChange={(e) => setBoxes(e.target.value)} className="form-input" />
              </div>
              <div>
                <label className="form-label">{action === 'adjust' ? 'Unidades que hay' : 'Unidades que entran'}</label>
                <input type="number" min="0" step="1" value={units} onChange={(e) => setUnits(e.target.value)} className="form-input" />
              </div>
            </div>
            <div>
              <label className="form-label">{action === 'adjust' ? 'Motivo *' : 'Observación'}</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="form-input" required={action === 'adjust'} />
            </div>
          </>
        )}
        <Buttons saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Alta de un producto nuevo, o edición de sus datos (las cantidades solo cambian con movimientos). */
export function ProductModal({ med, onClose }: { med: Medication | null; onClose: () => void }) {
  const { create, updateInfo } = useMedications()
  const { saving, save } = useSave(onClose)
  const [form, setForm] = useState({
    name: med?.name ?? '',
    category: (med?.category ?? 'Medicamento') as MedicationCategory,
    code: med?.code ?? '',
    laboratory: med?.laboratory ?? '',
    compound: med?.compound ?? '',
    manufactureDate: med?.manufactureDate ?? '',
    expiryDate: med?.expiryDate ?? '',
    boxes: '',
    units: '',
  })
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value })

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const { boxes, units, ...info } = form
    const data = { ...info, name: info.name.trim(), unitsPerBox: med?.unitsPerBox ?? unitsPerBoxFromName(info.name) }
    if (!data.name) return
    void save(
      () => (med ? updateInfo(med.id, data) : create({ ...data, boxes: whole(boxes), units: whole(units) })),
      med ? 'Producto actualizado.' : 'Producto agregado.',
    )
  }

  const fields: [keyof typeof form, string, string][] = [
    ['code', 'Código', 'text'],
    ['laboratory', 'Laboratorio', 'text'],
    ['compound', 'Compuesto', 'text'],
    ['manufactureDate', 'Fecha de elaboración', 'date'],
    ['expiryDate', 'Fecha de vencimiento', 'date'],
  ]
  if (!med) fields.push(['boxes', 'Cajas', 'number'], ['units', 'Unidades sueltas', 'number'])

  return (
    <Modal open title={med ? 'Editar producto' : 'Agregar producto'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="form-label">Nombre *</label>
            <input value={form.name} onChange={set('name')} className="form-input" required />
          </div>
          <div>
            <label className="form-label">Tipo</label>
            <select value={form.category} onChange={set('category')} className="form-input">
              <option>Medicamento</option>
              <option>Insumo</option>
            </select>
          </div>
          {fields.map(([key, label, type]) => (
            <div key={key}>
              <label className="form-label">{label}</label>
              <input type={type} min={type === 'number' ? 0 : undefined} value={form[key]} onChange={set(key)} className="form-input" />
            </div>
          ))}
        </div>
        <Buttons saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

import { useState } from 'react'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../components/ui/ToastProvider'
import { logActivity, saveDocsBatch } from '../../firebase/firestore'
import { normalizeName, parseMedicationExcel } from '../../utils/medicationImport'
import { quantityText } from '../../utils/stock'
import type { Medication, MedicationInput } from '../../types/medication'

/** Carga inicial desde el Excel del centro. Los productos que ya existen no se tocan. */
export default function ImportModal({ existing, onClose }: { existing: Medication[]; onClose: () => void }) {
  const toast = useToast()
  const [items, setItems] = useState<MedicationInput[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const known = new Set(existing.map((m) => normalizeName(m.name)))
  const fresh = items.filter((m) => !known.has(normalizeName(m.name)))

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    try {
      const parsed = parseMedicationExcel(await file.arrayBuffer())
      if (parsed.length === 0) setError('No se encontraron productos en las hojas MEDICAMENTOS o INSUMOS.')
      setItems(parsed)
    } catch {
      setError('No se pudo leer el archivo.')
    }
  }

  async function handleImport() {
    setSaving(true)
    try {
      await saveDocsBatch('medications', fresh)
      await logActivity({
        type: 'inventory',
        message: 'Inventario importado desde Excel',
        submessage: `${fresh.length} productos`,
        refId: '',
        color: 'bg-teal-500',
        icon: '💊',
      })
      toast.success(`${fresh.length} productos importados.`)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo importar.')
      setSaving(false)
    }
  }

  return (
    <Modal open title="Importar inventario desde Excel" onClose={onClose} size="lg">
      <div className="space-y-4">
        <input type="file" accept=".xlsx,.xls" onChange={handleFile} className="form-input" />
        {error && <p className="text-sm text-red-700">{error}</p>}
        {items.length > 0 && (
          <>
            <p className="text-sm text-slate-600">
              {items.length} productos en el archivo; <strong>{fresh.length} nuevos</strong>
              {items.length > fresh.length && `, ${items.length - fresh.length} ya existen y se omiten`}.
            </p>
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-100">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-50">
                  {fresh.map((m) => (
                    <tr key={m.name}>
                      <td className="px-3 py-1.5">{m.name}</td>
                      <td className="px-3 py-1.5 text-slate-500">{m.category}</td>
                      <td className="px-3 py-1.5">{quantityText(m.boxes, m.units)}</td>
                      <td className="px-3 py-1.5 text-slate-500">{m.expiryDate || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button type="button" onClick={handleImport} disabled={saving || fresh.length === 0} className="btn-primary">
            {saving ? 'Importando…' : `Importar ${fresh.length}`}
          </button>
        </div>
      </div>
    </Modal>
  )
}

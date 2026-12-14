import { useState } from 'react'
import type { Signer } from '../../hooks/useSigner'
import type { Professional } from '../../types/professional'

const details = (p: Professional): string =>
  [p.idCard ? `C.I. ${p.idCard}` : 'sin cédula', p.registro ? `Reg. ${p.registro}` : 'sin registro'].join(' · ')

interface Props {
  signer: Signer
  professionals: Professional[]
}

/** Barra y ventana para elegir al profesional responsable. Nada de esto se imprime. */
export default function SignerPicker({ signer, professionals }: Props) {
  const { professional, asking } = signer
  const missing = professional && (!professional.idCard || !professional.registro)

  return (
    <div className="screen-only">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span>Profesional responsable: <strong>{professional?.name ?? 'en blanco'}</strong></span>
        <button onClick={signer.change} className="font-semibold text-emerald-700 hover:underline">
          Cambiar profesional
        </button>
      </div>
      {missing && (
        <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          A {professional.name} le faltan datos ({details(professional)}). Complétalos en Profesionales.
        </p>
      )}
      {asking && <PickerDialog signer={signer} professionals={professionals} />}
    </div>
  )
}

function PickerDialog({ signer, professionals }: Props) {
  const options = professionals.filter((p) => p.active)
  // El sugerido puede ser de otro centro o estar inactivo: igual se ofrece.
  if (signer.suggested && !options.some((p) => p.id === signer.suggested?.id)) options.unshift(signer.suggested)
  const [selected, setSelected] = useState(signer.suggested?.id ?? '')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div role="dialog" aria-modal="true" aria-label="Elegir profesional responsable" className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-lg font-bold text-slate-800">¿Qué profesional firma?</h2>
        <p className="mb-3 text-xs text-slate-500">Sus datos se imprimen en «profesional responsable».</p>
        <div className="space-y-1 overflow-y-auto">
          {[...options, null].map((p) => (
            <label key={p?.id ?? 'ninguno'} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 ${selected === (p?.id ?? '') ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}>
              <input type="radio" name="firma" className="mt-1" checked={selected === (p?.id ?? '')} onChange={() => setSelected(p?.id ?? '')} />
              <span>
                <span className="block text-sm font-semibold text-slate-700">{p?.name ?? 'Dejar en blanco'}</span>
                <span className="block text-xs text-slate-400">{p ? details(p) : 'Se llena a mano'}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={signer.cancel} className="btn-secondary">Cancelar</button>
          <button onClick={() => signer.choose(options.find((p) => p.id === selected) ?? null)} className="btn-primary">
            Usar en la hoja
          </button>
        </div>
      </div>
    </div>
  )
}

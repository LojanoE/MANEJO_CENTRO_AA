import type { MouseEvent } from 'react'
import { VISTAS_CORPORALES, type MarcaCorporal, type VistaCorporal } from '../../types/medicalRecord'
import frente from '../../assets/body/frente.png'
import espalda from '../../assets/body/espalda.png'
import lateralDerecho from '../../assets/body/lateral-derecho.png'
import lateralIzquierdo from '../../assets/body/lateral-izquierdo.png'

/** Dibujos del formulario MSP 003 (sección H), tomados del Excel oficial. */
const IMAGES: Record<VistaCorporal, string> = {
  frente,
  espalda,
  lateralDerecho,
  lateralIzquierdo,
}

interface Props {
  marcas: MarcaCorporal[]
  /** Sin `onChange` el mapa es de solo lectura (impresión). */
  onChange?: (next: MarcaCorporal[]) => void
  /** Tamaño compacto para la hoja impresa. */
  compact?: boolean
}

/** Ancho/alto real de cada PNG: el dibujo no se deforma y llena su caja. */
const RATIOS: Record<VistaCorporal, number> = {
  frente: 127 / 208,
  espalda: 121 / 208,
  lateralDerecho: 71 / 205,
  lateralIzquierdo: 72 / 208,
}

const round = (n: number) => Math.round(n * 10) / 10

/**
 * Las cuatro vistas del cuerpo con las marcas numeradas. Las coordenadas se
 * guardan en porcentaje del dibujo, así el punto cae en el mismo lugar en
 * pantalla y en papel.
 */
export default function BodyMap({ marcas, onChange, compact = false }: Props) {
  function add(vista: VistaCorporal, e: MouseEvent<HTMLDivElement>) {
    if (!onChange) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = round(((e.clientX - box.left) / box.width) * 100)
    const y = round(((e.clientY - box.top) / box.height) * 100)
    onChange([...marcas, { vista, x, y, nota: '' }])
  }

  return (
    <div className={compact ? 'grid grid-cols-4 gap-1' : 'grid grid-cols-2 gap-3 sm:grid-cols-4'}>
      {VISTAS_CORPORALES.map(({ key, label }) => (
        <figure key={key} className="text-center">
          <div
            onClick={(e) => add(key, e)}
            className={`relative mx-auto ${compact ? 'h-[34mm]' : 'w-full'} ${onChange ? 'cursor-crosshair' : ''}`}
            // En pantalla manda el ancho (hasta 16rem de alto) para no invadir la columna vecina.
            style={{ aspectRatio: RATIOS[key], maxWidth: compact ? undefined : `${16 * RATIOS[key]}rem` }}
            title={onChange ? 'Toque el dibujo para agregar una marca' : undefined}
          >
            <img src={IMAGES[key]} alt={label} className="pointer-events-none h-full w-full select-none object-fill" draggable={false} />
            {marcas.map((m, i) =>
              m.vista === key ? (
                <span
                  key={i}
                  // El toque sobre un punto no debe llegar al dibujo y crear otra marca.
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 font-bold leading-none text-white ${
                    compact ? 'px-[3px] py-[1px] text-[7px]' : 'px-1.5 py-0.5 text-[10px]'
                  }`}
                  style={{ left: `${m.x}%`, top: `${m.y}%` }}
                >
                  {i + 1}
                </span>
              ) : null,
            )}
          </div>
          <figcaption className={`${compact ? 'text-[7px]' : 'text-xs'} font-semibold uppercase text-slate-500`}>{label}</figcaption>
        </figure>
      ))}
    </div>
  )
}

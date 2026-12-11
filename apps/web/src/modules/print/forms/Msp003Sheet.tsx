import {
  ANTECEDENTES_PERSONALES_003,
  ANTECEDENTES_CATEGORIAS,
  EXAMEN_FISICO_REGIONAL,
  EXAMEN_FISICO_SISTEMICO,
  GINECO_OBSTETRICOS_LABELS,
  REVISION_SISTEMAS_LABELS,
  SIGNOS_VITALES_LABELS,
  type MedicalRecord,
  type RecordEntry,
  type SignosVitales,
} from '../../../types/medicalRecord'
import type { Patient } from '../../../types/patient'
import type { Professional } from '../../../types/professional'
import { MSP_SHEET_CODES } from '../../../config/printableForms'
import { clean, hcNumber, sexLabel } from '../../../utils/clinicalPrint'
import { antecedentesPersonalesText, isMarked, marcasCorporalesText } from '../../../utils/mspEntry'
import BodyMap from '../../../components/ui/BodyMap'
import { surnamesFirst } from '../../../utils/admission'
import { CellGrid, CheckLabel, Mark, Section, SheetTitle, TextBody } from './primitives'

interface Props {
  /** Sin entrada = hoja en blanco (con los datos del paciente si se pasan). */
  entry?: RecordEntry | null
  patient?: Patient | null
  record?: MedicalRecord | null
  professional?: Professional | null
  centerName: string
  establishmentCode?: string
}

type CodedItem = { key: string; code: string; label: string }

function CodedGrid({ items, cols, map }: { items: CodedItem[]; cols: number; map?: Partial<Record<string, string>> }) {
  return (
    <div className="grid gap-px bg-slate-300" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map((it) => (
        <div key={it.key} className="flex items-center gap-1 bg-white px-1 py-0.5 text-[8.5px]">
          <span className="w-6 shrink-0 font-bold text-slate-500">{it.code}</span>
          <span className="flex-1 uppercase leading-tight text-slate-800">{it.label}</span>
          <Mark checked={isMarked(map, it.key)} />
        </div>
      ))}
    </div>
  )
}

/** Descripción de lo marcado en G o H: "3R Ojos: hallazgo". */
function markedDescriptions(items: CodedItem[], map?: Partial<Record<string, string>>): string {
  const lines = items
    .filter((it) => isMarked(map, it.key))
    .map((it) => `${it.code} ${it.label}: ${clean(map?.[it.key]) || 'con patología'}`)
  return lines.length > 0 ? lines.join('\n') : ''
}

/** Columnas de la tabla G del papel; las demás constantes van en "Otros". */
const VITAL_COLUMNS: (keyof SignosVitales)[] = [
  'temperatura',
  'presionArterial',
  'frecuenciaCardiaca',
  'frecuenciaRespiratoria',
  'peso',
  'talla',
  'imc',
  'perimetroCefalico',
  'saturacionO2',
]
const OTHER_VITALS: (keyof SignosVitales)[] = ['perimetroAbdominal', 'hemoglobinaCapilar', 'glucosaCapilar']

const vitalLabel = (key: keyof SignosVitales) => {
  const s = SIGNOS_VITALES_LABELS.find((v) => v.key === key)!
  return s.hint ? `${s.label} (${s.hint})` : s.label
}

function PageFooter({ part }: { part: string }) {
  return (
    <div className="flex justify-between text-[8px] font-bold uppercase text-slate-600">
      <span>{MSP_SHEET_CODES['002']}</span>
      <span>Hospitalización - {part}</span>
    </div>
  )
}

/**
 * Formulario MSP 003 (Hospitalización) en dos hojas, como el papel: anamnesis
 * (A–F) y examen físico y prescripciones (G–L). Las entradas se guardan con la
 * clave `'002'`; las registradas antes como consulta externa se imprimen aquí
 * sin perder datos. Sin entrada sirve como hoja en blanco.
 */
export default function Msp003Sheet({ entry, patient, record, professional, centerName, establishmentCode }: Props) {
  const blank = !entry
  const sv = entry?.signosVitales
  const familiares = new Set<string>(entry?.antecedentesFamiliaresMarcados ?? [])
  const examen = entry?.examenFisico as Partial<Record<string, string>> | undefined
  const revision = entry?.revisionSistemas as Partial<Record<string, string>> | undefined

  const gineco = entry?.ginecoObstetricos
  const hasGineco = GINECO_OBSTETRICOS_LABELS.some(({ key }) => clean(gineco?.[key]))
  const personales: Partial<Record<string, string>> = {
    ...entry?.antecedentesPersonalesMap,
    ...(hasGineco ? { ginecoAndrologicos: entry?.antecedentesPersonalesMap?.ginecoAndrologicos ?? '' } : {}),
  }

  const motivos = clean(entry?.motivoConsulta).split('\n').map((l) => l.trim()).filter(Boolean)
  const motivoRows = Math.max(3, Math.ceil(motivos.length / 2))

  const diagnosticos = (entry?.diagnosticos ?? []).filter((d) => clean(d.descripcion) || clean(d.codigo))
  const dxRows = Math.max(3, Math.ceil(diagnosticos.length / 2))

  const examenDescripcion = [
    clean(examen?.general) && `Examen general / estado mental: ${clean(examen?.general)}`,
    markedDescriptions([...EXAMEN_FISICO_REGIONAL, ...EXAMEN_FISICO_SISTEMICO], examen),
    clean(examen?.extremidades) && `Extremidades (registro anterior): ${clean(examen?.extremidades)}`,
  ]
    .filter(Boolean)
    .join('\n')

  const planTexto = [
    clean(entry?.planTratamiento),
    clean(entry?.evolucion) && `Evolución y pronóstico: ${clean(entry?.evolucion)}`,
    clean(entry?.observaciones) && `Observaciones: ${clean(entry?.observaciones)}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const otros = [
    ...OTHER_VITALS.map((key) => clean(sv?.[key]) && `${vitalLabel(key)}: ${clean(sv?.[key])}`),
    clean(sv?.otros),
  ]
    .filter(Boolean)
    .join(' · ')

  const professionalName = blank ? '' : professional?.name ?? entry?.authorName ?? record?.doctorName ?? ''

  // Con apellidos y nombres separados en la ficha se llenan las casillas del papel.
  const split = Boolean(patient?.firstName?.trim() && patient?.fatherSurname?.trim())
  const fullName = patient ? surnamesFirst(patient) : record?.patientName ?? ''
  const age = patient?.age ? String(patient.age) : ''
  const hc = hcNumber(patient, record)
  const nameCells = split
    ? [
        { label: 'Primer apellido', value: patient?.fatherSurname, span: 2 },
        { label: 'Segundo apellido', value: patient?.motherSurname, span: 2 },
        { label: 'Primer nombre', value: patient?.firstName, span: 2 },
        { label: 'Segundo nombre', value: patient?.middleName, span: 2 },
      ]
    : [{ label: 'Apellidos y nombres', value: fullName, span: 8 }]

  return (
    <div className="text-slate-900">
      <div className="space-y-1.5">
        <SheetTitle title="Hospitalización — anamnesis (1)" code={MSP_SHEET_CODES['002']} hc={hc} />

        <Section letter="A" title="Datos del establecimiento y usuario / paciente">
          <CellGrid
            cols={12}
            items={[
              { label: 'Institución del sistema', span: 2 },
              { label: 'Unicódigo', value: establishmentCode, span: 2 },
              { label: 'Establecimiento de salud', value: centerName, span: 4 },
              { label: 'Número de historia clínica única', value: hc, span: 2 },
              { label: 'Número de archivo', span: 2 },
            ]}
          />
          <div className="border-t border-slate-400">
            <CellGrid
              cols={12}
              items={[
                ...nameCells,
                { label: 'Sexo', value: sexLabel(patient?.sex), span: 2 },
                { label: 'Edad', value: age },
                { label: 'Condición edad (H / D / M / A)', value: age ? 'A (años)' : '' },
              ]}
            />
          </div>
        </Section>

        <Section
          letter="B"
          title="Motivo de consulta"
          hint="Anotar la causa del problema en la versión del informante"
          right={
            <>
              <CheckLabel label="Primera" checked={entry?.tipoConsulta === 'Primera'} />
              <CheckLabel label="Subsecuente" checked={entry?.tipoConsulta === 'Subsecuente'} />
            </>
          }
        >
          <div className="grid grid-flow-col grid-cols-2 gap-x-3 px-2 py-1 text-[10px]" style={{ gridTemplateRows: `repeat(${motivoRows}, auto)` }}>
            {Array.from({ length: motivoRows * 2 }, (_, i) => (
              <p key={i} className="min-h-5 border-b border-dotted border-slate-400">
                <span className="font-bold text-slate-500">{i + 1}.</span> {motivos[i] ?? ''}
              </p>
            ))}
          </div>
        </Section>

        <Section letter="C" title="Antecedentes patológicos personales" hint='Marcar con "X" y describir anotando el número respectivo'>
          <CodedGrid cols={4} items={ANTECEDENTES_PERSONALES_003} map={personales} />
          <TextBody blank={blank} value={entry ? antecedentesPersonalesText(entry) : ''} lines={3} />
          <div className="border-t border-slate-400">
            <CellGrid
              cols={6}
              items={GINECO_OBSTETRICOS_LABELS.map(({ key, label }) => ({ label, value: clean(gineco?.[key]) }))}
            />
          </div>
        </Section>

        <Section letter="D" title="Antecedentes patológicos familiares">
          <CodedGrid
            cols={5}
            items={ANTECEDENTES_CATEGORIAS.map((c, i) => ({ key: c, code: `${i + 1}.`, label: c }))}
            map={Object.fromEntries([...familiares].map((m) => [m, '']))}
          />
          <TextBody blank={blank} value={clean(entry?.antecedentesFamiliares)} lines={2} />
        </Section>

        <Section letter="E" title="Enfermedad o problema actual">
          <TextBody blank={blank} value={clean(entry?.enfermedadActual)} lines={5} />
        </Section>

        <Section letter="F" title="Revisión actual de órganos y sistemas" hint='Marcar "X" cuando presente patología y describa'>
          <CodedGrid cols={5} items={REVISION_SISTEMAS_LABELS} map={revision} />
          <TextBody blank={blank} value={markedDescriptions(REVISION_SISTEMAS_LABELS, revision)} lines={3} />
        </Section>

        <PageFooter part="Anamnesis (1)" />
      </div>

      <div className="mt-6 break-before-page space-y-1.5 print:mt-0">
        <SheetTitle title="Hospitalización — examen físico y prescripciones (2)" code={MSP_SHEET_CODES['002']} hc={hc} />

        <Section title="Datos del usuario / paciente">
          <CellGrid
            cols={8}
            items={[
              { label: 'Apellidos y nombres', value: fullName, span: 4 },
              { label: 'Edad', value: age },
              { label: 'Número de historia clínica única', value: hc, span: 2 },
              { label: 'Número de archivo' },
            ]}
          />
        </Section>

        <Section letter="G" title="Constantes vitales y antropometría">
          <table className="w-full table-fixed border-collapse border-hidden text-center">
            <thead>
              <tr>
                {VITAL_COLUMNS.map((key) => (
                  <th key={key} className="border border-slate-400 bg-slate-50 px-0.5 py-0.5 text-[6.5px] font-bold uppercase leading-tight text-slate-600">
                    {vitalLabel(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="h-6 text-[9.5px]">
                {VITAL_COLUMNS.map((key) => (
                  <td key={key} className="border border-slate-400 px-0.5">
                    {clean(sv?.[key])}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="border-t border-slate-400">
            <CellGrid
              cols={6}
              items={[
                { label: 'Score mamá', value: clean(sv?.scoreMama) },
                { label: 'Otros', value: otros, span: 5 },
              ]}
            />
          </div>
        </Section>

        <Section letter="H" title="Examen físico" hint='Marcar "X" cuando presente patología y describa'>
          <div className="grid grid-cols-[3fr_2fr] gap-px bg-slate-400">
            <div className="bg-white">
              <p className="bg-slate-50 px-1 text-[8px] font-bold uppercase text-slate-600">Regional</p>
              <CodedGrid cols={3} items={EXAMEN_FISICO_REGIONAL} map={examen} />
            </div>
            <div className="bg-white">
              <p className="bg-slate-50 px-1 text-[8px] font-bold uppercase text-slate-600">Sistémico</p>
              <CodedGrid cols={2} items={EXAMEN_FISICO_SISTEMICO} map={examen} />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_auto] border-t border-slate-400">
            <TextBody
              blank={blank}
              value={[examenDescripcion, entry ? marcasCorporalesText(entry) : ''].filter(Boolean).join('\n')}
              lines={7}
            />
            <div className="border-l border-slate-400 px-1 py-1">
              <BodyMap marcas={entry?.marcasCorporales ?? []} compact />
            </div>
          </div>
        </Section>

        <Section letter="I" title="Análisis">
          <TextBody blank={blank} value={clean(entry?.analisis)} lines={4} />
        </Section>

        <Section letter="J" title="Diagnóstico" hint="PRE = presuntivo · DEF = definitivo">
        <table className="w-full table-fixed border-collapse border-hidden text-[9.5px]">
          <colgroup>
            {[0, 1].map((half) => (
              <FragmentCols key={half} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {[0, 1].flatMap((half) =>
                ['N°', 'Descripción', 'CIE', 'PRE', 'DEF'].map((h) => (
                  <th key={`${half}-${h}`} className="border border-slate-400 bg-slate-50 px-1 py-0.5 text-left text-[7.5px] font-bold uppercase text-slate-600">
                    {h}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: dxRows }, (_, row) => (
              <tr key={row} className="h-5">
                {[0, 1].flatMap((half) => {
                  const idx = row + half * dxRows
                  const d = diagnosticos[idx]
                  return [
                    <td key={`${half}-n`} className="border border-slate-400 px-1 text-slate-500">{idx + 1}.</td>,
                    <td key={`${half}-d`} className="border border-slate-400 px-1">{d?.descripcion ?? ''}</td>,
                    <td key={`${half}-c`} className="border border-slate-400 px-1 font-mono">{d?.codigo ?? ''}</td>,
                    <td key={`${half}-p`} className="border border-slate-400 px-1 text-center font-bold">{d?.tipo === 'Presuntivo' ? 'X' : ''}</td>,
                    <td key={`${half}-f`} className="border border-slate-400 px-1 text-center font-bold">{d?.tipo === 'Definitivo' ? 'X' : ''}</td>,
                  ]
                })}
              </tr>
            ))}
          </tbody>
        </table>
        </Section>

        <Section letter="K" title="Plan de tratamiento" hint="De diagnósticos, terapéuticos, educacionales y rehabilitación">
          <TextBody blank={blank} value={planTexto} lines={6} />
        </Section>

        <Section letter="L" title="Datos del profesional responsable">
          <div className="break-inside-avoid">
            <CellGrid
              cols={8}
              items={[
                { label: 'Fecha (aaaa-mm-dd)', value: entry?.date ?? '' },
                { label: 'Hora (hh:mm)', value: clean(entry?.hora) },
                { label: 'Nombre del profesional', value: professionalName, span: 2 },
                { label: 'N° documento de identificación', value: blank ? '' : professional?.idCard ?? '' },
                { label: 'Registro profesional', value: blank ? '' : professional?.registro ?? '' },
                { label: 'Firma', tall: true },
                { label: 'Sello', tall: true },
              ]}
            />
          </div>
        </Section>

        <PageFooter part="Examen físico y prescripciones (2)" />
      </div>
    </div>
  )
}

/** Anchos de una mitad de la tabla de diagnósticos (N°, descripción, CIE, PRE, DEF). */
function FragmentCols() {
  return (
    <>
      <col style={{ width: '4%' }} />
      <col style={{ width: '28%' }} />
      <col style={{ width: '8%' }} />
      <col style={{ width: '5%' }} />
      <col style={{ width: '5%' }} />
    </>
  )
}

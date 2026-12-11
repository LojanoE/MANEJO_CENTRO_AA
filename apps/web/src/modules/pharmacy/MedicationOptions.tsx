import { useCollection } from '../../hooks/useCollection'
import type { Medication } from '../../types/medication'

/** Sugerencias de nombres del stock al prescribir; se puede escribir libre. */
export default function MedicationOptions({ id }: { id: string }) {
  const { data } = useCollection<Medication>('medications')
  return (
    <datalist id={id}>
      {data
        .filter((m) => m.category === 'Medicamento')
        .map((m) => (
          <option key={m.id} value={m.name} />
        ))}
    </datalist>
  )
}

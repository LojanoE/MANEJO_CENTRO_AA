import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Professional } from '../types/professional'

/** Valor de `?firma=` para dejar en blanco los datos del profesional. */
const NONE = 'ninguno'

interface Args {
  /** Falso mientras cargan los datos o si el formato no lleva responsable. */
  ready: boolean
  professionals: Professional[]
  /** Quien imprime, cuando es la misma persona: no se pregunta. */
  automatic?: Professional
  /** Preseleccionado cuando hay que preguntar. */
  suggested?: Professional
}

export interface Signer {
  /** `null` = sección en blanco; `undefined` = aún sin elegir. */
  professional: Professional | null | undefined
  suggested?: Professional
  asking: boolean
  choose: (professional: Professional | null) => void
  change: () => void
  cancel: () => void
}

/**
 * Con qué profesional se llena "profesional responsable". La elección vive en la
 * URL, así que recargar no vuelve a preguntar y no se guarda nada en la base.
 */
export function useSigner({ ready, professionals, automatic, suggested }: Args): Signer {
  const [params, setParams] = useSearchParams()
  const [reopened, setReopened] = useState(false)

  const param = params.get('firma')
  const chosen = param === NONE ? null : professionals.find((p) => p.id === param)
  const professional = chosen !== undefined ? chosen : automatic

  return {
    professional,
    suggested: professional ?? suggested,
    asking: ready && (reopened || professional === undefined),
    choose: (next) => {
      setReopened(false)
      setParams({ firma: next?.id ?? NONE }, { replace: true })
    },
    change: () => setReopened(true),
    cancel: () => {
      setReopened(false)
      if (professional === undefined) setParams({ firma: NONE }, { replace: true })
    },
  }
}

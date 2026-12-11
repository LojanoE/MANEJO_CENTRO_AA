import type { EmergencyContact, Patient } from '../types/patient'

/** Opciones sugeridas (datalist) del MSP 001; se admite texto libre. */
export const CULTURAL_GROUPS = ['Mestizo', 'Indígena', 'Afroecuatoriano', 'Montubio', 'Blanco', 'Otro']
export const INSURANCE_OPTIONS = ['Ninguno', 'IESS', 'IESS - Seguro Campesino', 'ISSFA', 'ISSPOL', 'Seguro privado']
export const MARITAL_STATUS_OPTIONS = ['Soltero/a', 'Casado/a', 'Divorciado/a', 'Viudo/a', 'Unión libre']

const trim = (v: string | undefined) => v?.trim() ?? ''

const NAME_KEYS = ['name', 'firstName', 'middleName', 'fatherSurname', 'motherSurname'] as const

/** El nombre del paciente se guarda siempre en MAYÚSCULAS (completo y por partes). */
export function upperCaseNames<T extends Partial<Pick<Patient, (typeof NAME_KEYS)[number]>>>(input: T): T {
  const out = { ...input }
  for (const key of NAME_KEYS) {
    const value = out[key]
    if (typeof value === 'string') out[key] = value.toLocaleUpperCase('es') as T[typeof key]
  }
  return out
}

/** "Paterno Materno Primer Segundo" (apellidos y nombres); '' mientras falte el primer nombre o el apellido paterno. */
export function composeName(p: Pick<Patient, 'firstName' | 'middleName' | 'fatherSurname' | 'motherSurname'>): string {
  if (!trim(p.firstName) || !trim(p.fatherSurname)) return ''
  return [p.fatherSurname, p.motherSurname, p.firstName, p.middleName].map(trim).filter(Boolean).join(' ')
}

/** "APELLIDOS NOMBRES" como se escribe en los formularios MSP; sin partes separadas, el nombre completo. */
export function surnamesFirst(p: Pick<Patient, 'name' | 'firstName' | 'middleName' | 'fatherSurname' | 'motherSurname'>): string {
  const surnames = [p.fatherSurname, p.motherSurname].map(trim).filter(Boolean).join(' ')
  const names = [p.firstName, p.middleName].map(trim).filter(Boolean).join(' ')
  return surnames && names ? `${surnames} ${names}` : p.name
}

/**
 * Contacto de emergencia del MSP 001. Mientras no se haya registrado uno (ni
 * nombre ni teléfono), se llena con el representante del paciente; se puede
 * cambiar en la admisión. No mezcla el nombre de una persona con el teléfono de otra.
 */
export function emergencyContactOf(
  p: Pick<Patient, 'emergencyContact' | 'representativeName' | 'representativePhone'>,
): EmergencyContact {
  const saved = { name: '', relationship: '', phone: '', address: '', ...p.emergencyContact }
  if (trim(saved.name) || trim(saved.phone)) return saved
  return { ...saved, name: trim(p.representativeName), phone: trim(p.representativePhone) }
}

/** Datos del MSP 001 que faltan, para el aviso de "admisión incompleta". */
export function admissionMissingFields(p: Patient): string[] {
  const checks: [string, boolean][] = [
    ['Apellidos y nombres separados', Boolean(trim(p.firstName) && trim(p.fatherSurname))],
    ['Cédula', Boolean(trim(p.idCard))],
    ['Sexo', Boolean(p.sex)],
    ['Fecha de nacimiento', Boolean(p.birthDate)],
    ['Lugar de nacimiento', Boolean(trim(p.birthPlace))],
    ['Nacionalidad', Boolean(trim(p.nationality))],
    ['Grupo cultural', Boolean(trim(p.culturalGroup))],
    ['Parroquia, cantón y provincia', Boolean(trim(p.parish) && trim(p.canton) && trim(p.province))],
    ['Tipo de seguro', Boolean(trim(p.insurance))],
    ['Contacto de emergencia', Boolean(trim(emergencyContactOf(p).name) && trim(emergencyContactOf(p).phone))],
  ]
  return checks.filter(([, ok]) => !ok).map(([label]) => label)
}

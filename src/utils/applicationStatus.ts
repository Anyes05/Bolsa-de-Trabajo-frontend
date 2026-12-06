import type { ApplicantApplication } from '../services/types'

export type ApplicationStatus = ApplicantApplication['estado']

/** Nombre de cada estado de una postulación, el mismo para el postulante, el socio y el administrador. */
export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  RECIBIDA: 'Recibida',
  REVISADA: 'Revisada',
  CONTACTADA: 'Contactada',
  SELECCIONADA: 'Seleccionada',
  DESCARTADA: 'Descartada',
}

import { request, requestBlob } from './http'
import type { CvDownloadResponse, CvResponse, DisponibilidadLaboral, PersonalProfile, ProfessionalProfile } from './types'

function authHeaders(authToken?: string) {
  return authToken ? { Authorization: `Bearer ${authToken}` } : undefined
}

export const postulanteService = {
  disponibilidadLaboral(authToken?: string) {
    return request<DisponibilidadLaboral>('/postulante/disponibilidad-laboral', {
      headers: authHeaders(authToken),
    })
  },

  updateDisponibilidadLaboral(busquedaPausada: boolean, authToken?: string) {
    return request<DisponibilidadLaboral>('/postulante/disponibilidad-laboral', {
      method: 'PUT',
      body: JSON.stringify({ busquedaPausada }),
      headers: authHeaders(authToken),
    })
  },

  listCvs(authToken?: string) {
    return request<CvResponse[]>('/postulante/cvs', {
      headers: authHeaders(authToken),
    })
  },

  uploadCv(file: File, resumen?: string, authToken?: string, profileId?: number, reemplazar = false) {
    const body = new FormData()
    body.append('file', file)
    if (profileId) body.append('perfilLaboralId', String(profileId))
    body.append('reemplazar', String(reemplazar))
    if (resumen?.trim()) {
      body.append('resumen', resumen.trim())
    }

    return request<CvResponse>('/postulante/cvs', {
      method: 'POST',
      body,
      headers: authHeaders(authToken),
    })
  },

  listProfiles(authToken?: string) {
    return request<ProfessionalProfile[]>('/postulante/perfiles', {
      headers: authHeaders(authToken),
    })
  },

  createProfile(profile: Omit<ProfessionalProfile, 'id'>, authToken?: string) {
    return request<ProfessionalProfile>('/postulante/perfiles', {
      method: 'POST',
      body: JSON.stringify(profile),
      headers: authHeaders(authToken),
    })
  },

  updateProfile(profile: ProfessionalProfile, authToken?: string) {
    return request<ProfessionalProfile>(`/postulante/perfiles/${profile.id}`, {
      method: 'PUT',
      body: JSON.stringify(profile),
      headers: authHeaders(authToken),
    })
  },

  /** Elimina el perfil con su CV. El servidor responde 409 si el perfil tiene postulaciones. */
  deleteProfile(profileId: number, authToken?: string) {
    return request<void>(`/postulante/perfiles/${profileId}`, {
      method: 'DELETE',
      headers: authHeaders(authToken),
    })
  },

  personalProfile(authToken?: string) {
    return request<PersonalProfile>('/postulante/datos-personales', { headers: authHeaders(authToken) })
  },

  /** Borra la cuenta y todos sus datos; el backend exige la palabra de confirmación e informa si salió el correo de aviso. */
  deleteAccount(authToken?: string) {
    return request<{ correoEnviado: boolean }>('/postulante/cuenta', {
      method: 'DELETE',
      body: JSON.stringify({ confirmacion: 'ELIMINAR' }),
      headers: authHeaders(authToken),
    })
  },

  updatePersonalProfile(profile: Omit<PersonalProfile, 'email' | 'fotoUrl'>, authToken?: string) {
    return request<PersonalProfile>('/postulante/datos-personales', {
      method: 'PUT',
      body: JSON.stringify(profile),
      headers: authHeaders(authToken),
    })
  },

  uploadProfilePhoto(file: File, authToken?: string) {
    const body = new FormData()
    body.append('file', file)
    return request<PersonalProfile>('/postulante/datos-personales/foto', {
      method: 'POST',
      body,
      headers: authHeaders(authToken),
    })
  },

  deleteCv(cvId: number, authToken?: string) {
    return request<void>(`/postulante/cvs/${cvId}`, {
      method: 'DELETE',
      headers: authHeaders(authToken),
    })
  },

  downloadCv(cvId: number, authToken?: string) {
    return request<CvDownloadResponse>(`/postulante/cvs/${cvId}/download`, {
      headers: authHeaders(authToken),
    })
  },

  /** PDF del CV propio, servido por el backend desde el mismo dominio (para la vista previa). */
  cvArchivo(cvId: number, authToken?: string) {
    return requestBlob(`/postulante/cvs/${cvId}/archivo`, {
      headers: authHeaders(authToken),
    })
  },
}

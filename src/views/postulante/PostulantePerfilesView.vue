<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { buildManualCvPdf, period, type CvField } from '../../services/manualCvPdf'
import { Briefcase, Pause, Plus, Trash2, Wrench } from 'lucide-vue-next'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import PostulanteShell from '../../components/postulante/PostulanteShell.vue'
import { catalogService } from '../../services/catalogService'
import { postulanteService } from '../../services/postulanteService'
import type { CvResponse, DisponibilidadLaboral, ProfessionalProfile } from '../../services/types'
import { useAuthStore } from '../../stores/auth'
import { userFacingError } from '../../utils/userMessage'

const auth = useAuthStore()
const profiles = ref<ProfessionalProfile[]>([])
const cvs = ref<CvResponse[]>([])
const sectors = ref<string[]>([])
const loading = ref(false)
const disponibilidad = ref<DisponibilidadLaboral | null>(null)
const disponibilidadLoading = ref(false)
const disponibilidadSaving = ref(false)
const disponibilidadError = ref('')
const disponibilidadMessage = ref('')
const saving = ref(false)
const uploading = ref(false)
const message = ref<string | null>(null)
const messageTone = ref<'success' | 'error' | 'info'>('info')
const editing = ref<ProfessionalProfile | null>(null)
const selectedFile = ref<File | null>(null)
const manualCvOpen = ref(false)
const editorError = ref('')
type ManualExperience = { role: string; company: string; detail: string; from: string; to: string }
type ManualEducation = { degree: string; institution: string; detail: string; from: string; to: string }
type ManualReference = { name: string; role: string; phone: string; email: string }
const manualCv = reactive({
  summary: '',
  experiences: [] as ManualExperience[],
  education: [] as ManualEducation[],
  skills: '',
  languages: '',
  certifications: '',
  workReferences: [] as ManualReference[],
  personalReferences: [] as ManualReference[],
})

function resetManualCv() {
  manualCv.summary = ''
  manualCv.experiences = []
  manualCv.education = []
  manualCv.skills = ''
  manualCv.languages = ''
  manualCv.certifications = ''
  manualCv.workReferences = []
  manualCv.personalReferences = []
}

const availabilityLabel: Record<ProfessionalProfile['disponibilidadHoraria'], string> = {
  FULL_TIME: 'Tiempo completo',
  PART_TIME: 'Part-time',
  INDEFINIDO: 'Cualquier horario',
}

function blankProfile(): ProfessionalProfile {
  return {
    id: 0,
    nombre: '',
    disponibilidadHoraria: 'FULL_TIME',
    tieneVehiculo: false,
    libreta: '',
    ultimoEmpleo: null,
    descripcionExperiencia: null,
    visible: true,
    rubros: [],
  }
}

function copyProfile(profile: ProfessionalProfile) {
  return { ...profile, rubros: [...profile.rubros] }
}

function cvsFor(profileId: number) {
  return cvs.value.filter((cv) => cv.perfilLaboralId === profileId)
}

async function load() {
  loading.value = true
  try {
    const [loadedProfiles, loadedCvs, loadedSectors] = await Promise.all([
      postulanteService.listProfiles(auth.token ?? undefined),
      postulanteService.listCvs(auth.token ?? undefined),
      catalogService.getSectors(),
    ])
    profiles.value = loadedProfiles
    cvs.value = loadedCvs
    sectors.value = loadedSectors
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'cargar tus perfiles profesionales')
  } finally {
    loading.value = false
  }
}

async function loadDisponibilidad() {
  disponibilidadLoading.value = true
  disponibilidadError.value = ''
  try {
    disponibilidad.value = await postulanteService.disponibilidadLaboral(auth.token ?? undefined)
  } catch (error) {
    disponibilidadError.value = userFacingError(error, 'cargar tu disponibilidad laboral')
  } finally {
    disponibilidadLoading.value = false
  }
}

async function toggleDisponibilidad() {
  if (!disponibilidad.value || disponibilidadSaving.value) return
  disponibilidadSaving.value = true
  disponibilidadError.value = ''
  disponibilidadMessage.value = ''
  try {
    disponibilidad.value = await postulanteService.updateDisponibilidadLaboral(
      !disponibilidad.value.busquedaPausada, auth.token ?? undefined,
    )
    disponibilidadMessage.value = disponibilidad.value.busquedaPausada
      ? 'Búsqueda pausada. Tus perfiles ya no aparecen en las búsquedas de socios.'
      : 'Volviste a activar tu búsqueda. Se conserva la visibilidad individual de tus perfiles.'
  } catch (error) {
    disponibilidadError.value = userFacingError(error, 'actualizar tu disponibilidad laboral')
  } finally {
    disponibilidadSaving.value = false
  }
}

function openEditor(profile: ProfessionalProfile) {
  selectedFile.value = null
  manualCvOpen.value = false
  resetManualCv()
  editorError.value = ''
  editing.value = copyProfile(profile)
}

function openNewProfile() {
  selectedFile.value = null
  manualCvOpen.value = false
  resetManualCv()
  editorError.value = ''
  editing.value = blankProfile()
}

function toggleSector(sector: string) {
  if (!editing.value) return
  if (!editing.value.rubros.includes(sector) && editing.value.rubros.length >= 4) {
    editorError.value = 'Puedes seleccionar un máximo de 4 rubros para este perfil.'
    return
  }
  editorError.value = ''
  editing.value.rubros = editing.value.rubros.includes(sector)
    ? editing.value.rubros.filter((item) => item !== sector)
    : [...editing.value.rubros, sector]
}

// CV que el formulario tiene listo para subir: el PDF elegido o, si no hay, el CV manual con contenido.
function pendingCv(): { file: File; resumen?: string } | null {
  if (selectedFile.value) return { file: selectedFile.value }
  const manual = manualCvOpen.value ? buildManualCv() : null
  return manual ? { file: manual, resumen: manualCv.summary || undefined } : null
}

type UploadResult = 'ok' | 'cancelado' | 'error'

// Sube el CV de un perfil ya guardado. Si el perfil ya tenía CV, pide confirmar el reemplazo.
async function sendCv(profileId: number, file: File, resumen: string | undefined, confirmText: string, errorAction: string): Promise<UploadResult> {
  const reemplazar = cvsFor(profileId).length > 0
  if (reemplazar && !window.confirm(confirmText)) return 'cancelado'
  uploading.value = true
  editorError.value = ''
  try {
    await postulanteService.uploadCv(file, resumen, auth.token ?? undefined, profileId, reemplazar)
    await load()
    return 'ok'
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, errorAction)
    editorError.value = message.value
    return 'error'
  } finally {
    uploading.value = false
  }
}

const REPLACE_CONFIRM = '¿Reemplazar el CV de este perfil? El documento anterior será eliminado y las postulaciones vinculadas utilizarán el nuevo CV.'

async function saveProfile() {
  if (!editing.value || saving.value || uploading.value) return
  saving.value = true
  const { id, ...profile } = editing.value
  let updated: ProfessionalProfile
  try {
    updated = id
      ? await postulanteService.updateProfile(editing.value, auth.token ?? undefined)
      : await postulanteService.createProfile(profile, auth.token ?? undefined)
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'guardar el perfil profesional')
    saving.value = false
    return
  }
  profiles.value = id
    ? profiles.value.map((current) => current.id === updated.id ? updated : current)
    : [...profiles.value, updated]
  // Desde acá el perfil existe: si falla el CV, el editor sigue abierto sobre el perfil ya guardado.
  editing.value = copyProfile(updated)

  const cv = pendingCv()
  let resultado: UploadResult | null = null
  if (cv) {
    resultado = await sendCv(updated.id, cv.file, cv.resumen, REPLACE_CONFIRM, 'subir el CV del perfil')
  }
  saving.value = false
  if (resultado === 'error') {
    message.value = `${id ? 'Los datos del perfil se guardaron' : 'El perfil se creó'}, pero no se pudo subir el CV: ${message.value}`
    editorError.value = message.value
    return
  }
  editing.value = null
  selectedFile.value = null
  messageTone.value = 'success'
  if (resultado === 'ok') {
    message.value = id ? 'El perfil profesional y su CV se actualizaron correctamente.' : 'El perfil profesional y su CV se crearon correctamente.'
  } else if (resultado === 'cancelado') {
    message.value = 'El perfil profesional se actualizó. Se mantuvo el CV anterior.'
  } else {
    message.value = id ? 'El perfil profesional se actualizó correctamente.' : 'El perfil profesional se creó correctamente.'
  }
}

async function setVisibility(profile: ProfessionalProfile, visible: boolean) {
  try {
    const updated = await postulanteService.updateProfile({ ...profile, visible }, auth.token ?? undefined)
    profiles.value = profiles.value.map((current) => current.id === updated.id ? updated : current)
    messageTone.value = 'success'
    message.value = visible
      ? disponibilidad.value?.busquedaPausada
        ? 'El perfil quedó habilitado, pero seguirá oculto mientras tu búsqueda esté pausada.'
        : 'El perfil ahora es visible para los socios en la bolsa de empleo.'
      : 'El perfil quedó oculto y no aparecerá en la bolsa de empleo.'
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'actualizar la visibilidad del perfil')
  }
}

function onFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0] ?? null
  selectedFile.value = file?.type === 'application/pdf' ? file : null
  if (file && !selectedFile.value) {
    messageTone.value = 'error'
    message.value = 'Solo se admiten archivos PDF. Seleccioná un CV en formato PDF e intentá de nuevo.'
  }
}

async function uploadCv() {
  if (!editing.value?.id || !selectedFile.value || uploading.value) return
  const resultado = await sendCv(editing.value.id, selectedFile.value, undefined, REPLACE_CONFIRM, 'subir el PDF del CV')
  if (resultado !== 'ok') return
  selectedFile.value = null
  messageTone.value = 'success'
  message.value = 'El PDF del CV se subió correctamente.'
}

function addManualEntry(kind: 'experiences' | 'education') {
  if (kind === 'experiences') manualCv.experiences.push({ role: '', company: '', detail: '', from: '', to: '' })
  else manualCv.education.push({ degree: '', institution: '', detail: '', from: '', to: '' })
}

function addReference(kind: 'workReferences' | 'personalReferences') {
  manualCv[kind].push({ name: '', role: '', phone: '', email: '' })
}

function removeEntry(kind: 'experiences' | 'education', index: number) {
  manualCv[kind].splice(index, 1)
}

function removeReference(kind: 'workReferences' | 'personalReferences', index: number) {
  manualCv[kind].splice(index, 1)
}

// El CV manual necesita al menos una sección con contenido; las referencias son opcionales.
function hasContent() {
  const secciones = [
    manualCv.summary.trim(),
    manualCv.skills.trim(),
    manualCv.languages.trim(),
    manualCv.certifications.trim(),
    manualCv.experiences.map((entry) => entry.role + entry.company + entry.detail).join('').trim(),
    manualCv.education.map((entry) => entry.degree + entry.institution + entry.detail).join('').trim(),
    manualCv.workReferences.map((reference) => reference.name).join('').trim(),
    manualCv.personalReferences.map((reference) => reference.name).join('').trim(),
  ]
  return secciones.some(Boolean)
}

function buildManualCv() {
  if (!editing.value || !hasContent()) return null
  const references = (items: ManualReference[], roleLabel: string) => items.map((reference) => [
    ['Nombre', reference.name],
    [roleLabel, reference.role],
    ['Teléfono', reference.phone],
    ['Correo', reference.email],
  ] as CvField[])
  return buildManualCvPdf({
    fullName: auth.fullName || '',
    header: [['Perfil', editing.value.nombre]],
    sections: [
      { title: 'Perfil profesional', text: manualCv.summary },
      {
        title: 'Experiencia laboral',
        entries: manualCv.experiences.map((entry) => [
          ['Cargo', entry.role],
          ['Empresa', entry.company],
          ['Período', period(entry.from, entry.to)],
          ['Tareas', entry.detail],
        ]),
      },
      {
        title: 'Formación académica',
        entries: manualCv.education.map((entry) => [
          ['Título', entry.degree],
          ['Institución', entry.institution],
          ['Período', period(entry.from, entry.to)],
          ['Detalle', entry.detail],
        ]),
      },
      { title: 'Habilidades técnicas', text: manualCv.skills },
      { title: 'Idiomas', text: manualCv.languages },
      { title: 'Cursos y certificaciones', text: manualCv.certifications },
      { title: 'Referencias laborales', entries: references(manualCv.workReferences, 'Cargo') },
      { title: 'Referencias personales', entries: references(manualCv.personalReferences, 'Relación') },
    ],
  })
}

async function uploadManualCv() {
  if (!editing.value?.id || uploading.value) return
  const file = buildManualCv()
  if (!file) {
    editorError.value = 'Completá al menos una sección del CV (resumen, experiencia, formación, habilidades, idiomas o referencias).'
    return
  }
  const resultado = await sendCv(
    editing.value.id, file, manualCv.summary || undefined,
    '¿Reemplazar el CV de este perfil por el CV manual? El documento anterior será eliminado y las postulaciones vinculadas utilizarán el nuevo CV.',
    'crear el PDF manual del CV',
  )
  if (resultado !== 'ok') return
  messageTone.value = 'success'
  message.value = 'El CV manual se generó y guardó correctamente.'
  manualCvOpen.value = false
}

const deletingProfileId = ref<number | null>(null)

/** Elimina el perfil con su CV. Si tiene postulaciones el servidor no lo permite y explica que se puede ocultar. */
async function deleteProfile(profile: ProfessionalProfile) {
  if (deletingProfileId.value !== null
    || !window.confirm(`¿Eliminar el perfil «${profile.nombre}»? También se borra su CV. Esta acción no se puede deshacer.`)) return
  deletingProfileId.value = profile.id
  try {
    await postulanteService.deleteProfile(profile.id, auth.token ?? undefined)
    profiles.value = profiles.value.filter((current) => current.id !== profile.id)
    cvs.value = cvs.value.filter((cv) => cv.perfilLaboralId !== profile.id)
    messageTone.value = 'success'
    message.value = `El perfil «${profile.nombre}» se eliminó.`
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'eliminar el perfil')
  } finally {
    deletingProfileId.value = null
  }
}

async function deleteCv(cvId: number) {
  if (uploading.value || !window.confirm('¿Eliminar el CV de este perfil? Las postulaciones vinculadas quedarán sin este documento. Esta acción no se puede deshacer.')) return
  uploading.value = true
  try {
    await postulanteService.deleteCv(cvId, auth.token ?? undefined)
    await load()
    messageTone.value = 'success'
    message.value = 'El PDF se eliminó correctamente.'
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'eliminar el PDF del CV')
    editorError.value = message.value
  } finally {
    uploading.value = false
  }
}

function openDownload(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

const editingCvs = computed(() => editing.value ? cvsFor(editing.value.id) : [])
onMounted(load)
onMounted(loadDisponibilidad)
</script>

<template>
  <PostulanteShell title="Mis Perfiles Profesionales" subtitle="Gestiona tus diferentes perfiles de postulación" active-section="perfiles">
    <section class="postulante-profiles">
      <AppAlert v-if="message" :tone="messageTone">{{ message }}</AppAlert>
      <AppAlert tone="info">Cada perfil puede tener un único CV, subido o creado manualmente. Podés reemplazarlo o eliminarlo cuando lo necesites.</AppAlert>
      <section class="job-search-status" :class="{ 'job-search-status--paused': disponibilidad?.busquedaPausada }" aria-labelledby="job-search-title" :aria-busy="disponibilidadLoading || disponibilidadSaving">
        <div class="job-search-status__heading">
          <span class="job-search-status__icon" aria-hidden="true"><Pause v-if="disponibilidad?.busquedaPausada" :size="22" /><Briefcase v-else :size="22" /></span>
          <div>
            <h2 id="job-search-title" class="job-search-status__heading-h2">Disponibilidad laboral</h2>
            <p v-if="disponibilidad" class="job-search-status__state job-search-status__heading-text">{{ disponibilidad.busquedaPausada ? 'Búsqueda pausada' : 'Estoy buscando trabajo' }}</p>
            <p v-else class="job-search-status__heading-text" :class="{ 'loading-indicator': disponibilidadLoading }">{{ disponibilidadLoading ? 'Cargando disponibilidad...' : 'Disponibilidad no disponible' }}</p>
          </div>
        </div>
        <div v-if="disponibilidad" class="job-search-status__control">
          <span id="job-search-label">No busco trabajo actualmente</span>
          <button type="button" class="job-search-status__switch" role="switch" aria-labelledby="job-search-label" aria-describedby="job-search-help" :aria-checked="disponibilidad.busquedaPausada" :disabled="disponibilidadLoading || disponibilidadSaving" @click="toggleDisponibilidad"><span class="job-search-status__switch-knob" /></button>
        </div>
        <p id="job-search-help" class="job-search-status__help">{{ disponibilidad?.busquedaPausada ? 'Tus perfiles están ocultos para las búsquedas de socios. El administrador puede seguir viéndolos y vos podés editarlos. Desactivá esta opción cuando quieras volver a buscar trabajo.' : 'Podés pausar todos tus perfiles sin eliminar tu cuenta. Al reanudar la búsqueda se respeta la visibilidad individual de cada perfil.' }}</p>
        <p v-if="disponibilidadSaving" class="loading-indicator job-search-status__help" role="status">Guardando disponibilidad...</p>
        <AppAlert v-if="disponibilidadError" class="job-search-status__alert" tone="error">{{ disponibilidadError }} <button v-if="!disponibilidad" type="button" :disabled="disponibilidadLoading" @click="loadDisponibilidad">Reintentar</button></AppAlert>
        <p v-if="disponibilidadMessage" class="job-search-status__confirmation" role="status">{{ disponibilidadMessage }}</p>
      </section>
      <div class="postulante-profiles__toolbar"><AppButton @click="openNewProfile">Agregar perfil profesional</AppButton></div>
      <p v-if="loading" class="loading-indicator" role="status">Cargando perfiles...</p>

      <article v-for="profile in profiles" :key="profile.id" class="profile-card-postulante">
        <header class="profile-card-postulante__header">
          <div class="profile-card-postulante__header-main">
            <h2 class="profile-card-postulante__header-heading">{{ profile.nombre }}</h2>
            <span class="profile-card-postulante__visibility" :class="profile.visible && disponibilidad && !disponibilidad.busquedaPausada ? 'profile-card-postulante__visibility--visible' : 'profile-card-postulante__visibility--hidden'">{{ !profile.visible ? 'Perfil oculto' : !disponibilidad ? 'Visibilidad pendiente' : disponibilidad.busquedaPausada ? 'Oculto por búsqueda pausada' : 'Perfil visible' }}</span>
          </div>
          <div class="profile-card-postulante__actions">
            <AppButton class="profile-card-postulante__actions-app-button" variant="secondary" @click="setVisibility(profile, !profile.visible)">{{ profile.visible ? 'Ocultar perfil' : disponibilidad?.busquedaPausada ? 'Habilitar al reanudar' : 'Hacer visible' }}</AppButton>
            <AppButton class="profile-card-postulante__actions-app-button" variant="danger" :disabled="deletingProfileId !== null" :loading="deletingProfileId === profile.id" @click="deleteProfile(profile)">Eliminar perfil</AppButton>
            <AppButton class="profile-card-postulante__actions-app-button" variant="secondary" @click="openEditor(profile)">Editar</AppButton>
          </div>
        </header>
        <div class="profile-card-postulante__details">
          <p class="profile-card-postulante__details-text"><strong>Habilidades y áreas de interés:</strong> <span class="profile-card-postulante__skills"><span v-for="rubro in profile.rubros" :key="rubro" class="profile-card-postulante__skill">{{ rubro }}</span></span></p>
          <p class="profile-card-postulante__details-text"><strong>Disponibilidad horaria:</strong> {{ availabilityLabel[profile.disponibilidadHoraria] }}</p>
          <p class="profile-card-postulante__details-text"><strong>Vehículo propio:</strong> {{ profile.tieneVehiculo ? 'Sí' : 'No' }}</p>
          <p class="profile-card-postulante__details-text"><strong>Libreta de conducir:</strong> {{ profile.libreta || 'No informada' }}</p>
          <p class="profile-card-postulante__details-text"><strong>Detalle del último empleo:</strong> {{ profile.ultimoEmpleo || 'No informado' }}</p>
          <p class="profile-card-postulante__details-text"><strong>Resumen de experiencia laboral y presentación:</strong> {{ profile.descripcionExperiencia || 'No informado' }}</p>
        </div>
        <section class="profile-pdfs">
          <h3 class="profile-pdfs__subheading">CV del perfil</h3>
          <p v-if="!cvsFor(profile.id).length" class="profile-pdfs__text">Este perfil todavía no tiene un CV. Podés subirlo o crearlo desde Editar.</p>
          <div v-for="cv in cvsFor(profile.id)" :key="cv.id" class="profile-pdfs__item">
            <span>{{ cv.nombreArchivo || 'CV del perfil' }}</span>
            <div class="profile-card-postulante__actions">
              <AppButton class="profile-card-postulante__actions-app-button" variant="secondary" @click="openDownload(cv.downloadUrl)">Descargar</AppButton>
              <AppButton class="profile-card-postulante__actions-app-button" variant="danger" :disabled="uploading" @click="deleteCv(cv.id)">Eliminar</AppButton>
            </div>
          </div>
        </section>
      </article>
      <AppAlert v-if="!loading && !profiles.length" tone="info">Aún no tienes perfiles profesionales.</AppAlert>
    </section>

    <div v-if="editing" class="modal" aria-modal="true" aria-labelledby="edit-profile-title">
      <div class="modal__backdrop" @click="editing = null"></div>
      <section class="modal__panel modal__panel--large">
        <header class="modal__header"><h3 id="edit-profile-title" class="modal__header-subheading">{{ editing.id ? 'Editar perfil profesional' : 'Agregar perfil profesional' }}</h3><button type="button" class="modal__close" aria-label="Cerrar" @click="editing = null">×</button></header>
        <div class="modal__form-grid profile-editor">
          <label class="profile-editor__label">Nombre del perfil profesional *<input v-model="editing.nombre" class="profile-editor__input"></label>
          <fieldset class="profile-editor__fieldset"><legend>Habilidades y áreas de interés</legend><p class="profile-editor__hint" aria-live="polite">Elegí hasta 4. Seleccionadas: {{ editing.rubros.length }} de 4.</p><div class="profile-editor__skills"><button v-for="sector in sectors" :key="sector" class="profile-editor__skills-button" type="button" :aria-pressed="editing.rubros.includes(sector)" :class="{ 'profile-editor__skills-button--selected': editing.rubros.includes(sector) }" @click="toggleSector(sector)"><span v-if="editing.rubros.includes(sector)" class="profile-editor__skills-check" aria-hidden="true">✓ </span>{{ sector }}</button></div></fieldset>
          <label class="profile-editor__label">Disponibilidad Horaria *<select v-model="editing.disponibilidadHoraria" class="profile-editor__select"><option value="FULL_TIME">Tiempo completo</option><option value="INDEFINIDO">Cualquier horario</option><option value="PART_TIME">Part-time</option></select></label>
          <label class="modal__checkbox profile-editor__label">
            <input v-model="editing.tieneVehiculo" class="modal__checkbox-input" type="checkbox">
            <span>Posee vehículo propio</span>
          </label>
          <label class="profile-editor__label">Libreta de conducir<input v-model="editing.libreta" class="profile-editor__input" maxlength="120" placeholder="Ej. Cat. A, G2"></label>
          <label class="profile-editor__label">Detalle del último empleo *<input v-model="editing.ultimoEmpleo" class="profile-editor__input"></label>
          <label class="profile-editor__label">Resumen de experiencia laboral y presentación *<textarea v-model="editing.descripcionExperiencia" class="profile-editor__textarea"></textarea></label>
          <label class="modal__checkbox profile-editor__label">
            <input v-model="editing.visible" class="modal__checkbox-input" type="checkbox">
            <span>{{ disponibilidad?.busquedaPausada ? 'Habilitar este perfil para cuando reanude mi búsqueda' : 'Perfil visible para socios en la bolsa de empleo' }}</span>
          </label>
          <AppAlert v-if="editorError">{{ editorError }}</AppAlert>
          <section class="profile-pdfs profile-pdfs--editor">
            <h4 class="profile-pdfs__minor-heading">CV de este perfil{{ editing.id ? '' : ' (opcional)' }}</h4>
            <p v-if="editing.id" class="profile-pdfs__text">Un único documento por perfil. Reemplazarlo actualiza también el CV de sus postulaciones vinculadas.</p>
            <p v-else class="profile-pdfs__text">Podés subir un PDF o crear el CV con el formulario. Se guarda junto con el perfil al tocar «Crear perfil».</p>
            <div v-for="cv in editingCvs" :key="cv.id" class="profile-pdfs__item">
              <span>{{ cv.nombreArchivo || 'CV del perfil' }}</span>
              <div class="profile-editor__actions">
                <AppButton class="profile-editor__actions-app-button" variant="secondary" @click="openDownload(cv.downloadUrl)">Descargar</AppButton>
                <AppButton class="profile-editor__actions-app-button" variant="danger" :disabled="uploading" @click="deleteCv(cv.id)">Eliminar</AppButton>
              </div>
            </div>
            <div class="profile-pdfs__upload">
              <input type="file" accept=".pdf,application/pdf" aria-label="Archivo PDF del CV" :disabled="uploading" @change="onFileChange">
              <AppButton v-if="editing.id" :loading="uploading" :disabled="!selectedFile" @click="uploadCv">{{ editingCvs.length ? 'Reemplazar CV' : 'Subir CV' }}</AppButton>
              <AppButton variant="secondary" :disabled="uploading" @click="manualCvOpen = !manualCvOpen"><Wrench :size="15" /> {{ editingCvs.length ? 'Reemplazar por CV manual' : 'Crear CV manual' }}</AppButton>
            </div>
            <p v-if="selectedFile" class="profile-editor__hint">PDF elegido: {{ selectedFile.name }}{{ editing.id ? '' : ' (se sube al crear el perfil)' }}</p>
            <section v-if="manualCvOpen" class="profile-manual-cv"><p class="profile-manual-cv__text">Completá al menos una sección para generar el PDF. Las referencias son opcionales.</p><label class="profile-editor__label profile-manual-cv__label">Perfil profesional<textarea v-model="manualCv.summary" class="profile-editor__textarea profile-manual-cv__textarea" /></label><div class="profile-manual-cv__heading"><b>Experiencia laboral</b><button class="profile-manual-cv__heading-button" type="button" @click="addManualEntry('experiences')"><Plus :size="14" /> Agregar</button></div><div v-for="(entry, index) in manualCv.experiences" :key="`experience-${index}`" class="profile-manual-cv__entry"><input v-model="entry.role" class="profile-manual-cv__input" placeholder="Cargo"><input v-model="entry.company" class="profile-manual-cv__input" placeholder="Empresa"><input v-model="entry.from" class="profile-manual-cv__input" type="month"><input v-model="entry.to" class="profile-manual-cv__input" type="month"><textarea v-model="entry.detail" class="profile-editor__textarea profile-manual-cv__entry-textarea profile-manual-cv__textarea" placeholder="Tareas, responsabilidades y logros" /><button class="profile-manual-cv__entry-button" type="button" @click="removeEntry('experiences', index)"><Trash2 :size="14" /> Quitar</button></div><div class="profile-manual-cv__heading"><b>Formación académica</b><button class="profile-manual-cv__heading-button" type="button" @click="addManualEntry('education')"><Plus :size="14" /> Agregar</button></div><div v-for="(entry, index) in manualCv.education" :key="`education-${index}`" class="profile-manual-cv__entry"><input v-model="entry.degree" class="profile-manual-cv__input" placeholder="Título"><input v-model="entry.institution" class="profile-manual-cv__input" placeholder="Institución"><input v-model="entry.from" class="profile-manual-cv__input" type="month"><input v-model="entry.to" class="profile-manual-cv__input" type="month"><textarea v-model="entry.detail" class="profile-editor__textarea profile-manual-cv__entry-textarea profile-manual-cv__textarea" placeholder="Detalle de la formación" /><button class="profile-manual-cv__entry-button" type="button" @click="removeEntry('education', index)"><Trash2 :size="14" /> Quitar</button></div><label class="profile-editor__label profile-manual-cv__label">Habilidades técnicas<textarea v-model="manualCv.skills" class="profile-editor__textarea profile-manual-cv__textarea" /></label><label class="profile-editor__label profile-manual-cv__label">Idiomas<textarea v-model="manualCv.languages" class="profile-editor__textarea profile-manual-cv__textarea" placeholder="Ej: Inglés - Intermedio" /></label><label class="profile-editor__label profile-manual-cv__label">Cursos y certificaciones<textarea v-model="manualCv.certifications" class="profile-editor__textarea profile-manual-cv__textarea" /></label><div class="profile-manual-cv__heading"><b>Referencias laborales</b><button class="profile-manual-cv__heading-button" type="button" @click="addReference('workReferences')"><Plus :size="14" /> Agregar</button></div><div v-for="(reference, index) in manualCv.workReferences" :key="`work-${index}`" class="profile-manual-cv__entry"><input v-model="reference.name" class="profile-manual-cv__input" placeholder="Nombre"><input v-model="reference.role" class="profile-manual-cv__input" placeholder="Cargo / relación"><input v-model="reference.phone" class="profile-manual-cv__input" placeholder="Teléfono"><input v-model="reference.email" class="profile-manual-cv__input" placeholder="Correo"><button class="profile-manual-cv__entry-button" type="button" @click="removeReference('workReferences', index)"><Trash2 :size="14" /> Quitar</button></div><div class="profile-manual-cv__heading"><b>Referencias personales</b><button class="profile-manual-cv__heading-button" type="button" @click="addReference('personalReferences')"><Plus :size="14" /> Agregar</button></div><div v-for="(reference, index) in manualCv.personalReferences" :key="`personal-${index}`" class="profile-manual-cv__entry"><input v-model="reference.name" class="profile-manual-cv__input" placeholder="Nombre"><input v-model="reference.role" class="profile-manual-cv__input" placeholder="Relación"><input v-model="reference.phone" class="profile-manual-cv__input" placeholder="Teléfono"><input v-model="reference.email" class="profile-manual-cv__input" placeholder="Correo"><button class="profile-manual-cv__entry-button" type="button" @click="removeReference('personalReferences', index)"><Trash2 :size="14" /> Quitar</button></div><AppButton v-if="editing.id" :loading="uploading" @click="uploadManualCv">Generar y subir PDF</AppButton></section>
          </section>
        </div>
        <footer class="modal__actions"><AppButton class="modal__actions-app-button" variant="secondary" @click="editing = null">Cancelar</AppButton><AppButton class="modal__actions-app-button" :loading="saving || uploading" @click="saveProfile">{{ editing.id ? 'Guardar cambios' : 'Crear perfil' }}</AppButton></footer>
      </section>
    </div>
  </PostulanteShell>
</template>

<style scoped>
@layer blocks {
  .job-search-status { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px 24px; padding: 24px; border: 1px solid var(--t-line-dce8df); border-radius: 16px; background: var(--t-bg-ffffff); box-shadow: 0 4px 18px #163c2908; }
  .job-search-status__heading { display: flex; align-items: center; gap: 14px; }
  .job-search-status__icon { display: grid; place-items: center; flex-shrink: 0; width: 48px; height: 48px; border-radius: 14px; color: var(--t-fg-087c42); background: var(--t-bg-eaf5ee); }
  .job-search-status__heading-h2 { margin: 0; font-size: 1.05rem; color: var(--t-fg-24352b); }
  .job-search-status__heading-text { margin: 5px 0 0; font-size: .875rem; color: var(--t-fg-087c42); }
  .job-search-status--paused { border-color: var(--t-line-e4dcc6); background: var(--t-bg-fffdf8); }
  .job-search-status--paused .job-search-status__icon { color: var(--t-fg-886322); background: var(--t-bg-f7eed8); }
  .job-search-status--paused .job-search-status__state { color: var(--t-fg-886322); }
  .job-search-status__control { display: flex; align-items: center; gap: 14px; font-size: .875rem; color: var(--t-fg-344b3d); }
  .job-search-status__switch { display: flex; align-items: center; flex-shrink: 0; width: 48px; height: 28px; padding: 3px; border: 1px solid var(--t-line-bdcfc3); border-radius: 20px; background: var(--t-bg-dce7df); cursor: pointer; }
  .job-search-status__switch-knob { width: 20px; height: 20px; border-radius: 50%; background: var(--t-bg-ffffff); box-shadow: 0 1px 3px #163c2933; transition: transform .18s; }
  .job-search-status__switch[aria-checked="true"] { background: var(--t-bg-078844); border-color: var(--t-line-078844); }
  .job-search-status__switch[aria-checked="true"] .job-search-status__switch-knob { transform: translateX(20px); }
  .job-search-status__switch:focus-visible { outline: 2px solid var(--t-line-078844); outline-offset: 3px; }
  .job-search-status__switch:disabled { cursor: wait; opacity: .6; }
  .job-search-status__help, .job-search-status__confirmation { grid-column: 1 / -1; margin: 0; font-size: .875rem; line-height: 1.6; color: var(--t-fg-64736a); }
  .job-search-status__confirmation { color: var(--t-fg-087c42); }
  .job-search-status__alert { grid-column: 1 / -1; }
  .profile-editor__hint { margin: 4px 0 10px; font-size: .85rem; color: var(--t-fg-64736a); }
  @media (max-width: 700px) {
    .job-search-status { grid-template-columns: 1fr; padding: 20px; gap: 16px; }
    .job-search-status__control { justify-content: space-between; }
  }
  @media (prefers-reduced-motion: reduce) {
    .job-search-status__switch-knob { transition: none; }
  }
}
</style>
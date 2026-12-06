<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, BadgeCheck, BriefcaseBusiness, Check, ChevronDown, FileText, GraduationCap, Languages, Lightbulb, Paperclip, Plus, Trash2, UserRound, UsersRound, Wrench } from 'lucide-vue-next'
import { buildManualCvPdf, period } from '../services/manualCvPdf'
import AppAlert from '../components/AppAlert.vue'
import BrandLogo from '../components/BrandLogo.vue'
import AppButton from '../components/AppButton.vue'
import AppField from '../components/AppField.vue'
import PasswordInput from '../components/PasswordInput.vue'
import WizardStepper from '../components/WizardStepper.vue'
import GoogleSignInButton from '../components/GoogleSignInButton.vue'
import ProfileAvatar from '../components/ProfileAvatar.vue'
import { useGoogleRegistrationStore } from '../stores/googleRegistration'
import type { GoogleCredential } from '../services/types'
import { validatePassword } from '../utils/password'
import { fallbackSectors, residenceAreas, wizardSteps } from '../data/registration'
import { authService } from '../services/authService'
import { catalogService } from '../services/catalogService'
import { ApiRequestError } from '../services/http'
import { postulanteService } from '../services/postulanteService'
import { useAuthStore } from '../stores/auth'
import { userFacingError } from '../utils/userMessage'
import { cedulaError, cvFileError, telefonoError } from '../utils/registrationFormat'

const router = useRouter()
const auth = useAuthStore()
const googleRegistration = useGoogleRegistrationStore()
const step = ref(googleRegistration.pending ? 2 : 1)
const stepHeading = ref<HTMLHeadingElement | null>(null)
const busy = ref(false)
const error = ref('')
const success = ref('')
/** La cuenta se creó pero el CV no quedó guardado (p. ej. falló el almacenamiento): se avisa en el éxito. */
const cvWarning = ref('')
const registered = ref(false)
const reauthOpen = ref(false)
watch([step, registered], async () => {
  await nextTick()
  stepHeading.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior: 'instant' })
})

const sectors = ref<string[]>([...fallbackSectors])
const chosen = ref<string[]>([])
const cvFiles = ref<File[]>([])
const cvMode = ref<'upload' | 'manual' | null>(null)
const fieldErrors = reactive<Record<string, string>>({})
const form = reactive({
  fullName: googleRegistration.pending?.fullName || '',
  identityCard: '',
  phone: '',
  email: googleRegistration.pending?.email || '',
  password: '',
  confirmPassword: '',
  residenceArea: residenceAreas[0],
  profileName: '',
  availability: 'FULL_TIME' as 'FULL_TIME' | 'PART_TIME',
  hasVehicle: false,
  latestJob: '',
  experienceDescription: '',
})

type ManualExperience = {
  company: string
  role: string
  startDate: string
  endDate: string
  current: boolean
  description: string
}

type ManualEducation = {
  institution: string
  degree: string
  level: string
  startYear: string
  endYear: string
}

type ManualLanguage = {
  name: string
  level: string
}

type ManualReference = {
  name: string
  role: string
  company: string
  phone: string
  email: string
}

function blankExperience(): ManualExperience {
  return { company: '', role: '', startDate: '', endDate: '', current: false, description: '' }
}

function blankEducation(): ManualEducation {
  return { institution: '', degree: '', level: '', startYear: '', endYear: '' }
}

function blankLanguage(): ManualLanguage {
  return { name: '', level: '' }
}

function blankReference(): ManualReference {
  return { name: '', role: '', company: '', phone: '', email: '' }
}

const manualCv = reactive({
  summary: '',
  experiences: [] as ManualExperience[],
  education: [] as ManualEducation[],
  technicalSkills: '',
  languages: [] as ManualLanguage[],
  certifications: '',
  showCompetencies: false,
  workReferences: [] as ManualReference[],
  personalReferences: [] as ManualReference[],
})

onMounted(async () => {
  try {
    sectors.value = await catalogService.getSectors()
  } catch {
    sectors.value = [...fallbackSectors]
  }
})

function clearFeedback() {
  error.value = ''
  success.value = ''
  cvWarning.value = ''
  Object.keys(fieldErrors).forEach((key) => { fieldErrors[key] = '' })
}

function toggle(sector: string) {
  if (!chosen.value.includes(sector) && chosen.value.length >= 4) {
    error.value = 'Puedes seleccionar un máximo de 4 rubros para este perfil.'
    return
  }
  error.value = ''
  fieldErrors.sectors = ''
  chosen.value = chosen.value.includes(sector)
    ? chosen.value.filter((item) => item !== sector)
    : [...chosen.value, sector]
}

function onSectorSelect(select: HTMLSelectElement) {
  const value = select.value
  if (!value) return
  toggle(value)
  select.value = ''
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

// Solo se llama después de validar que el CV manual tiene contenido (hasManualContent).
// Las referencias son opcionales.
function buildManualCvFile() {
  return buildManualCvPdf({
    fullName: form.fullName,
    header: [
      ['Correo', form.email],
      ['Teléfono', form.phone],
      ['Zona de residencia', form.residenceArea],
      ['Perfil', form.profileName],
    ],
    sections: [
      { title: 'Perfil profesional', text: manualCv.summary },
      {
        title: 'Experiencia laboral',
        entries: manualCv.experiences.map((item) => [
          ['Cargo', item.role],
          ['Empresa', item.company],
          ['Período', period(item.startDate, item.current ? 'Actualidad' : item.endDate)],
          ['Tareas', item.description],
        ]),
      },
      {
        title: 'Formación académica',
        entries: manualCv.education.map((item) => [
          ['Título', item.degree],
          ['Institución', item.institution],
          ['Nivel', item.level],
          ['Período', period(item.startYear, item.endYear)],
        ]),
      },
      { title: 'Habilidades técnicas', text: manualCv.technicalSkills },
      {
        title: 'Idiomas',
        entries: manualCv.languages.filter((item) => item.name.trim()).map((item) => [
          ['Idioma', item.name],
          ['Nivel', item.level],
        ]),
      },
      { title: 'Cursos y certificaciones', text: manualCv.certifications },
      {
        title: 'Referencias laborales',
        entries: manualCv.workReferences.filter((item) => item.name.trim()).map((item) => [
          ['Nombre', item.name],
          ['Cargo', item.role],
          ['Empresa', item.company],
          ['Teléfono', item.phone],
          ['Correo', item.email],
        ]),
      },
      {
        title: 'Referencias personales',
        entries: manualCv.personalReferences.filter((item) => item.name.trim()).map((item) => [
          ['Nombre', item.name],
          ['Relación', item.role],
          ['Teléfono', item.phone],
          ['Correo', item.email],
        ]),
      },
    ],
  })
}

function selectCvMode(mode: 'upload' | 'manual') {
  cvMode.value = mode
  if (mode === 'manual') clearCvFiles()
}

function addExperience() {
  manualCv.experiences.push(blankExperience())
}

function removeExperience(index: number) {
  manualCv.experiences.splice(index, 1)
}

function addEducation() {
  manualCv.education.push(blankEducation())
}

function removeEducation(index: number) {
  manualCv.education.splice(index, 1)
}

function addLanguage() {
  manualCv.languages.push(blankLanguage())
}

function removeLanguage(index: number) {
  manualCv.languages.splice(index, 1)
}

function addWorkReference() {
  manualCv.workReferences.push(blankReference())
}

function removeWorkReference(index: number) {
  manualCv.workReferences.splice(index, 1)
}

function addPersonalReference() {
  manualCv.personalReferences.push(blankReference())
}

function removePersonalReference(index: number) {
  manualCv.personalReferences.splice(index, 1)
}

// El CV manual necesita al menos una sección con contenido; las referencias son opcionales.
function hasManualContent() {
  const secciones = [
    manualCv.summary.trim(),
    manualCv.technicalSkills.trim(),
    manualCv.certifications.trim(),
    manualCv.experiences.map((item) => item.company + item.role + item.description).join('').trim(),
    manualCv.education.map((item) => item.institution + item.degree).join('').trim(),
    manualCv.languages.map((item) => item.name).join('').trim(),
    manualCv.workReferences.map((item) => item.name).join('').trim(),
    manualCv.personalReferences.map((item) => item.name).join('').trim(),
  ]
  return secciones.some(Boolean)
}

function manualProfileSummary() {
  const firstExperience = manualCv.experiences.find((item) => item.company.trim() || item.role.trim())
  return {
    latestJob: firstExperience ? [firstExperience.role, firstExperience.company].filter(Boolean).join(' - ') : '',
    experienceDescription: manualCv.summary.trim() || firstExperience?.description.trim() || '',
  }
}

function validateStep(current: number) {
  clearFeedback()
  if (current === 2 && googleRegistration.pending) {
    if (!form.fullName.trim()) fieldErrors.fullName = 'Ingresá tu nombre completo.'
    fieldErrors.identityCard = cedulaError(form.identityCard)
    fieldErrors.phone = telefonoError(form.phone)
    if (!form.residenceArea) fieldErrors.residenceArea = 'Seleccioná una zona.'
    if (Object.values(fieldErrors).some(Boolean)) {
      error.value = 'Revisá los datos personales marcados en rojo.'
      return false
    }
  }
  if (current === 1) {
    if (!form.fullName.trim()) fieldErrors.fullName = 'Ingresá tu nombre completo.'
    fieldErrors.identityCard = cedulaError(form.identityCard)
    fieldErrors.phone = telefonoError(form.phone)
    if (!form.email.trim()) fieldErrors.email = 'Ingresá un correo.'
    else if (!isEmail(form.email.trim())) fieldErrors.email = 'El correo no es válido. Revisá que tenga el formato nombre@dominio.com.'
    const passwordError = validatePassword(form.password)
    if (passwordError) fieldErrors.password = passwordError
    if (!form.confirmPassword) fieldErrors.confirmPassword = 'Confirmá tu contraseña.'
    else if (form.confirmPassword !== form.password) fieldErrors.confirmPassword = 'Las contraseñas no coinciden.'
    if (!form.residenceArea) fieldErrors.residenceArea = 'Seleccioná una zona.'
    if (Object.values(fieldErrors).some(Boolean)) {
      error.value = 'Revisá los datos marcados en rojo.'
      return false
    }
  }
  if (current === 2) {
    if (!form.profileName.trim()) fieldErrors.profileName = 'Poné un nombre para este perfil, por ejemplo «Vendedor».'
    if (!chosen.value.length) fieldErrors.sectors = 'Elegí al menos un rubro de interés.'
    if (fieldErrors.profileName || fieldErrors.sectors) {
      error.value = 'Completá el nombre del perfil y elegí al menos un rubro.'
      return false
    }
  }
  return true
}

/** Paso con los datos personales: 1 en el registro con contraseña, 2 en el registro con Google. */
const personalStep = () => (googleRegistration.pending ? 2 : 1)

/** Avisa en el mismo paso si el correo o la cédula ya tienen una cuenta. */
async function checkAvailability() {
  busy.value = true
  try {
    const result = await authService.registrationAvailability(form.email.trim(), form.identityCard.trim())
    if (result.emailExists) fieldErrors.email = 'Ya existe una cuenta con este correo. Si es tuya, iniciá sesión.'
    if (result.identityCardExists) fieldErrors.identityCard = 'Ya existe una cuenta con esta cédula. Si es tuya, iniciá sesión con el correo que registraste.'
    if (result.emailExists || result.identityCardExists) {
      error.value = result.emailExists && result.identityCardExists
        ? 'Ya existe una cuenta con este correo y esta cédula. Si es tuya, iniciá sesión.'
        : 'Ya hay una cuenta con uno de estos datos. Revisá el campo marcado en rojo.'
      return false
    }
    return true
  } catch (cause) {
    error.value = userFacingError(cause, 'verificar tus datos')
    return false
  } finally {
    busy.value = false
  }
}

/** Lleva un error del servidor al paso y al campo que corresponde. */
function showServerError(message: string) {
  if (/c[ée]dula/i.test(message)) {
    fieldErrors.identityCard = message
    step.value = personalStep()
  } else if (/correo/i.test(message)) {
    fieldErrors.email = message
    step.value = personalStep()
  } else if (/tel[ée]fono/i.test(message)) {
    fieldErrors.phone = message
    step.value = personalStep()
  }
  error.value = message
}

const acceptedTerms = ref(false)

async function next() {
  if (busy.value || !validateStep(step.value)) return
  if (step.value === personalStep() && !(await checkAvailability())) return
  step.value += 1
}

function previous() {
  clearFeedback()
  if (step.value > (googleRegistration.pending ? 2 : 1)) step.value -= 1
}

async function registerWithGoogle(credential: GoogleCredential) {
  if (busy.value) return
  busy.value = true
  clearFeedback()
  try {
    const result = await authService.googleAuthenticate(credential)
    if (result.status === 'LOGIN') {
      googleRegistration.clear()
      auth.setSession(result.session)
      await router.push({ name: 'postulante-bolsa-empleo' })
    } else if (result.status === 'REGISTER') {
      if (googleRegistration.pending && googleRegistration.pending.email !== result.email) {
        throw new Error('Usá la misma cuenta de Google para continuar este registro.')
      }
      if (!googleRegistration.pending) form.fullName = result.fullName
      googleRegistration.save(result)
      form.email = result.email
      form.password = ''
      form.confirmPassword = ''
      step.value = 2
    } else {
      error.value = 'Este correo ya tiene una cuenta. Entrá desde Iniciar sesión y confirmá tu contraseña para vincular Google.'
    }
  } catch (cause) {
    error.value = userFacingError(cause, 'registrarte con Google')
  } finally {
    busy.value = false
  }
}

function cancelGoogleRegistration() {
  clearFeedback()
  googleRegistration.clear()
  form.email = ''
  step.value = 1
}

function onCvFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const problem = cvFileError(file)
  error.value = problem
  if (problem) return
  cvFiles.value = [file]
}

function removeCvFile(index: number) {
  cvFiles.value = cvFiles.value.filter((_, currentIndex) => currentIndex !== index)
}

function clearCvFiles() {
  cvFiles.value = []
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function logApiFailure(scope: string, error: unknown, context: Record<string, unknown> = {}) {
  if (error instanceof ApiRequestError) {
    const payload = {
      status: error.status,
      path: error.path,
      payload: error.payload,
      message: error.message,
      context,
    }
    console.error(`[${scope}] API error ${JSON.stringify(payload)}`)
    return
  }
  console.error(`[${scope}] error ${JSON.stringify({ message: error instanceof Error ? error.message : String(error), context })}`)
}

async function uploadCvWithRetry(file: File, resumen: string, authToken: string) {
  try {
    await postulanteService.uploadCv(file, resumen, authToken)
    return
  } catch (firstError) {
    logApiFailure('register-upload-first-attempt', firstError, {
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      hasAuthToken: Boolean(authToken),
      authTokenLength: authToken.length,
    })
    const message = firstError instanceof Error ? firstError.message : ''
    const isForbidden = /403|forbidden/i.test(message)
    if (!isForbidden) {
      throw firstError
    }

    // En producción vimos 403 esporádico inmediatamente luego de registrar; reintentamos una vez.
    await wait(900)
    try {
      await postulanteService.uploadCv(file, resumen, authToken)
    } catch (retryError) {
      logApiFailure('register-upload-retry', retryError, {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        hasAuthToken: Boolean(authToken),
        authTokenLength: authToken.length,
      })
      throw retryError
    }
  }
}

async function complete() {
  if (googleRegistration.pending && !validateStep(2)) {
    step.value = 2
    return
  }
  busy.value = true
  clearFeedback()
  try {
    if (cvMode.value === 'manual' && !hasManualContent()) {
      error.value = 'Completa al menos una sección del CV manual (resumen, experiencia, formación, habilidades, idiomas o referencias).'
      return
    }
    const manualSummary = cvMode.value === 'manual' ? manualProfileSummary() : null
    if (!acceptedTerms.value) {
      error.value = 'Para crear la cuenta tenés que aceptar los términos y condiciones.'
      return
    }
    const payload = {
      ...form,
      ...(manualSummary ?? {}),
      sectors: chosen.value,
      acceptedTerms: true,
    }
    const session = googleRegistration.pending
      ? await authService.googleRegister({
        registrationToken: googleRegistration.pending.registrationToken,
        fullName: payload.fullName,
        identityCard: payload.identityCard,
        phone: payload.phone,
        residenceArea: payload.residenceArea,
        profileName: payload.profileName,
        sectors: payload.sectors,
        availability: payload.availability,
        hasVehicle: payload.hasVehicle,
        latestJob: payload.latestJob,
        experienceDescription: payload.experienceDescription,
        acceptedTerms: true,
      })
      : await authService.registerApplicant(payload)
    auth.setSession(session)
    googleRegistration.clear()

    // Intento no bloqueante: si falla, el postulante podrá cargar CV luego en Mis Perfiles.
    // La cuenta ya existe: si falla la generación del PDF no se debe bloquear el alta (reintentar daría 409).
    let cvSaved = true
    let generatedManualCv: File | null = null
    if (cvMode.value === 'manual') {
      try {
        generatedManualCv = buildManualCvFile()
      } catch (pdfError) {
        cvSaved = false
        logApiFailure('register-manual-cv', pdfError, { email: form.email })
      }
    }
    const filesToUpload = cvMode.value === 'upload' ? cvFiles.value : generatedManualCv ? [generatedManualCv] : []

    if (filesToUpload.length) {
      for (const file of filesToUpload) {
        try {
          await uploadCvWithRetry(file, manualSummary?.experienceDescription || form.experienceDescription, session.token)
        } catch (uploadError) {
          cvSaved = false
          logApiFailure('register-upload-final', uploadError, {
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            hasAuthToken: Boolean(session.token),
            authTokenLength: session.token.length,
          })
        }
      }
    }

    success.value = 'Tu cuenta de postulante se creó correctamente.'
    if (!cvSaved) {
      cvWarning.value = 'Pero el CV no se pudo guardar. Subilo desde «Mis Perfiles Profesionales», con Editar en tu perfil.'
    }
    registered.value = true
  } catch (exception) {
    logApiFailure('register-submit', exception, {
      email: form.email,
      sectors: chosen.value,
      withFiles: cvFiles.value.length,
      hasStoreToken: Boolean(auth.token),
      storeTokenLength: auth.token?.length ?? 0,
    })
    // Duplicados (409) y datos inválidos (400) traen un mensaje claro del servidor: se muestra en su campo.
    if (exception instanceof ApiRequestError && (exception.status === 409 || exception.status === 400) && exception.message.trim()) {
      showServerError(exception.message.trim())
    } else {
      error.value = userFacingError(exception, 'completar el registro')
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="registration">
    <header class="registration__header">
      <RouterLink class="registration__brand" to="/" aria-label="Volver al acceso">
        <BrandLogo class="registration__logo" variant="white" />
      </RouterLink>
      <span class="registration__divider" aria-hidden="true"></span>
      <h1 class="registration__header-title">{{ registered ? 'Registro completado' : 'Registro de Postulante' }}</h1>
      <WizardStepper v-if="!registered" :steps="wizardSteps" :current="step" />
    </header>

    <nav v-if="!registered" class="registration__toolbar" aria-label="Salir del registro">
      <RouterLink class="registration__back" :to="{ name: 'access' }">
        <ArrowLeft class="registration__back-icon" :size="16" aria-hidden="true" /> Volver al inicio
      </RouterLink>
    </nav>

    <section v-if="registered" class="registration-card registration-success" aria-labelledby="register-done-title">
      <span class="registration-success__icon" aria-hidden="true"><Check :size="26" /></span>
      <h2 id="register-done-title" ref="stepHeading" class="registration-card__heading registration-success__heading" tabindex="-1">Registro completado</h2>
      <p class="registration-success__text">Tu ficha de postulante ya está lista. Podés entrar a la plataforma o volver al inicio de sesión.</p>
      <AppAlert class="registration-card__alert" tone="success">{{ success }}</AppAlert>
      <AppAlert v-if="cvWarning" class="registration-card__alert" tone="warning">{{ cvWarning }}</AppAlert>
      <div class="registration-success__actions">
        <AppButton v-if="cvWarning" class="registration-success__actions-app-button" type="button" @click="router.push({ name: 'postulante-mis-perfiles' })">
          Subir mi CV
        </AppButton>
        <AppButton class="registration-success__actions-app-button" :variant="cvWarning ? 'secondary' : 'primary'" type="button" @click="router.push({ name: 'postulante-bolsa-empleo' })">
          Ir a ofertas de empleo
          <ArrowRight :size="16" aria-hidden="true" />
        </AppButton>
        <AppButton class="registration-success__actions-app-button" variant="secondary" type="button" @click="router.push({ name: 'postulante-mi-perfil' })">
          Configurar mi perfil
        </AppButton>
        <AppButton class="registration-success__actions-app-button" variant="ghost" type="button" @click="auth.logout(); router.push({ name: 'access' })">
          Volver al inicio de sesión
        </AppButton>
      </div>
    </section>

    <form v-else class="registration-card" @submit.prevent="step < 3 ? next() : complete()">
      <section v-if="step === 1" class="registration-card__step" aria-labelledby="step-personal">
        <h2 id="step-personal" ref="stepHeading" class="registration-card__heading" tabindex="-1"><span class="registration-card__step-icon" aria-hidden="true"><UserRound :size="24" /></span> Datos Personales</h2>
        <p class="registration-card__step-text">Completa la información básica para dar de alta tu ficha de postulante.</p>
        <GoogleSignInButton text="signup_with" :disabled="busy" @credential="registerWithGoogle" />
        <div class="form-grid">
          <AppField id="fullName" label="Nombre completo" required wide :error="fieldErrors.fullName">
            <input id="fullName" v-model="form.fullName" class="app-field__input" placeholder="Ingresa tu nombre y apellido" autocomplete="name" :aria-invalid="Boolean(fieldErrors.fullName)">
          </AppField>
          <AppField id="identityCard" label="Cédula de Identidad" required :error="fieldErrors.identityCard">
            <input id="identityCard" v-model="form.identityCard" class="app-field__input" placeholder="Ej: 4.876.543-2" :aria-invalid="Boolean(fieldErrors.identityCard)">
          </AppField>
          <AppField id="phone" label="Teléfono / Celular" required :error="fieldErrors.phone">
            <input id="phone" v-model="form.phone" class="app-field__input" placeholder="Ej: 099 123 456" autocomplete="tel" :aria-invalid="Boolean(fieldErrors.phone)">
          </AppField>
          <AppField id="email" label="Gmail / Correo electrónico" required wide :error="fieldErrors.email">
            <input id="email" v-model="form.email" class="app-field__input" type="email" placeholder="usuario@gmail.com" autocomplete="email" :aria-invalid="Boolean(fieldErrors.email)">
          </AppField>
          <AppField id="password" label="Escribe una contraseña" required :error="fieldErrors.password">
            <PasswordInput id="password" v-model="form.password" input-class="app-field__input" placeholder="Mínimo 8 caracteres" autocomplete="new-password" />
          </AppField>
          <AppField id="confirmPassword" label="Confirmar contraseña" required :error="fieldErrors.confirmPassword">
            <PasswordInput id="confirmPassword" v-model="form.confirmPassword" input-class="app-field__input" placeholder="Repite tu contraseña" autocomplete="new-password" />
          </AppField>
          <AppField id="residenceArea" label="Zona de residencia" required wide :error="fieldErrors.residenceArea">
            <select id="residenceArea" v-model="form.residenceArea" class="app-field__select">
              <option v-for="area in residenceAreas" :key="area" :value="area">{{ area }}</option>
            </select>
          </AppField>
        </div>
      </section>

      <section v-else-if="step === 2" class="registration-card__step" aria-labelledby="step-profile">
        <h2 id="step-profile" ref="stepHeading" class="registration-card__heading" tabindex="-1"><span class="registration-card__step-icon" aria-hidden="true"><BriefcaseBusiness :size="24" /></span> Primer Perfil Laboral</h2>
        <p class="registration-card__step-text">Configura las bases de tu primera postulación activa.</p>
        <section v-if="googleRegistration.pending" class="registration-google">
          <AppAlert class="registration-card__alert" tone="info">Google completó tu nombre, correo y foto. Completá los datos restantes para continuar. No necesitás crear una contraseña.</AppAlert>
          <ProfileAvatar class="registration-google__avatar" :src="googleRegistration.pending.fotoUrl" :initials="form.fullName.slice(0, 1).toUpperCase()" />
          <div class="form-grid">
            <AppField id="google-fullName" label="Nombre completo" required wide :error="fieldErrors.fullName">
              <input id="google-fullName" v-model="form.fullName" class="app-field__input" maxlength="160" autocomplete="name">
            </AppField>
            <AppField id="google-email" label="Correo de Google" wide :error="fieldErrors.email">
              <input id="google-email" class="app-field__input" :value="form.email" type="email" readonly>
            </AppField>
            <AppField id="google-identityCard" label="Cédula de Identidad" required :error="fieldErrors.identityCard">
              <input id="google-identityCard" v-model="form.identityCard" class="app-field__input" maxlength="30">
            </AppField>
            <AppField id="google-phone" label="Teléfono / Celular" required :error="fieldErrors.phone">
              <input id="google-phone" v-model="form.phone" class="app-field__input" maxlength="40" autocomplete="tel">
            </AppField>
            <AppField id="google-residenceArea" label="Zona de residencia" required wide :error="fieldErrors.residenceArea">
              <select id="google-residenceArea" v-model="form.residenceArea" class="app-field__select">
                <option v-for="area in residenceAreas" :key="area" :value="area">{{ area }}</option>
              </select>
            </AppField>
          </div>
          <details
            class="registration-google__reauth"
            :class="{ 'registration-google__reauth--open': reauthOpen }"
            :open="reauthOpen"
            @toggle="reauthOpen = ($event.target as HTMLDetailsElement).open"
          >
            <summary class="registration-google__reauth-summary">
              <ChevronDown
                class="registration-google__reauth-icon"
                :class="{ 'registration-google__reauth-icon--open': reauthOpen }"
                :size="18"
                aria-hidden="true"
              />
              Volver a autenticarme con Google si venció el registro
            </summary>
            <div v-if="reauthOpen" class="registration-google__reauth-body">
              <GoogleSignInButton text="signup_with" :disabled="busy" @credential="registerWithGoogle" />
            </div>
          </details>
          <AppButton class="registration-google__cancel" variant="secondary" :disabled="busy" @click="cancelGoogleRegistration">
            Usar otro correo o registrarme con contraseña
          </AppButton>
        </section>
        <aside class="registration-card__notice">
          <Lightbulb class="registration-card__notice-icon" :size="17" aria-hidden="true" />
          <div>
            <b class="registration-card__notice-title">Puedes tener varios perfiles laborales</b><br>
            Después podrás crear perfiles adicionales para distintos rubros.
          </div>
        </aside>
        <AppField id="profileName" label="Nombre de este perfil" required :error="fieldErrors.profileName">
          <input id="profileName" v-model="form.profileName" class="app-field__input" placeholder="Ej: Perfil Administración" :aria-invalid="Boolean(fieldErrors.profileName)">
        </AppField>
        <fieldset class="sector-picker sector-picker--select">
          <legend class="sector-picker__legend">Rubros de interés (máx. 4)</legend>
          <label class="sector-picker__select-wrap">
            <span class="visually-hidden">Agregar rubro</span>
            <select
              class="sector-picker__select"
              :disabled="chosen.length >= 4"
              @change="onSectorSelect(($event.target as HTMLSelectElement))"
            >
              <option value="">Seleccionar rubro...</option>
              <option
                v-for="sector in sectors.filter((item) => !chosen.includes(item))"
                :key="sector"
                :value="sector"
              >
                {{ sector }}
              </option>
            </select>
          </label>
          <div v-if="chosen.length" class="sector-picker__selected">
            <button
              v-for="sector in chosen"
              :key="sector"
              type="button"
              class="sector-picker__chip sector-picker__chip--selected"
              @click="toggle(sector)"
            >
              {{ sector }} ×
            </button>
          </div>
          <small class="sector-picker__hint">Elegí hasta 4 rubros desde el desplegable. Tocá uno seleccionado para quitarlo.</small>
          <p v-if="fieldErrors.sectors" class="sector-picker__error" role="alert">{{ fieldErrors.sectors }}</p>
        </fieldset>
        <fieldset class="availability">
          <legend class="availability__legend">Disponibilidad horaria</legend>
          <button
            type="button"
            class="availability__choice"
            :class="{ 'availability__choice--selected': form.availability === 'FULL_TIME' }"
            :aria-pressed="form.availability === 'FULL_TIME'"
            @click="form.availability = 'FULL_TIME'"
          >
            <span class="availability__choice-title">Full-time</span>
            <small class="availability__choice-note">Más de 30 horas semanales</small>
          </button>
          <button
            type="button"
            class="availability__choice"
            :class="{ 'availability__choice--selected': form.availability === 'PART_TIME' }"
            :aria-pressed="form.availability === 'PART_TIME'"
            @click="form.availability = 'PART_TIME'"
          >
            <span class="availability__choice-title">Part-time</span>
            <small class="availability__choice-note">Menos de 30 horas semanales</small>
          </button>
        </fieldset>
        <label class="registration-card__check">
          <input v-model="form.hasVehicle" class="registration-card__check-input" type="checkbox"> Tengo vehículo propio habilitado
        </label>
      </section>

      <section v-else class="registration-card__step" aria-labelledby="step-cv">
        <h2 id="step-cv" ref="stepHeading" class="registration-card__heading" tabindex="-1"><span class="registration-card__step-icon" aria-hidden="true"><FileText :size="24" /></span> Curriculum Vitae</h2>
        <p class="registration-card__step-text">Elige una modalidad: adjunta un PDF existente o crea uno nuevo con tu información.</p>
        <div class="cv-mode-actions" aria-label="Modalidad de curriculum">
          <button type="button" class="cv-mode-actions__button" :class="{ 'cv-mode-actions__button--active': cvMode === 'upload' }" :aria-pressed="cvMode === 'upload'" @click="selectCvMode('upload')">
            <Paperclip class="cv-mode-actions__icon" :size="17" aria-hidden="true" /> Adjuntar CV
          </button>
          <button type="button" class="cv-mode-actions__button" :class="{ 'cv-mode-actions__button--active': cvMode === 'manual' }" :aria-pressed="cvMode === 'manual'" @click="selectCvMode('manual')">
            <Wrench class="cv-mode-actions__icon" :size="17" aria-hidden="true" /> Crear CV manualmente
          </button>
        </div>

        <section v-if="cvMode === 'upload'" class="cv-option-panel" aria-labelledby="attach-cv-title">
          <h3 id="attach-cv-title" class="cv-option-panel__subheading"><Paperclip :size="18" aria-hidden="true" /> Adjuntar archivo de CV</h3>
          <div class="upload-placeholder cv-option-panel__upload-placeholder">
            <div class="upload-placeholder__box"><small class="upload-placeholder__note">Un único CV por perfil, en formato PDF de hasta 10 MB.</small></div>
            <label class="upload-placeholder__action" for="cv-file-input">Elegir CV</label>
            <input id="cv-file-input" class="upload-placeholder__input" type="file" accept=".pdf,application/pdf" @change="onCvFileChange">
          </div>
          <div v-if="cvFiles.length" class="upload-files">
            <div class="upload-files__header">
              <strong>Archivos seleccionados ({{ cvFiles.length }})</strong>
              <button type="button" class="upload-files__clear" @click="clearCvFiles">Quitar todos</button>
            </div>
            <ul class="upload-files__list">
              <li v-for="(file, index) in cvFiles" :key="`${file.name}-${index}`" class="upload-files__item">
                <span class="upload-files__name">{{ file.name }}</span>
                <button type="button" class="upload-files__remove" @click="removeCvFile(index)">Quitar</button>
              </li>
            </ul>
          </div>
        </section>

        <section v-else-if="cvMode === 'manual'" class="experience-form" aria-labelledby="manual-cv-title">
          <h3 id="manual-cv-title" class="experience-form__subheading"><BriefcaseBusiness :size="18" aria-hidden="true" /> Crear CV manualmente</h3>
          <p class="experience-form__intro">Al completar el registro se generará un PDF y se guardará como el único CV de este perfil.</p>
          <section class="manual-cv-section manual-cv-section--summary">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--summary" aria-hidden="true"><UserRound :size="20" /></span> Perfil profesional</h4>
            </div>
            <AppField id="manualSummary" label="Resumen profesional">
              <textarea id="manualSummary" v-model="manualCv.summary" class="app-field__textarea manual-cv-section__textarea" placeholder="Resume tu experiencia, fortalezas y objetivo laboral..."></textarea>
            </AppField>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon" aria-hidden="true"><BriefcaseBusiness :size="20" /></span> Experiencia laboral</h4>
              <button class="manual-cv-section__heading-button" type="button" @click="addExperience"><Plus :size="14" aria-hidden="true" /> Agregar experiencia</button>
            </div>
            <article v-for="(experience, index) in manualCv.experiences" :key="index" class="manual-cv-entry">
              <div class="manual-cv-entry__grid">
                <label class="manual-cv-entry__grid-label">Cargo<input v-model="experience.role" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: Auxiliar administrativo"></label>
                <label class="manual-cv-entry__grid-label">Empresa<input v-model="experience.company" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: Empresa Ejemplo"></label>
                <label class="manual-cv-entry__grid-label">Desde<input v-model="experience.startDate" class="manual-cv-entry__input manual-cv-section__input" type="month"></label>
                <label class="manual-cv-entry__grid-label">Hasta<input v-model="experience.endDate" class="manual-cv-entry__input manual-cv-section__input" type="month" :disabled="experience.current"></label>
              </div>
              <label class="manual-cv-entry__check manual-cv-entry__label"><input v-model="experience.current" class="manual-cv-entry__check-input manual-cv-entry__input manual-cv-section__input" type="checkbox"> Trabajo actual</label>
              <label class="manual-cv-entry__label">Responsabilidades y logros<textarea v-model="experience.description" class="manual-cv-entry__textarea manual-cv-section__textarea" placeholder="Describe tareas, herramientas usadas y logros..."></textarea></label>
              <button v-if="manualCv.experiences.length > 1" type="button" class="manual-cv-entry__remove" @click="removeExperience(index)"><Trash2 :size="13" /> Quitar</button>
            </article>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--education" aria-hidden="true"><GraduationCap :size="20" /></span> Formación académica</h4>
              <button class="manual-cv-section__heading-button" type="button" @click="addEducation"><Plus :size="14" aria-hidden="true" /> Agregar formación</button>
            </div>
            <article v-for="(education, index) in manualCv.education" :key="index" class="manual-cv-entry">
              <div class="manual-cv-entry__grid">
                <label class="manual-cv-entry__grid-label">Institución<input v-model="education.institution" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: UTU"></label>
                <label class="manual-cv-entry__grid-label">Título o carrera<input v-model="education.degree" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: Técnico en administración"></label>
                <label class="manual-cv-entry__grid-label">Nivel<select v-model="education.level" class="manual-cv-entry__select manual-cv-section__select"><option value="">Seleccionar</option><option>Secundaria</option><option>Técnico</option><option>Terciario</option><option>Universitario</option><option>Curso</option></select></label>
                <label class="manual-cv-entry__grid-label">Desde<input v-model="education.startYear" class="manual-cv-entry__input manual-cv-section__input" type="month"></label>
                <label class="manual-cv-entry__grid-label">Hasta<input v-model="education.endYear" class="manual-cv-entry__input manual-cv-section__input" type="month"></label>
              </div>
              <button v-if="manualCv.education.length > 1" type="button" class="manual-cv-entry__remove" @click="removeEducation(index)"><Trash2 :size="13" /> Quitar</button>
            </article>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--skills" aria-hidden="true"><Wrench :size="20" /></span> Competencias</h4>
              <button v-if="!manualCv.showCompetencies" class="manual-cv-section__heading-button" type="button" @click="manualCv.showCompetencies = true"><Plus :size="14" aria-hidden="true" /> Agregar competencias</button>
            </div>
            <template v-if="manualCv.showCompetencies">
              <label class="manual-cv-section__label">Habilidades técnicas<textarea v-model="manualCv.technicalSkills" class="manual-cv-section__textarea" placeholder="Ej: Excel, facturación, caja, atención al cliente, AutoCAD..."></textarea></label>
              <label class="manual-cv-section__label">Cursos y certificaciones<textarea v-model="manualCv.certifications" class="manual-cv-section__textarea" placeholder="Indica cursos, certificaciones o capacitaciones relevantes..."></textarea></label>
            </template>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--languages" aria-hidden="true"><Languages :size="20" /></span> Idiomas</h4>
              <button class="manual-cv-section__heading-button" type="button" @click="addLanguage"><Plus :size="14" aria-hidden="true" /> Agregar idioma</button>
            </div>
            <div v-for="(language, index) in manualCv.languages" :key="index" class="manual-cv-language">
              <label class="manual-cv-language__label">Idioma<input v-model="language.name" class="manual-cv-section__input" placeholder="Ej: Inglés"></label>
              <label class="manual-cv-language__label">Nivel<select v-model="language.level" class="manual-cv-section__select"><option value="">Seleccionar</option><option>Básico</option><option>Intermedio</option><option>Avanzado</option><option>Nativo</option></select></label>
              <button v-if="manualCv.languages.length > 1" class="manual-cv-language__button" type="button" aria-label="Quitar idioma" @click="removeLanguage(index)"><Trash2 :size="14" /></button>
            </div>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--work-references" aria-hidden="true"><BadgeCheck :size="20" /></span> Referencias laborales</h4>
              <button class="manual-cv-section__heading-button" type="button" @click="addWorkReference"><Plus :size="14" aria-hidden="true" /> Agregar referencia</button>
            </div>
            <article v-for="(reference, index) in manualCv.workReferences" :key="index" class="manual-cv-entry">
              <div class="manual-cv-entry__grid">
                <label class="manual-cv-entry__grid-label">Nombre<input v-model="reference.name" class="manual-cv-entry__input manual-cv-section__input" placeholder="Nombre completo"></label>
                <label class="manual-cv-entry__grid-label">Cargo<input v-model="reference.role" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: Supervisor"></label>
                <label class="manual-cv-entry__grid-label">Empresa<input v-model="reference.company" class="manual-cv-entry__input manual-cv-section__input" placeholder="Empresa"></label>
                <label class="manual-cv-entry__grid-label">Teléfono<input v-model="reference.phone" class="manual-cv-entry__input manual-cv-section__input" type="tel" placeholder="099 123 456"></label>
              </div>
              <label class="manual-cv-entry__label">Correo electrónico<input v-model="reference.email" class="manual-cv-entry__input manual-cv-section__input" type="email" placeholder="referencia@correo.com"></label>
              <button type="button" class="manual-cv-entry__remove" @click="removeWorkReference(index)"><Trash2 :size="13" /> Quitar</button>
            </article>
          </section>

          <section class="manual-cv-section">
            <div class="manual-cv-section__heading">
              <h4 class="manual-cv-section__minor-heading"><span class="manual-cv-section__icon manual-cv-section__icon--personal-references" aria-hidden="true"><UsersRound :size="20" /></span> Referencias personales</h4>
              <button class="manual-cv-section__heading-button" type="button" @click="addPersonalReference"><Plus :size="14" aria-hidden="true" /> Agregar referencia</button>
            </div>
            <article v-for="(reference, index) in manualCv.personalReferences" :key="index" class="manual-cv-entry">
              <div class="manual-cv-entry__grid">
                <label class="manual-cv-entry__grid-label">Nombre<input v-model="reference.name" class="manual-cv-entry__input manual-cv-section__input" placeholder="Nombre completo"></label>
                <label class="manual-cv-entry__grid-label">Relación o profesión<input v-model="reference.role" class="manual-cv-entry__input manual-cv-section__input" placeholder="Ej: Excompañero/a"></label>
                <label class="manual-cv-entry__grid-label">Teléfono<input v-model="reference.phone" class="manual-cv-entry__input manual-cv-section__input" type="tel" placeholder="099 123 456"></label>
                <label class="manual-cv-entry__grid-label">Correo electrónico<input v-model="reference.email" class="manual-cv-entry__input manual-cv-section__input" type="email" placeholder="referencia@correo.com"></label>
              </div>
              <button type="button" class="manual-cv-entry__remove" @click="removePersonalReference(index)"><Trash2 :size="13" /> Quitar</button>
            </article>
          </section>
        </section>
      </section>

      <AppAlert v-if="error" class="registration-card__alert">{{ error }}</AppAlert>

      <label v-if="step === 3 && !registered" class="registration-terms">
        <input v-model="acceptedTerms" class="registration-terms__input" type="checkbox">
        <span class="registration-terms__text">Acepto los <RouterLink class="registration-terms__link" to="/terminos" target="_blank">términos y condiciones</RouterLink> del CCISJ.</span>
      </label>

      <footer class="registration-card__actions">
        <AppButton v-if="step > (googleRegistration.pending ? 2 : 1)" class="registration-card__actions-app-button" variant="secondary" @click="previous">
          <ArrowLeft :size="14" aria-hidden="true" /> Anterior
        </AppButton>
        <span v-else></span>
        <AppButton v-if="step < 3" class="registration-card__actions-app-button" type="submit" :loading="busy">
          Continuar <ArrowRight :size="15" aria-hidden="true" />
        </AppButton>
        <AppButton v-else class="registration-card__actions-app-button" type="submit" :loading="busy">
          {{ busy ? 'Registrando...' : 'Completar Registro' }}
          <Check :size="15" aria-hidden="true" />
        </AppButton>
      </footer>
    </form>
  </main>
</template>

<style scoped>
@layer blocks {
  .registration__toolbar { width: min(calc(100% - 48px), 900px); margin: 24px auto -12px; }
  .registration__back { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px 6px 8px; border-radius: 999px; color: var(--t-fgv-brand); font-size: var(--text-sm); font-weight: 600; text-decoration: none; transition: background-color .15s ease, color .15s ease; }
  .registration__back:hover { background: var(--color-brand-soft); color: var(--t-fgv-brand); }
  .registration__back:focus-visible { outline: 2px solid var(--color-brand); outline-offset: 2px; }
  .registration__back-icon { flex: none; }
  .registration-google__reauth { border: 1px solid var(--color-border); border-radius: 11px; background: var(--color-surface); }
  .registration-google__reauth--open { border-color: var(--color-brand); }
  .registration-google__reauth-summary { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-radius: 11px; color: var(--t-fgv-brand); font-size: var(--text-sm); font-weight: 600; list-style: none; cursor: pointer; user-select: none; }
  .registration-google__reauth-summary::-webkit-details-marker { display: none; }
  .registration-google__reauth-summary::marker { content: ''; }
  .registration-google__reauth-summary:hover { background: var(--color-brand-soft); }
  .registration-google__reauth-summary:focus-visible { outline: 2px solid var(--color-brand); outline-offset: 2px; }
  .registration-google__reauth-icon { flex: none; transition: transform .2s ease; }
  .registration-google__reauth-icon--open { transform: rotate(180deg); }
  .registration-google__reauth-body { padding: 0 14px 4px; }
  .registration-google__cancel { width: 100%; }

  /* Mismo ancho que la tarjeta del formulario en tablet/móvil (ver responsive.css, max-width: 980px). */
  @media (max-width: 980px) {
    .registration__toolbar { width: calc(100% - 24px); margin: 18px auto -10px; }
  }
  .registration-google { display: grid; gap: 16px; margin-bottom: 24px; }
  .registration-google__avatar { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: var(--t-bg-e8f5ee); color: var(--t-fg-087b48); }
  .registration-terms { display: flex; gap: 10px; align-items: flex-start; margin: 16px 0 0; color: var(--t-fg-445249); font-size: 0.95rem; }
  .registration-terms__input { flex: none; width: 18px; height: 18px; margin: 2px 0 0; accent-color: var(--t-fg-08775f); }
  .registration-terms__text { margin: 0; }
  .registration-terms__link { color: var(--t-fg-08775f); }
  .registration-terms__link:hover { text-decoration: underline; }
}
</style>

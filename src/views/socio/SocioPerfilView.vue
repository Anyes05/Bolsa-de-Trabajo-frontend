<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Camera, Mail } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import PasswordInput from '../../components/PasswordInput.vue'
import SocioShell from '../../components/socio/SocioShell.vue'
import { authService } from '../../services/authService'
import { socioIdentificadorLabel } from '../../services/socioService'
import { localidadesConActual } from '../../data/localidades'
import { socioPerfilService } from '../../services/socioPerfilService'
import type { RubroOption, SocioRecord } from '../../services/types'
import { isValidPassword, PASSWORD_HINT } from '../../utils/password'
import { telefonoError } from '../../utils/registrationFormat'
import { useAuthStore } from '../../stores/auth'
import { userFacingError } from '../../utils/userMessage'

const auth = useAuthStore()
const router = useRouter()

const socio = ref<SocioRecord | null>(null)
const rubros = ref<RubroOption[]>([])
const busy = ref(false)
const saving = ref(false)
const passwordBusy = ref(false)
const error = ref('')
const savedHint = ref('')
const passwordHint = ref('')
const passwordError = ref('')
const photoError = ref('')
const photoMessage = ref('')
const phoneError = ref('')
const uploadingPhoto = ref(false)
const mailBusy = ref(false)
const mailHint = ref('')
const mailError = ref('')
const silenciarCorreos = ref(false)

const form = reactive({
  razonSocial: '',
  telefono: '',
  emailContacto: '',
  calle: '',
  numero: '',
  localidad: '',
  rubroId: '',
  fechaAniversario: '',
})

const password = reactive({
  current: '',
  next: '',
  repeat: '',
})

const displayName = computed(() => socio.value?.razonSocial || auth.fullName || 'Socio')
const initials = computed(() => (
  displayName.value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'S'
))
const localidadOptions = computed(() => localidadesConActual(form.localidad))
/** CS17: un rubro desactivado ya no se puede elegir, pero el socio que lo tiene lo conserva al guardar. */
const rubroOptions = computed(() => {
  const actual = socio.value
  if (actual?.rubroId == null || rubros.value.some((rubro) => rubro.id === actual.rubroId)) return rubros.value
  return [...rubros.value, { id: actual.rubroId, nombreRubro: `${actual.nombreRubro} (inactivo)` }]
})
const emailCuenta = computed(() => socio.value?.emailUsuario || auth.email || '')
const identificador = computed(() => (socio.value ? socioIdentificadorLabel(socio.value) : '—'))

const passwordsMatch = computed(() => password.next === password.repeat)
const canUpdatePassword = computed(() => (
  password.current.length > 0
  && isValidPassword(password.next)
  && passwordsMatch.value
))

onMounted(load)

async function load() {
  busy.value = true
  error.value = ''
  try {
    const [perfil, catalog] = await Promise.all([
      socioPerfilService.get(),
      socioPerfilService.listRubros(),
    ])
    applyPerfil(perfil)
    rubros.value = catalog
    auth.setFullName(perfil.razonSocial)
  } catch (exception) {
    error.value = userFacingError(exception, 'cargar el perfil')
  } finally {
    busy.value = false
  }
}

function applyPerfil(perfil: SocioRecord) {
  socio.value = perfil
  form.razonSocial = perfil.razonSocial ?? ''
  form.telefono = perfil.telefono ?? ''
  form.emailContacto = perfil.emailContacto ?? ''
  form.calle = perfil.calle ?? ''
  form.numero = perfil.numero ?? ''
  form.localidad = perfil.localidad ?? ''
  form.rubroId = perfil.rubroId != null ? String(perfil.rubroId) : ''
  form.fechaAniversario = perfil.fechaAniversario?.slice(0, 10) ?? ''
  silenciarCorreos.value = perfil.silenciarCorreos === true
}

function emptyToNull(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

async function saveProfile() {
  // Mismo formato que en el registro; el servidor aplica la misma regla.
  phoneError.value = telefonoError(form.telefono)
  if (!form.rubroId) {
    error.value = 'Selecciona un rubro.'
    return
  }
  error.value = ''
  savedHint.value = ''
  if (phoneError.value) return
  saving.value = true
  try {
    const updated = await socioPerfilService.update({
      razonSocial: form.razonSocial.trim(),
      telefono: emptyToNull(form.telefono),
      emailContacto: emptyToNull(form.emailContacto),
      calle: form.calle.trim(),
      numero: emptyToNull(form.numero),
      localidad: form.localidad.trim(),
      rubroId: Number(form.rubroId),
      fechaAniversario: emptyToNull(form.fechaAniversario),
    })
    applyPerfil(updated)
    auth.setFullName(updated.razonSocial)
    savedHint.value = 'Los cambios se guardaron correctamente.'
  } catch (exception) {
    error.value = userFacingError(exception, 'guardar el perfil')
  } finally {
    saving.value = false
  }
}

async function toggleSilenciarCorreos() {
  const next = !silenciarCorreos.value
  mailBusy.value = true
  mailError.value = ''
  mailHint.value = ''
  try {
    const updated = await socioPerfilService.updateCorreos(next)
    applyPerfil(updated)
    mailHint.value = next
      ? 'No te enviaremos más comunicados ni saludos de aniversario por correo.'
      : 'Volviste a activar los correos de comunicados y aniversarios.'
  } catch (exception) {
    mailError.value = userFacingError(exception, 'actualizar la preferencia de correos')
  } finally {
    mailBusy.value = false
  }
}

async function updatePassword() {
  if (!canUpdatePassword.value) {
    passwordError.value = `Completa la clave actual y una nueva válida. ${PASSWORD_HINT}`
    return
  }
  passwordBusy.value = true
  passwordError.value = ''
  passwordHint.value = ''
  try {
    const session = await authService.changePassword({
      currentPassword: password.current,
      newPassword: password.next,
    })
    auth.setSession(session)
    password.current = ''
    password.next = ''
    password.repeat = ''
    passwordHint.value = 'La contraseña se actualizó correctamente.'
  } catch (exception) {
    passwordError.value = userFacingError(exception, 'actualizar la contraseña')
  } finally {
    passwordBusy.value = false
  }
}

async function onPhotoChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  photoError.value = ''
  photoMessage.value = ''
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    photoError.value = 'Elige una imagen (JPG, PNG o WEBP).'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    photoError.value = 'La imagen debe pesar hasta 5 MB.'
    return
  }
  uploadingPhoto.value = true
  try {
    await auth.uploadPhoto(file)
    photoMessage.value = 'Tu foto de perfil se actualizó correctamente.'
  } catch (cause) {
    photoError.value = userFacingError(cause, 'actualizar la foto de perfil')
  } finally {
    uploadingPhoto.value = false
  }
}

async function removePhoto() {
  uploadingPhoto.value = true
  photoError.value = ''
  photoMessage.value = ''
  try {
    await auth.removePhoto()
    photoMessage.value = 'Tu foto de perfil se eliminó correctamente.'
  } catch (cause) {
    photoError.value = userFacingError(cause, 'quitar la foto de perfil')
  } finally {
    uploadingPhoto.value = false
  }
}

function logout() {
  auth.logout()
  router.push({ name: 'access' })
}
</script>

<template>
  <SocioShell
    active-nav="perfil"
    title="Mi Perfil"
    subtitle="Edita tus datos de contacto y de la firma"
    :company-name="displayName"
    :company-initials="initials"
    :company-role="auth.isDirectivo ? 'SOCIO DIRECTIVO' : 'SOCIO'"
  >
    <div class="socio-profile">
      <AppAlert v-if="error">{{ error }}</AppAlert>
      <p v-if="busy" class="loading-indicator socio-profile__hint" role="status">Cargando perfil...</p>

      <template v-else-if="socio">
        <section class="socio-profile__identity">
          <div class="socio-profile__photo">
            <label class="socio-profile__avatar">
              <img v-if="auth.photoUrl" class="socio-profile__avatar-image" :src="auth.photoUrl" alt="Foto de perfil">
              <template v-else>{{ initials }}</template>
              <input type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden" :disabled="uploadingPhoto" @change="onPhotoChange">
              <span class="socio-profile__camera" aria-hidden="true">
                <Camera :size="14" />
              </span>
            </label>
            <div class="socio-profile__photo-actions">
              <label class="socio-profile__photo-button" :class="{ 'loading-indicator': uploadingPhoto }">
                {{ uploadingPhoto ? 'Actualizando foto...' : 'Cambiar foto' }}
                <input type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden" :disabled="uploadingPhoto" @change="onPhotoChange">
              </label>
              <button v-if="auth.photoUrl" type="button" class="socio-profile__photo-clear" :disabled="uploadingPhoto" @click="removePhoto">
                Quitar
              </button>
            </div>
          </div>
          <div>
            <h2 class="socio-profile__identity-heading">{{ displayName }}</h2>
            <p class="socio-profile__identity-text">{{ emailCuenta }}</p>
            <span class="socio-profile__badge">{{ auth.isDirectivo ? 'Socio directivo' : 'Socio' }}</span>
            <small v-if="photoError" class="socio-profile__photo-error">{{ photoError }}</small>
            <small v-if="photoMessage" class="socio-profile__photo-message" role="status">{{ photoMessage }}</small>
          </div>
        </section>

        <form class="socio-profile__card" @submit.prevent="saveProfile">
          <h3 class="socio-profile__card-subheading">Datos de la firma</h3>
          <label class="socio-profile__card-label">
            Razón social *
            <input v-model="form.razonSocial" class="socio-profile__card-input" required>
          </label>
          <label class="socio-profile__card-label">
            Email de cuenta
            <input class="socio-profile__card-input" :value="emailCuenta" type="email" disabled>
            <small class="socio-profile__card-note">No editable</small>
          </label>
          <label class="socio-profile__card-label">
            Número de BPS
            <input class="socio-profile__card-input" :value="identificador" disabled>
            <small class="socio-profile__card-note">Identificador de acceso (no editable)</small>
          </label>
          <label class="socio-profile__card-label">
            RUT / Cédula
            <input class="socio-profile__card-input" :value="socio.rut || ''" disabled>
            <small class="socio-profile__card-note">No editable</small>
          </label>

          <h4 class="socio-profile__card-minor-heading">Contacto y ubicación</h4>
          <div class="socio-profile__row">
            <label class="socio-profile__card-label">
              Teléfono *
              <input v-model="form.telefono" class="socio-profile__card-input" required :aria-invalid="Boolean(phoneError)">
              <small v-if="phoneError" class="socio-profile__card-error" role="alert">{{ phoneError }}</small>
            </label>
            <label class="socio-profile__card-label">
              Email de contacto
              <input v-model="form.emailContacto" class="socio-profile__card-input" type="email">
            </label>
          </div>
          <label class="socio-profile__card-label">
            Rubro *
            <select v-model="form.rubroId" class="socio-profile__card-select" required>
              <option value="" disabled>Seleccionar rubro</option>
              <option v-for="rubro in rubroOptions" :key="rubro.id" :value="String(rubro.id)">{{ rubro.nombreRubro }}</option>
            </select>
          </label>
          <label class="socio-profile__card-label">
            Fecha de aniversario *
            <input v-model="form.fechaAniversario" class="socio-profile__card-input" type="date" required>
          </label>
          <label class="socio-profile__card-label">
            Calle *
            <input v-model="form.calle" class="socio-profile__card-input" required>
          </label>
          <div class="socio-profile__row">
            <label class="socio-profile__card-label">
              Nro puerta
              <input v-model="form.numero" class="socio-profile__card-input">
            </label>
            <label class="socio-profile__card-label">
              Localidad / Zona *
              <select v-model="form.localidad" class="socio-profile__card-select" required>
                <option value="" disabled>Seleccionar localidad</option>
                <option v-for="localidad in localidadOptions" :key="localidad" :value="localidad">{{ localidad }}</option>
              </select>
            </label>
          </div>
          <p v-if="savedHint" class="socio-profile__hint">{{ savedHint }}</p>
          <AppButton class="socio-profile__card-app-button" type="submit" :disabled="saving" :loading="saving">
            {{ saving ? 'Guardando...' : 'Guardar cambios' }}
          </AppButton>
        </form>

        <section class="socio-profile__card socio-profile__mail" :class="{ 'socio-profile__mail--muted': silenciarCorreos }">
          <div class="socio-profile__mail-heading">
            <span class="socio-profile__mail-icon" aria-hidden="true">
              <Mail :size="18" />
            </span>
            <div>
              <h3 class="socio-profile__card-subheading socio-profile__mail-subheading">Correos del CCISJ</h3>
              <p class="socio-profile__mail-heading-text">{{ silenciarCorreos ? 'Correos silenciados' : 'Recibís comunicados y aniversarios por correo' }}</p>
            </div>
          </div>
          <div class="socio-profile__mail-control">
            <span id="silenciar-correos-label">Silenciar correos</span>
            <button
              type="button"
              class="socio-profile__switch"
              role="switch"
              aria-labelledby="silenciar-correos-label"
              aria-describedby="silenciar-correos-help"
              :aria-checked="silenciarCorreos"
              :disabled="mailBusy"
              @click="toggleSilenciarCorreos"
            >
              <span class="socio-profile__switch-knob" />
            </button>
          </div>
          <p id="silenciar-correos-help" class="socio-profile__mail-help">
            Si silenciás los correos, no te enviaremos comunicados ni saludos de aniversario.
            Seguirás viéndolos en la campana de notificaciones. Las credenciales de acceso se envían igual.
          </p>
          <p v-if="mailBusy" class="loading-indicator socio-profile__hint" role="status">Guardando preferencia...</p>
          <p v-else-if="mailHint" class="socio-profile__hint" role="status">{{ mailHint }}</p>
          <AppAlert v-if="mailError">{{ mailError }}</AppAlert>
        </section>

        <form class="socio-profile__card" @submit.prevent="updatePassword">
          <h3 class="socio-profile__card-subheading">Cambiar contraseña</h3>
          <label class="socio-profile__card-label">
            Contraseña actual *
            <PasswordInput v-model="password.current" input-class="socio-profile__card-input" autocomplete="current-password" />
          </label>
          <div class="socio-profile__row">
            <label class="socio-profile__card-label">
              Nueva contraseña *
              <PasswordInput v-model="password.next" input-class="socio-profile__card-input" autocomplete="new-password" placeholder="Mínimo 8 caracteres" />
              <small class="socio-profile__card-note">{{ PASSWORD_HINT }}</small>
            </label>
            <label class="socio-profile__card-label">
              Repetir contraseña *
              <PasswordInput v-model="password.repeat" input-class="socio-profile__card-input" autocomplete="new-password" />
              <small v-if="password.repeat && !passwordsMatch" class="socio-profile__card-note">Las contraseñas no coinciden.</small>
            </label>
          </div>
          <AppAlert v-if="passwordError">{{ passwordError }}</AppAlert>
          <p v-if="passwordHint" class="socio-profile__hint">{{ passwordHint }}</p>
          <AppButton class="socio-profile__card-app-button" type="submit" :disabled="!canUpdatePassword || passwordBusy" :loading="passwordBusy">
            {{ passwordBusy ? 'Actualizando...' : 'Actualizar contraseña' }}
          </AppButton>
        </form>

        <section class="socio-profile__logout">
          <h3 class="socio-profile__logout-subheading">Cerrar sesión</h3>
          <p class="socio-profile__logout-text">Al cerrar sesión deberás ingresar tus credenciales nuevamente.</p>
          <button type="button" class="socio-profile__logout-button" @click="logout">Cerrar sesión</button>
        </section>
      </template>
    </div>
  </SocioShell>
</template>

<style scoped>
@layer blocks {
  .socio-profile__photo-message {
    display: block;
    margin-top: 8px;
    color: var(--t-fg-0b7a40);
    font-size: 12px;
  }

  .socio-profile__card-error {
    color: var(--t-fgv-danger);
    font-size: var(--text-sm);
    font-weight: 600;
  }
}
</style>

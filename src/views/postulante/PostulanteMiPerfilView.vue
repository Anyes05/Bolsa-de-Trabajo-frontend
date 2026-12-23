<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import PasswordInput from '../../components/PasswordInput.vue'
import { authService } from '../../services/authService'
import PostulanteShell from '../../components/postulante/PostulanteShell.vue'
import { localidadesConActual } from '../../data/localidades'
import { postulanteService } from '../../services/postulanteService'
import type { PersonalProfile } from '../../services/types'
import { useAuthStore } from '../../stores/auth'
import { userFacingError } from '../../utils/userMessage'
import { isValidPassword, PASSWORD_HINT } from '../../utils/password'
import { cedulaError, telefonoError } from '../../utils/registrationFormat'

const auth = useAuthStore()
const router = useRouter()
const DELETE_WORD = 'ELIMINAR'
const deleteOpen = ref(false)
const deleteWord = ref('')
const deleteBusy = ref(false)
const deleteError = ref('')
// El servidor exige la palabra exacta: sin pasar a mayúsculas ni recortar espacios.
const canDelete = computed(() => deleteWord.value === DELETE_WORD)
// El aviso aparece cuando lo escrito ya no puede terminar en ELIMINAR, no mientras se escribe bien.
const deleteWordError = computed(() => (DELETE_WORD.startsWith(deleteWord.value)
  ? ''
  : `La palabra no coincide: escribí ${DELETE_WORD}, en mayúsculas y sin espacios.`))
const fieldErrors = reactive({ cedulaIdentidad: '', telefono: '' })
const profile = ref<PersonalProfile | null>(null)
const loading = ref(false)
const saving = ref(false)
const uploadingPhoto = ref(false)
const message = ref<string | null>(null)
const messageTone = ref<'success' | 'error'>('success')
const password = reactive({ current: '', next: '', repeat: '' })
const passwordBusy = ref(false)
const passwordError = ref('')
const passwordMessage = ref('')
const passwordsMatch = computed(() => password.next === password.repeat)
const canUpdatePassword = computed(() => password.current.length > 0
  && isValidPassword(password.next) && passwordsMatch.value && password.next !== password.current)

async function updatePassword() {
  if (passwordBusy.value) return
  passwordError.value = ''
  passwordMessage.value = ''
  if (!canUpdatePassword.value) {
    passwordError.value = 'Completá la contraseña actual y una nueva válida, diferente a la actual. Ambas contraseñas nuevas deben coincidir.'
    return
  }
  passwordBusy.value = true
  try {
    const session = await authService.changePassword({
      currentPassword: password.current,
      newPassword: password.next,
    })
    auth.setSession(session)
    password.current = ''
    password.next = ''
    password.repeat = ''
    passwordMessage.value = 'Tu contraseña se actualizó correctamente.'
  } catch (cause) {
    passwordError.value = userFacingError(cause, 'actualizar la contraseña')
  } finally {
    passwordBusy.value = false
  }
}

async function load() {
  loading.value = true
  try {
    profile.value = await postulanteService.personalProfile(auth.token ?? undefined)
    auth.setPhotoUrl(profile.value.fotoUrl)
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'cargar tus datos personales')
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!profile.value) return
  if (!profile.value.nombreCompleto.trim()) {
    messageTone.value = 'error'
    message.value = 'El nombre y apellido son obligatorios para guardar tu perfil.'
    return
  }
  // Mismas reglas y mensajes que el registro.
  fieldErrors.cedulaIdentidad = cedulaError(profile.value.cedulaIdentidad ?? '')
  fieldErrors.telefono = telefonoError(profile.value.telefono ?? '')
  if (fieldErrors.cedulaIdentidad || fieldErrors.telefono) {
    messageTone.value = 'error'
    message.value = 'Revisá los datos marcados en rojo.'
    return
  }
  saving.value = true
  try {
    const { email, fotoUrl, ...data } = profile.value
    const updated = await postulanteService.updatePersonalProfile(data, auth.token ?? undefined)
    profile.value = updated
    auth.setFullName(updated.nombreCompleto)
    auth.setPhotoUrl(updated.fotoUrl)
    messageTone.value = 'success'
    message.value = 'Tus datos personales se guardaron correctamente.'
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'guardar tus datos personales')
  } finally {
    saving.value = false
  }
}

async function onPhotoChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    messageTone.value = 'error'
    message.value = 'Seleccioná una imagen (JPG, PNG o WEBP) para tu foto de perfil.'
    return
  }
  uploadingPhoto.value = true
  try {
    profile.value = await postulanteService.uploadProfilePhoto(file, auth.token ?? undefined)
    auth.setPhotoUrl(profile.value.fotoUrl)
    messageTone.value = 'success'
    message.value = 'Tu foto de perfil se actualizó correctamente.'
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'actualizar la foto de perfil')
  } finally {
    uploadingPhoto.value = false
  }
}

function openDelete() {
  deleteWord.value = ''
  deleteError.value = ''
  deleteOpen.value = true
}

function closeDelete() {
  if (!deleteBusy.value) deleteOpen.value = false
}

async function deleteAccount() {
  if (!canDelete.value || deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    const { correoEnviado } = await postulanteService.deleteAccount(auth.token ?? undefined)
    auth.clearSession()
    await router.push({ name: 'access', query: { cuenta: 'eliminada', correo: correoEnviado ? 'enviado' : 'pendiente' } })
  } catch (cause) {
    deleteError.value = userFacingError(cause, 'eliminar tu cuenta')
    deleteBusy.value = false
  }
}

onMounted(load)
</script>

<template>
  <PostulanteShell title="Mi perfil" subtitle="Edita tus datos personales" active-section="mi-perfil">
    <section class="personal-profile">
      <AppAlert v-if="message" :tone="messageTone">{{ message }}</AppAlert>
      <p v-if="loading" class="loading-indicator" role="status">Cargando datos personales...</p>
      <form v-else-if="profile" class="personal-profile__form" @submit.prevent="save">
        <div class="personal-profile__photo">
          <img v-if="profile.fotoUrl" class="personal-profile__photo-image" :src="profile.fotoUrl" alt="Foto de perfil">
          <span v-else class="personal-profile__photo-initials">{{ profile.nombreCompleto.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() }}</span>
          <label class="personal-profile__photo-label"><input class="personal-profile__photo-input personal-profile__form-input" type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploadingPhoto" @change="onPhotoChange"><span>{{ uploadingPhoto ? 'Subiendo foto...' : 'Cambiar foto' }}</span></label>
        </div>
        <label class="personal-profile__form-label">Nombre y apellido *
          <input v-model="profile.nombreCompleto" class="personal-profile__form-input" required placeholder="Como figura en tu documento">
        </label>
        <label class="personal-profile__form-label">Correo electrónico
          <input class="personal-profile__form-input" :value="profile.email" disabled>
          <small class="personal-profile__form-note">No se puede modificar desde aquí</small>
        </label>
        <label class="personal-profile__form-label">Cédula de identidad
          <input v-model="profile.cedulaIdentidad" class="personal-profile__form-input" inputmode="numeric" placeholder="Sin puntos ni guiones" :aria-invalid="Boolean(fieldErrors.cedulaIdentidad)">
          <small v-if="fieldErrors.cedulaIdentidad" class="personal-profile__form-error" role="alert">{{ fieldErrors.cedulaIdentidad }}</small>
        </label>
        <label class="personal-profile__form-label">Teléfono
          <input v-model="profile.telefono" class="personal-profile__form-input" inputmode="tel" placeholder="Ej. 099123456" :aria-invalid="Boolean(fieldErrors.telefono)">
          <small v-if="fieldErrors.telefono" class="personal-profile__form-error" role="alert">{{ fieldErrors.telefono }}</small>
        </label>
        <label class="personal-profile__form-label">Zona de residencia
          <select v-model="profile.zonaResidencia" class="personal-profile__form-select">
            <option value="" disabled>Seleccionar localidad</option>
            <option v-for="localidad in localidadesConActual(profile.zonaResidencia)" :key="localidad" :value="localidad">{{ localidad }}</option>
          </select>
        </label>
        <footer class="personal-profile__form-footer"><AppButton :loading="saving" type="submit">Guardar datos personales</AppButton></footer>
      </form>
      <form class="personal-profile__form" aria-labelledby="applicant-password-title" @submit.prevent="updatePassword">
        <h3 id="applicant-password-title" class="personal-profile__subheading">Cambiar contraseña</h3>
        <p class="personal-profile__text">Para cambiarla necesitás tu contraseña actual. Si creaste tu cuenta solo con Google y no tenés una contraseña local, seguí ingresando con Google.</p>
        <label class="personal-profile__form-label" for="applicant-current-password">Contraseña actual *</label>
        <PasswordInput id="applicant-current-password" v-model="password.current" input-class="personal-profile__form-input" autocomplete="current-password" required :disabled="passwordBusy" />
        <label class="personal-profile__form-label" for="applicant-new-password">Nueva contraseña *</label>
        <PasswordInput id="applicant-new-password" v-model="password.next" input-class="personal-profile__form-input" autocomplete="new-password" required :minlength="8" :disabled="passwordBusy" />
        <small class="personal-profile__form-note">{{ PASSWORD_HINT }}</small>
        <label class="personal-profile__form-label" for="applicant-repeat-password">Repetir contraseña *</label>
        <PasswordInput id="applicant-repeat-password" v-model="password.repeat" input-class="personal-profile__form-input" autocomplete="new-password" required :disabled="passwordBusy" />
        <small v-if="password.repeat && !passwordsMatch" class="personal-profile__form-note">Las contraseñas no coinciden.</small>
        <AppAlert v-if="passwordError" tone="error">{{ passwordError }}</AppAlert>
        <AppAlert v-if="passwordMessage" tone="success">{{ passwordMessage }}</AppAlert>
        <footer class="personal-profile__form-footer">
          <AppButton type="submit" :disabled="!canUpdatePassword" :loading="passwordBusy">
            {{ passwordBusy ? 'Actualizando...' : 'Actualizar contraseña' }}
          </AppButton>
        </footer>
      </form>
      <section class="personal-profile__form personal-profile__form--danger" aria-labelledby="applicant-delete-title">
        <h3 id="applicant-delete-title" class="personal-profile__subheading">Eliminar cuenta</h3>
        <p class="personal-profile__text">Se borran tus datos personales, tu foto, tus perfiles, tus CV y tus postulaciones. Las empresas dejan de verlos y no se puede deshacer. Si más adelante querés volver, podés registrarte de nuevo con el mismo correo.</p>
        <footer class="personal-profile__form-footer">
          <AppButton variant="danger" @click="openDelete">Eliminar mi cuenta</AppButton>
        </footer>
      </section>
    </section>

    <div v-if="deleteOpen" class="modal" aria-modal="true" aria-labelledby="delete-account-title">
      <div class="modal__backdrop" @click="closeDelete" />
      <section class="modal__panel">
        <header class="modal__header">
          <h3 id="delete-account-title" class="modal__header-subheading">Eliminar cuenta</h3>
        </header>
        <form @submit.prevent="deleteAccount">
          <div class="modal__form-grid delete-account">
            <p class="delete-account__text">Esta acción es definitiva: se borran tus datos, tus perfiles, tus CV y tus postulaciones. Te enviaremos un correo para avisarte.</p>
            <label class="modal__field-label">Escribí {{ DELETE_WORD }} para confirmar
              <input v-model="deleteWord" class="modal__field-input" autocomplete="off" :disabled="deleteBusy" :aria-invalid="Boolean(deleteWordError)">
              <small v-if="deleteWordError" class="delete-account__error" role="alert">{{ deleteWordError }}</small>
            </label>
            <AppAlert v-if="deleteError" tone="error">{{ deleteError }}</AppAlert>
          </div>
          <footer class="modal__actions">
            <AppButton class="modal__actions-app-button" variant="secondary" :disabled="deleteBusy" @click="closeDelete">Cancelar</AppButton>
            <AppButton class="modal__actions-app-button" type="submit" variant="danger" :loading="deleteBusy" :disabled="!canDelete">
              {{ deleteBusy ? 'Eliminando...' : 'Eliminar definitivamente' }}
            </AppButton>
          </footer>
        </form>
      </section>
    </div>
  </PostulanteShell>
</template>

<style scoped>
@layer blocks {
  .personal-profile__form-error,
  .delete-account__error {
    margin: 0;
    color: var(--t-fgv-danger);
    font-size: var(--text-sm);
    font-weight: 600;
  }
}
</style>
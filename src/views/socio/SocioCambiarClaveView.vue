<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import BrandPanel from '../../components/BrandPanel.vue'
import PasswordInput from '../../components/PasswordInput.vue'
import { authService } from '../../services/authService'
import { isValidPassword, PASSWORD_HINT } from '../../utils/password'
import { useAuthStore } from '../../stores/auth'
import { userFacingError } from '../../utils/userMessage'

const auth = useAuthStore()
const router = useRouter()
const busy = ref(false)
const error = ref('')
const form = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const passwordsMatch = computed(() => form.newPassword === form.confirmPassword)
const canSubmit = computed(() => (
  form.currentPassword.length > 0
  && isValidPassword(form.newPassword)
  && passwordsMatch.value
))

async function submit() {
  if (!canSubmit.value) {
    error.value = `Completa la clave actual y una nueva válida. ${PASSWORD_HINT}`
    return
  }
  busy.value = true
  error.value = ''
  try {
    const session = await authService.changePassword({
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
    })
    auth.setSession(session)
    await router.replace({ name: 'socio-bolsa-empleo' })
  } catch (exception) {
    error.value = userFacingError(exception, 'cambiar la contraseña')
  } finally {
    busy.value = false
  }
}

function logout() {
  auth.logout()
  router.push({ name: 'access' })
}
</script>

<template>
  <main class="access">
    <BrandPanel />
    <section class="access__content">
      <section class="access-card" aria-labelledby="change-password-title">
        <h2 id="change-password-title" class="access-card__title">Cambio de clave obligatorio</h2>
        <p class="access-card__subtitle">
          Por seguridad, debes definir tu contraseña definitiva dentro de las primeras 24 horas desde el alta.
        </p>
        <form class="access-form" @submit.prevent="submit">
          <label class="access-form__label">
            Contraseña provisional *
            <PasswordInput v-model="form.currentPassword" input-class="access-form__input" required autocomplete="current-password" />
          </label>
          <label class="access-form__label">
            Nueva contraseña *
            <PasswordInput v-model="form.newPassword" input-class="access-form__input" required :minlength="8" autocomplete="new-password" placeholder="Mínimo 8 caracteres" />
            <small>{{ PASSWORD_HINT }}</small>
          </label>
          <label class="access-form__label">
            Confirmar nueva contraseña *
            <PasswordInput v-model="form.confirmPassword" input-class="access-form__input" required :minlength="8" autocomplete="new-password" />
            <small v-if="form.confirmPassword && !passwordsMatch" class="access-form__error">Las contraseñas no coinciden.</small>
          </label>
          <AppAlert v-if="error">{{ error }}</AppAlert>
          <AppButton type="submit" :disabled="busy || !canSubmit" :loading="busy">
            {{ busy ? 'Guardando...' : 'Guardar y continuar' }}
          </AppButton>
          <button class="access-link" type="button" @click="logout">Cerrar sesión</button>
        </form>
      </section>
    </section>
  </main>
</template>

<style scoped>
@layer blocks {
  .access-form {
    display: grid;
    gap: 14px;
    margin-top: 18px;
  }

  .access-form__label {
    display: grid;
    gap: 6px;
    color: var(--t-fg-405063);
    font-size: 13px;
    font-weight: 600;
  }

  .access-form__input {
    height: 42px;
    padding: 0 12px;
    border: 1px solid var(--t-line-d5dde6);
    border-radius: 10px;
    font-size: 14px;
  }

  .access-form__error {
    color: var(--t-fgv-danger);
    font-size: 12px;
  }

  .access-link {
    border: 0;
    background: transparent;
    color: var(--t-fg-5b6b7c);
    font-size: 13px;
    text-decoration: underline;
    cursor: pointer;
  }
}
</style>

<script setup lang="ts">
import { ArrowLeft, Mail } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AdminShell from '../../components/admin/AdminShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import PasswordInput from '../../components/PasswordInput.vue'
import { LOCALIDADES_SAN_JOSE } from '../../data/localidades'
import { socioService } from '../../services/socioService'
import type { RubroOption, SocioRecord, TipoIdentificadorSocio } from '../../services/types'
import { userFacingError } from '../../utils/userMessage'

const router = useRouter()
const rubros = ref<RubroOption[]>([])
const error = ref('')
const busy = ref(false)
const createdSocio = ref<SocioRecord | null>(null)
const mailBusy = ref(false)
const mailSent = ref('')
const mailError = ref('')
const today = new Date().toISOString().slice(0, 10)
const form = reactive({
  tipoIdentificador: 'BPS' as TipoIdentificadorSocio,
  identificador: '',
  email: '',
  razonSocial: '',
  rut: '',
  telefono: '',
  emailContacto: '',
  fechaAlta: today,
  fechaAniversario: '',
  esDirectivo: false,
  calle: '',
  numero: '',
  localidad: '',
  rubroId: '',
})

const identificadorLabel = computed(() => (
  form.tipoIdentificador === 'CEDULA' ? 'Número de cédula' : 'Número de BPS'
))

onMounted(async () => {
  try {
    rubros.value = await socioService.getRubros()
  } catch (exception) {
    error.value = userFacingError(exception, 'cargar los rubros')
  }
})

function emptyToNull(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function toIsoDate(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const localized = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (localized) return `${localized[3]}-${localized[2]}-${localized[1]}`
  return trimmed
}

function onTipoChange() {
  form.identificador = ''
}

async function submit() {
  const identificador = form.identificador.replace(/\D/g, '')
  if (!identificador) {
    error.value = form.tipoIdentificador === 'CEDULA'
      ? 'Ingresa el número de cédula.'
      : 'Ingresa el número de BPS.'
    return
  }
  if (form.tipoIdentificador === 'BPS' && identificador.length < 9) {
    error.value = 'El número de BPS debe tener al menos 9 dígitos.'
    return
  }
  const rutOCedula = form.rut.replace(/\D/g, '')
  if (rutOCedula.length !== 12 && rutOCedula.length !== 8) {
    error.value = 'Ingresa un RUT (12 dígitos) o una cédula (8 dígitos).'
    return
  }
  if (!form.telefono.trim()) {
    error.value = 'Ingresa el teléfono del socio.'
    return
  }
  if (!form.fechaAniversario) {
    error.value = 'Indica la fecha de aniversario.'
    return
  }
  if (!form.localidad) {
    error.value = 'Selecciona la localidad.'
    return
  }
  if (!form.rubroId) {
    error.value = 'Selecciona un rubro.'
    return
  }
  if (!form.fechaAlta) {
    error.value = 'Indica la fecha de alta en el CCISJ.'
    return
  }
  busy.value = true
  error.value = ''
  mailSent.value = ''
  mailError.value = ''
  try {
    createdSocio.value = await socioService.createSocio({
      tipoIdentificador: form.tipoIdentificador,
      identificador,
      email: form.email.trim(),
      razonSocial: form.razonSocial.trim(),
      rut: form.rut.replace(/\D/g, ''),
      telefono: emptyToNull(form.telefono),
      emailContacto: emptyToNull(form.emailContacto),
      calle: form.calle.trim(),
      numero: emptyToNull(form.numero),
      localidad: form.localidad.trim(),
      rubroId: Number(form.rubroId),
      esDirectivo: form.esDirectivo,
      fechaAlta: toIsoDate(form.fechaAlta),
      fechaAniversario: toIsoDate(form.fechaAniversario),
    })
    if (createdSocio.value.credencialesEnviadas) {
      mailSent.value = createdSocio.value.credencialesEnvioMensaje
        || 'Credenciales enviadas automáticamente por correo.'
    } else if (createdSocio.value.credencialesEnvioMensaje) {
      mailError.value = createdSocio.value.credencialesEnvioMensaje
    }
  } catch (exception) {
    error.value = userFacingError(exception, 'crear el socio')
  } finally {
    busy.value = false
  }
}

async function sendCredentialsMail() {
  if (!createdSocio.value) return
  mailBusy.value = true
  mailError.value = ''
  try {
    const result = await socioService.enviarCredenciales(createdSocio.value.id)
    createdSocio.value = { ...createdSocio.value, passwordProvisional: result.passwordProvisional }
    mailSent.value = `Mail enviado a ${result.destinatario} con las credenciales y el aviso de 24 horas.`
  } catch (exception) {
    mailError.value = userFacingError(exception, 'enviar el mail con las credenciales')
  } finally {
    mailBusy.value = false
  }
}
</script>

<template>
  <AdminShell active="socios" title="Nuevo Socio" subtitle="Registrar nueva firma en el padrón social">
    <template #header-actions>
      <RouterLink class="admin-back-button" to="/admin/socios">
        <ArrowLeft :size="15" /> Volver
      </RouterLink>
    </template>
    <section v-if="createdSocio" class="new-company-card">
      <header class="new-company-card__header">
        <h2 class="new-company-card__header-heading">Socio creado correctamente</h2>
        <p class="new-company-card__header-text">Comunícale esta clave provisional a <strong>{{ createdSocio.razonSocial }}</strong>. Deberá cambiarla en las primeras 24 horas al ingresar. No se podrá volver a ver.</p>
      </header>
      <div class="new-company-form">
        <label class="new-company-form__wide new-company-form__label">Clave provisional generada
          <PasswordInput input-class="new-company-form__input" :model-value="createdSocio.passwordProvisional ?? ''" readonly autocomplete="off" />
          <small class="new-company-form__note">Se generó automáticamente a partir de la razón social.</small>
        </label>
        <p class="new-company-form__wide">
          Al dar de alta se intenta enviar automáticamente las credenciales a
          <strong>{{ createdSocio.emailContacto || createdSocio.emailUsuario || 'su correo registrado' }}</strong>
          (prioridad: email de contacto). Si el envío falla, el socio igual queda creado y podés reenviar.
          Al reenviar se genera una clave nueva y el plazo de 24 horas corre desde ese momento.
        </p>
        <AppAlert v-if="mailError">{{ mailError }}</AppAlert>
        <p v-if="mailSent" class="new-company-form__hint">{{ mailSent }}</p>
        <footer class="new-company-form__footer">
          <button class="new-company-cancel new-company-form__footer-button" type="button" @click="router.push({ name: 'admin-socios' })">Ir al listado</button>
          <button class="new-company-submit new-company-form__footer-button" type="button" :disabled="mailBusy" :class="{ 'loading-indicator': mailBusy }" :aria-busy="mailBusy || undefined" @click="sendCredentialsMail">
            <Mail v-if="!mailBusy" :size="15" aria-hidden="true" />
            {{ mailBusy ? 'Enviando...' : (mailSent ? 'Reenviar mail al socio' : 'Reintentar envío de mail') }}
          </button>
        </footer>
      </div>
    </section>
    <section v-else class="new-company-card">
      <header class="new-company-card__header">
        <h2 class="new-company-card__header-heading">Ficha del Socio</h2>
        <p class="new-company-card__header-text">Registra al socio con BPS o cédula (una sola opción, es su usuario de ingreso). El RUT o la cédula fiscal se carga aparte. Elige también la fecha de alta en el CCISJ. La clave provisional se genera automáticamente.</p>
      </header>
      <form class="new-company-form" @submit.prevent="submit">
        <label class="new-company-form__label">Registrar con *
          <select v-model="form.tipoIdentificador" class="new-company-select new-company-form__new-company-select new-company-form__select" required @change="onTipoChange">
            <option value="BPS">Número de BPS</option>
            <option value="CEDULA">Número de cédula</option>
          </select>
        </label>
        <label class="new-company-form__label">{{ identificadorLabel }} *
          <input
            v-model="form.identificador"
            class="new-company-form__input"
            inputmode="numeric"
            required
            :placeholder="form.tipoIdentificador === 'CEDULA' ? '12345678' : '123456789'"
          >
          <small v-if="form.tipoIdentificador === 'BPS'" class="new-company-form__note">El socio ingresará al sistema con este número (mínimo 9 dígitos). No puede tener BPS y cédula a la vez.</small>
          <small v-else class="new-company-form__note">El socio ingresará al sistema con este mismo número. No puede tener BPS y cédula a la vez.</small>
        </label>
        <label class="new-company-form__label">Fecha de alta en el CCISJ *
          <input v-model="form.fechaAlta" class="new-company-form__input" type="date" required>
        </label>
        <label class="new-company-form__label">Email de cuenta *
          <input v-model="form.email" class="new-company-form__input" type="email" required placeholder="cuenta@empresa.com">
          <small class="new-company-form__note">Con este correo se registra el usuario en el sistema.</small>
        </label>
        <label class="new-company-form__wide new-company-form__label">Razón social *
          <input v-model="form.razonSocial" class="new-company-form__input" required>
        </label>
        <label class="new-company-form__label">RUT o cédula *
          <input v-model="form.rut" class="new-company-form__input" inputmode="numeric" required placeholder="RUT (12 dígitos) o cédula (8 dígitos)">
          <small class="new-company-form__note">Si no tiene RUT, ingresa la cédula. Distinto del BPS/cédula de ingreso al sistema.</small>
        </label>
        <label class="new-company-form__label">Teléfono *
          <input v-model="form.telefono" class="new-company-form__input" required>
        </label>
        <label class="new-company-form__label">Email de contacto
          <input v-model="form.emailContacto" class="new-company-form__input" type="email" placeholder="contacto@empresa.com">
          <small class="new-company-form__note">Con este correo se contacta a la firma. Puede coincidir con el de cuenta.</small>
        </label>
        <label class="new-company-form__label">Fecha de aniversario *
          <input v-model="form.fechaAniversario" class="new-company-form__input" type="date" required>
        </label>
        <label class="new-company-form__label">Rubro *
          <select v-model="form.rubroId" class="new-company-select new-company-form__new-company-select new-company-form__select" required>
            <option value="" disabled>Seleccionar rubro</option>
            <option v-for="rubro in rubros" :key="rubro.id" :value="String(rubro.id)">{{ rubro.nombreRubro }}</option>
          </select>
        </label>
        <label class="new-company-form__label">Calle *
          <input v-model="form.calle" class="new-company-form__input" required>
        </label>
        <label class="new-company-form__label">Nro puerta
          <input v-model="form.numero" class="new-company-form__input">
        </label>
        <label class="new-company-form__wide new-company-form__label">Localidad / Zona *
          <select v-model="form.localidad" class="new-company-select new-company-form__new-company-select new-company-form__select" required>
            <option value="" disabled>Seleccionar localidad</option>
            <option v-for="localidad in LOCALIDADES_SAN_JOSE" :key="localidad" :value="localidad">{{ localidad }}</option>
          </select>
        </label>
        <label class="new-company-check new-company-form__label">
          <input v-model="form.esDirectivo" class="new-company-check__input new-company-form__input" type="checkbox">
          Es directivo
        </label>
        <AppAlert v-if="error">{{ error }}</AppAlert>
        <footer class="new-company-form__footer">
          <RouterLink class="new-company-cancel new-company-form__footer-link" to="/admin/socios">Cancelar</RouterLink>
          <button class="new-company-submit new-company-form__footer-button" type="submit" :disabled="busy" :class="{ 'loading-indicator': busy }" :aria-busy="busy || undefined">
            {{ busy ? 'Creando...' : 'Crear Socio' }}
          </button>
        </footer>
      </form>
    </section>
  </AdminShell>
</template>

<style scoped>
@layer blocks {
  .new-company-submit {
    gap: 7px;
  }
}
</style>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Mail } from 'lucide-vue-next'
import AppButton from '../AppButton.vue'
import AppAlert from '../AppAlert.vue'
import type { ContactApplication } from '../../services/socioBolsaService'
import { applicationStatusLabels } from '../../utils/applicationStatus'

const props = defineProps<{
  applicantName: string
  applicantEmail: string
  loading?: boolean
  applications: ContactApplication[]
  loadingApplications: boolean
  error?: string | null
}>()

const selectedOfferId = ref<number | ''>('')
const selectedApplication = computed(() => props.applications.find((item) => item.ofertaId === selectedOfferId.value))
// La postulación nunca vuelve atrás: una descartada no se selecciona y una seleccionada no se descarta.
const canSelect = computed(() => selectedApplication.value !== undefined && selectedApplication.value.estado !== 'DESCARTADA')
const canDiscard = computed(() => selectedApplication.value !== undefined && selectedApplication.value.estado !== 'SELECCIONADA')
watch(() => props.applications, (items) => {
  selectedOfferId.value = items.length === 1 ? items[0]!.ofertaId : ''
}, { immediate: true })

const emit = defineEmits<{
  close: []
  notify: [selected: boolean, application: ContactApplication]
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !props.loading) emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <dialog open class="profile-modal" aria-modal="true" aria-labelledby="applicant-contact-modal-title">
    <div class="profile-modal__backdrop" @click="!loading && emit('close')" />
    <section class="profile-modal__panel">
      <header class="profile-modal__header">
        <div class="profile-modal__heading">
          <h2 id="applicant-contact-modal-title" class="profile-modal__name">Notificar postulante</h2>
          <p class="profile-modal__meta">
            <Mail class="profile-modal__meta-icon" :size="13" aria-hidden="true" />
            <span class="profile-modal__meta-text">{{ applicantName }} · {{ applicantEmail }}</span>
          </p>
        </div>
      </header>

      <div class="profile-modal__body">
        <section class="profile-modal__block">
          <h3 class="profile-modal__block-subheading">Resultado del proceso</h3>
          <p class="profile-modal__block-text">Elegí la oferta laboral y el resultado que querés comunicar. «Seleccionado» pasa la postulación a Contactada y «No seleccionado», a Descartada. El postulante recibirá un correo y una notificación con los datos de la vacante. Si queda seleccionado, también le llegan el nombre y el correo de tu empresa para que pueda responderte, aunque la oferta sea de «Empresa reservada».</p>
          <p v-if="loadingApplications" class="loading-indicator profile-modal__block-text" role="status">Cargando postulaciones...</p>
          <AppAlert v-else-if="!applications.length && !error" text-class="profile-modal__block-text" tone="info">Este postulante no tiene postulaciones disponibles a ofertas de tu empresa.</AppAlert>
          <label v-else-if="applications.length" class="contact-offer">
            Oferta laboral
            <select v-model="selectedOfferId" class="contact-offer__select" :disabled="loading || loadingApplications">
              <option disabled value="">Elegí una oferta</option>
              <option v-for="application in applications" :key="application.ofertaId" :value="application.ofertaId">
                {{ application.ofertaTitulo }} — {{ application.perfilNombre }} · {{ applicationStatusLabels[application.estado] }}
              </option>
            </select>
          </label>
          <AppAlert v-if="error" text-class="profile-modal__block-text" tone="error">{{ error }}</AppAlert>
        </section>
      </div>

      <footer class="profile-modal__actions">
        <AppButton class="profile-modal__actions-app-button" variant="secondary" type="button" :disabled="loading" @click="emit('close')">Cancelar</AppButton>
        <AppButton class="profile-modal__actions-app-button" variant="secondary" type="button" :loading="loading" :disabled="loadingApplications || !canDiscard" @click="canDiscard && selectedApplication && emit('notify', false, selectedApplication)">No seleccionado</AppButton>
        <AppButton class="profile-modal__actions-app-button" variant="primary" type="button" :loading="loading" :disabled="loadingApplications || !canSelect" @click="canSelect && selectedApplication && emit('notify', true, selectedApplication)">Seleccionado</AppButton>
      </footer>
    </section>
  </dialog>
</template>

<style scoped>
@layer blocks {
  /* El ícono queda junto al nombre: el texto largo se parte dentro de su caja, no en otro renglón. */
  .profile-modal__meta-icon { flex: none; align-self: flex-start; margin-top: .3em; }
  .profile-modal__meta-text { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
  .contact-offer { display: grid; gap: 8px; margin-top: 16px; }
  .contact-offer__select { width: 100%; padding: 10px 12px; border: 1px solid var(--t-line-d8e2db); border-radius: 8px; background: var(--t-bg-ffffff); color: var(--t-fg-243028); font: inherit; }
}
</style>

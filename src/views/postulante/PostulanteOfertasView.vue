<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import PaginationBar from '../../components/PaginationBar.vue'
import CvPreview from '../../components/postulante/CvPreview.vue'
import PostulanteShell from '../../components/postulante/PostulanteShell.vue'
import { useRefreshOnReturn } from '../../composables/useRefreshOnReturn'
import { useServerList } from '../../composables/useServerList'
import { applicantOfferService } from '../../services/applicantOfferService'
import { ApiRequestError } from '../../services/http'
import { emptyPage, type Page } from '../../services/pagination'
import { postulanteService } from '../../services/postulanteService'
import type { ApplicantApplication, CvResponse, JobOffer, ProfessionalProfile, RubroOption } from '../../services/types'
import { useAuthStore } from '../../stores/auth'
import { applicationStatusLabels } from '../../utils/applicationStatus'
import { userFacingError } from '../../utils/userMessage'

const auth = useAuthStore()
const activeTab = ref<'activas' | 'postulaciones'>('activas')
const showModal = ref(false)
const selectedOffer = ref<JobOffer | null>(null)
const selectedProfileId = ref(0)
const applications = ref<ApplicantApplication[]>([])
const profiles = ref<ProfessionalProfile[]>([])
const cvs = ref<CvResponse[]>([])
const sectors = ref<RubroOption[]>([])
const selectedSectorId = ref<number | null>(null)
const loading = ref(false)
const submitting = ref(false)
const message = ref<string | null>(null)
const messageTone = ref<'error' | 'success' | 'info' | 'warning'>('info')
/** Error al postularse: se muestra dentro del modal, junto a los botones. */
const applyError = ref<string | null>(null)
/** La oferta ya no admite la postulación (se pausó, se cerró o ya te postulaste): no tiene sentido reintentar. */
const applyBlocked = ref(false)

const eligibleProfiles = computed(() => profiles.value.filter((profile) =>
  profile.visible && cvs.value.some((cv) => cv.perfilLaboralId === profile.id),
))
const applicationByOffer = computed(() => new Map(applications.value.map((application) => [application.ofertaId, application])))
// Filtro por rubro y paginación: los resuelve el backend.
const listado = useServerList<Page<JobOffer>>({
  fetch: (page) => applicantOfferService.list({ rubroId: selectedSectorId.value, page }),
  filters: [selectedSectorId],
  initial: emptyPage(),
  onError: (error) => {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'cargar las ofertas de empleo')
  },
})
const filteredOffers = computed(() => listado.data.value.content)
const selectedProfileCv = computed(() => cvs.value.find((cv) => cv.perfilLaboralId === selectedProfileId.value) ?? null)

async function load() {
  loading.value = true
  message.value = null
  try {
    const [, loadedApplications, loadedProfiles, loadedCvs, loadedSectors] = await Promise.all([
      listado.load(0),
      applicantOfferService.listApplications(),
      postulanteService.listProfiles(auth.token ?? undefined),
      postulanteService.listCvs(auth.token ?? undefined),
      applicantOfferService.listRubros(),
    ])
    applications.value = loadedApplications
    profiles.value = loadedProfiles
    cvs.value = loadedCvs
    sectors.value = loadedSectors
  } catch (error) {
    messageTone.value = 'error'
    message.value = userFacingError(error, 'cargar las ofertas de empleo')
  } finally {
    loading.value = false
  }
}

function openApplyModal(offer: JobOffer) {
  if (!eligibleProfiles.value.length) {
    messageTone.value = 'warning'
    message.value = 'Para postularte necesitás al menos un perfil profesional visible con un CV. Podés subirlo o crearlo en «Mis Perfiles Profesionales».'
    return
  }
  selectedOffer.value = offer
  selectedProfileId.value = eligibleProfiles.value[0].id
  applyError.value = null
  applyBlocked.value = false
  showModal.value = true
}

function closeApplyModal() {
  showModal.value = false
}

async function confirmApply() {
  if (!selectedOffer.value || !selectedProfileCv.value) return
  submitting.value = true
  applyError.value = null
  try {
    await applicantOfferService.apply(selectedOffer.value.id, selectedProfileId.value)
    applications.value = await applicantOfferService.listApplications()
    messageTone.value = 'success'
    message.value = 'Tu postulación se envió correctamente. Podés seguir su estado en «Mis postulaciones».'
    showModal.value = false
  } catch (error) {
    applyError.value = userFacingError(error, 'enviar la postulación')
    // La oferta cambió mientras el modal estaba abierto (pausada, cerrada o ya postulada): se actualiza la lista.
    if (error instanceof ApiRequestError && (error.status === 409 || error.status === 404)) {
      applyBlocked.value = true
      void listado.load()
      void refreshApplications()
    }
  } finally {
    submitting.value = false
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) return 'Fecha no disponible'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-UY', { day: '2-digit', month: 'short', year: 'numeric' })
}

const availabilityLabels: Record<JobOffer['disponibilidadHoraria'], string> = {
  FULL_TIME: 'Tiempo completo', PART_TIME: 'Part-time', INDEFINIDO: 'Cualquier horario',
}
/** Al volver a la ventana, el estado de «Mis postulaciones» se actualiza; si falla, queda la lista anterior. */
async function refreshApplications() {
  try {
    applications.value = await applicantOfferService.listApplications()
  } catch {
    // Sin conexión o sesión vencida: se mantiene lo que ya se mostraba.
  }
}

onMounted(load)
useRefreshOnReturn(refreshApplications)
</script>

<template>
  <PostulanteShell
    title="Ofertas de Empleo"
    subtitle="Explora las búsquedas laborales de socios de San José"
    active-section="ofertas"
  >
    <section class="postulante-offers">
      <AppAlert v-if="message" :tone="messageTone">{{ message }}</AppAlert>
      <AppAlert v-else-if="loading" tone="info"><span class="loading-indicator">Cargando ofertas y perfiles...</span></AppAlert>

      <nav class="postulante-offers__tabs" aria-label="Ofertas y postulaciones">
        <button
          type="button"
          class="postulante-offers__tab"
          :class="{ 'postulante-offers__tab--active': activeTab === 'activas' }"
          @click="activeTab = 'activas'"
        >
          Ofertas activas ({{ listado.data.value.totalElements }})
        </button>
        <button
          type="button"
          class="postulante-offers__tab"
          :class="{ 'postulante-offers__tab--active': activeTab === 'postulaciones' }"
          @click="activeTab = 'postulaciones'"
        >
          Mis postulaciones ({{ applications.length }})
        </button>
      </nav>

      <label v-if="activeTab === 'activas'" class="postulante-offers__filter">
        Filtrar por rubro
        <select v-model.number="selectedSectorId" class="postulante-offers__filter-select">
          <option :value="null">Todos los rubros</option>
          <option v-for="sector in sectors" :key="sector.id" :value="sector.id">{{ sector.nombreRubro }}</option>
        </select>
      </label>

      <div v-if="activeTab === 'activas'" class="postulante-offers__list">
        <article v-for="offer in filteredOffers" :key="offer.id" class="offer-card">
          <header class="offer-card__header">
            <div class="offer-card__heading">
              <h2 class="offer-card__title">{{ offer.titulo }}</h2>
              <p class="offer-card__company">{{ offer.socioNombre }}</p>
            </div>
            <span class="offer-card__category">{{ offer.rubro }}</span>
          </header>
          <p class="offer-card__meta">
            {{ offer.zona || 'San José' }} · {{ availabilityLabels[offer.disponibilidadHoraria] }} · Publicada {{ formatDate(offer.fechaPublicacion) }}
          </p>
          <p class="offer-card__description">{{ offer.descripcion }}</p>
          <footer class="offer-card__footer">
            <p v-if="applicationByOffer.get(offer.id)" class="offer-card__applied">Ya te postulaste el {{ formatDate(applicationByOffer.get(offer.id)!.fecha) }}</p>
            <span v-else />
            <AppButton
              :variant="applicationByOffer.has(offer.id) ? 'secondary' : 'primary'"
              :disabled="applicationByOffer.has(offer.id) || loading"
              @click="openApplyModal(offer)"
            >
              {{ applicationByOffer.has(offer.id) ? 'Postulado' : 'Postularme' }}
            </AppButton>
          </footer>
        </article>
        <AppAlert v-if="!loading && !listado.loading.value && !filteredOffers.length" tone="info">No hay ofertas activas para este rubro.</AppAlert>
        <PaginationBar
          :page="listado.page.value"
          :total-pages="listado.data.value.totalPages"
          :total-elements="listado.data.value.totalElements"
          :loading="listado.loading.value"
          label="Paginación de ofertas"
          @change="listado.goTo"
        />
      </div>

      <div v-else class="postulante-offers__list">
        <article v-for="application in applications" :key="application.id" class="application-card application-card--postulante">
          <header class="application-card__header">
            <CvPreview class="application-card__preview" :cv-id="application.cvId" :nombre="application.cvNombre" />
            <div class="application-card__header-box">
              <h2 class="application-card__title application-card__header-heading">{{ application.ofertaTitulo }}</h2>
              <p class="application-card__company application-card__header-text">{{ application.socioNombre }} · {{ application.rubro }}</p>
            </div>
          </header>

          <div class="application-card__body">
            <p class="application-card__body-text"><strong>Perfil utilizado:</strong> <span class="application-card__pill">{{ application.perfilNombre || 'Perfil anterior' }}</span></p>
            <p class="application-card__body-text">{{ formatDate(application.fecha) }}<template v-if="application.cvNombre"> · CV: {{ application.cvNombre }}</template></p>
          </div>

          <footer class="application-card__footer">
            <p class="application-card__footer-text"><strong>Estado de la postulación:</strong> <span class="application-card__status" :class="`application-card__status--${application.estado.toLowerCase()}`">{{ applicationStatusLabels[application.estado] }}</span></p>
          </footer>
        </article>
        <AppAlert v-if="!applications.length" tone="info">Todavía no tienes postulaciones.</AppAlert>
      </div>
    </section>

    <div v-if="showModal && selectedOffer" class="modal" aria-modal="true" aria-labelledby="apply-modal-title">
      <div class="modal__backdrop" @click="closeApplyModal" />
      <section class="modal__panel">
        <header class="modal__header">
          <h3 id="apply-modal-title" class="modal__header-subheading">Seleccionar Perfil</h3>
        </header>
        <p class="modal__text">Para postularte a <b>{{ selectedOffer.titulo }}</b>, elige el perfil y su CV.</p>

        <div class="modal__options">
          <label
            v-for="profile in eligibleProfiles"
            :key="profile.id"
            class="modal-profile"
            :class="{ 'modal-profile--active': selectedProfileId === profile.id }"
          >
            <input v-model="selectedProfileId" type="radio" :value="profile.id">
            <div>
              <strong>{{ profile.nombre }}</strong>
              <small class="modal-profile__note">{{ profile.rubros.join(' · ') || 'Sin rubros indicados' }} · {{ cvs.find((cv) => cv.perfilLaboralId === profile.id)?.nombreArchivo || 'CV del perfil' }}</small>
            </div>
          </label>
          <AppAlert v-if="applyError" tone="error">{{ applyError }}</AppAlert>
        </div>

        <footer class="modal__actions">
          <AppButton class="modal__actions-app-button" variant="secondary" @click="closeApplyModal">Cancelar</AppButton>
          <AppButton class="modal__actions-app-button" :loading="submitting" :disabled="!selectedProfileCv || applyBlocked" @click="confirmApply">Confirmar Postulación</AppButton>
        </footer>
      </section>
    </div>
  </PostulanteShell>
</template>

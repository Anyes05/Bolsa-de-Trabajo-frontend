<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowLeft, MapPin, Phone } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '../../components/AppButton.vue'
import ProfileDetailModal from '../../components/socio/ProfileDetailModal.vue'
import SocioShell from '../../components/socio/SocioShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import { type MockApplicantProfile } from '../../data/mockSocioBolsa'
import { ApiRequestError } from '../../services/http'
import { offerService } from '../../services/offerService'
import { socioApplicationsService } from '../../services/socioApplicationsService'
import type { ApplicantApplication, JobOffer, ReceivedApplication } from '../../services/types'
import { applicationStatusLabels } from '../../utils/applicationStatus'
import { userFacingError } from '../../utils/userMessage'
import { openCvInNewTab } from '../../utils/openCvInNewTab'

const route = useRoute()
const router = useRouter()
const selectedProfile = ref<MockApplicantProfile | null>(null)
/** CV de la postulación abierta: ya viene en la respuesta, así el detalle lo lista en vez de decir que no hay. */
const selectedCvs = ref<{ id: number; fileName: string | null; meta: string | null }[]>([])
const offer = ref<JobOffer | null>(null)
const applications = ref<ReceivedApplication[]>([])
const loading = ref(true)
const savingId = ref<number | null>(null)
const error = ref<string | null>(null)

const offerId = computed(() => String(route.params.offerId ?? ''))
const subtitle = computed(() => `${applications.value.length} ${applications.value.length === 1 ? 'recibida' : 'recibidas'}`)

const statusLabels = applicationStatusLabels

function allowedNextStatuses(status: ApplicantApplication['estado']) {
  const transitions: Record<ApplicantApplication['estado'], ApplicantApplication['estado'][]> = {
    RECIBIDA: ['REVISADA', 'DESCARTADA'],
    REVISADA: ['CONTACTADA', 'SELECCIONADA', 'DESCARTADA'],
    CONTACTADA: ['SELECCIONADA', 'DESCARTADA'],
    SELECCIONADA: [],
    DESCARTADA: [],
  }
  return [status, ...transitions[status]]
}

function profileFor(application: ReceivedApplication): MockApplicantProfile {
  return {
    id: String(application.id),
    applicantId: application.id,
    fullName: application.fullName,
    email: '',
    phone: application.phone || '',
    initials: application.initials,
    profileName: application.profileName,
    categoryLabel: application.tags[0]?.toUpperCase() || 'PERFIL LABORAL',
    location: application.location || 'San José',
    identityCard: application.identityCard || '',
    age: 0,
    tags: application.tags,
    sectors: application.tags,
    interests: application.tags,
    availability: application.availability,
    license: application.license || 'No informada',
    hasVehicle: application.hasVehicle,
    experienceSummary: application.experienceSummary || '',
    latestJob: application.latestJob || '',
    cvFileName: application.cvFileName || '',
    cvMeta: application.cvMeta || '',
    updatedAt: application.appliedOn,
    hasApplication: true,
    hasCv: application.cvId !== null,
  }
}

function openProfile(application: ReceivedApplication) {
  selectedProfile.value = profileFor(application)
  selectedCvs.value = application.cvId === null
    ? []
    : [{ id: application.cvId, fileName: application.cvFileName, meta: application.cvMeta }]
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const id = Number(offerId.value)
    const [loadedOffer, received] = await Promise.all([
      // 404: no existe o no es del socio (el backend no distingue, para no filtrar ofertas ajenas).
      offerService.get(id).catch((cause: unknown) => {
        if (cause instanceof ApiRequestError && cause.status === 404) return null
        throw cause
      }),
      socioApplicationsService.list(id),
    ])
    offer.value = loadedOffer
    applications.value = received
  } catch (cause) {
    error.value = userFacingError(cause, 'cargar las postulaciones')
  } finally {
    loading.value = false
  }
}

async function updateStatus(application: ReceivedApplication, event: Event) {
  const status = (event.target as HTMLSelectElement).value as ApplicantApplication['estado']
  if (status === application.status) return
  savingId.value = application.id
  error.value = null
  try {
    const updated = await socioApplicationsService.updateStatus(application.id, status)
    application.status = updated.status
  } catch (cause) {
    error.value = userFacingError(cause, 'actualizar el estado de la postulación')
  } finally {
    savingId.value = null
  }
}

async function downloadCv(applicationId: string) {
  try {
    await openCvInNewTab(() => socioApplicationsService.downloadCv(Number(applicationId)))
  } catch (cause) {
    error.value = userFacingError(cause, 'descargar el CV')
  }
}

onMounted(load)
</script>

<template>
  <SocioShell
    v-if="offer"
    active-nav="ofertas"
    :title="`Postulaciones — ${offer.titulo}`"
    :subtitle="subtitle"
  >
    <template #header-actions>
      <AppButton variant="secondary" type="button" @click="router.push({ name: 'socio-mis-ofertas' })">
        <ArrowLeft :size="15" aria-hidden="true" />
        Volver
      </AppButton>
    </template>

    <section class="socio-applications" aria-label="Postulaciones de la oferta">
      <AppAlert v-if="error" tone="error">{{ error }}</AppAlert>
      <article
        v-for="application in applications"
        :key="application.id"
        class="socio-application-card"
      >
        <button type="button" class="socio-application-card__main" @click="openProfile(application)">
          <span class="socio-application-card__avatar" aria-hidden="true">{{ application.initials }}</span>
          <div>
            <h2 class="socio-application-card__heading">{{ application.fullName }}</h2>
            <p class="socio-application-card__text">
              Perfil: {{ application.profileName }}
              <span class="socio-application-card__detail">
                <MapPin class="socio-application-card__icon" :size="15" aria-hidden="true" />
                {{ application.location }}
              </span>
              <span v-if="application.phone" class="socio-application-card__detail">
                <Phone class="socio-application-card__icon" :size="15" aria-hidden="true" />
                {{ application.phone }}
              </span>
            </p>
            <ul class="socio-application-card__list">
              <li v-for="tag in application.tags" :key="tag" class="socio-application-card__item">{{ tag }}</li>
            </ul>
          </div>
        </button>
        <div class="socio-application-card__status" :class="`socio-application-card__status--${application.status.toLowerCase()}`">
          <label class="socio-application-card__status-label">
            <span class="sr-only socio-application-card__status-text">Estado de {{ application.fullName }}</span>
            <select class="socio-application-card__status-select" :value="application.status" :disabled="savingId === application.id" @change="updateStatus(application, $event)">
              <option v-for="status in allowedNextStatuses(application.status)" :key="status" :value="status">{{ statusLabels[status] }}</option>
            </select>
          </label>
          <time class="socio-application-card__status-time">{{ application.appliedOn }}</time>
        </div>
      </article>
      <p v-if="!applications.length" class="socio-applications__empty">Todavía no hay postulaciones para esta oferta.</p>
    </section>

    <template #overlay>
      <ProfileDetailModal
        v-if="selectedProfile"
        :profile="selectedProfile"
        :cvs="selectedCvs"
        @close="selectedProfile = null"
        @download-cv="downloadCv"
      />
    </template>
  </SocioShell>
  <SocioShell
    v-else
    active-nav="ofertas"
    title="Postulaciones"
    :subtitle="loading ? 'Cargando postulaciones...' : error || 'Oferta no encontrada'"
  >
    <template #header-actions>
      <AppButton variant="secondary" type="button" @click="router.push({ name: 'socio-mis-ofertas' })">
        <ArrowLeft :size="15" aria-hidden="true" />
        Volver
      </AppButton>
    </template>
    <AppAlert v-if="error" tone="error">{{ error }}</AppAlert>
    <p v-else-if="loading" class="loading-indicator" role="status">Cargando postulaciones...</p>
  </SocioShell>
</template>

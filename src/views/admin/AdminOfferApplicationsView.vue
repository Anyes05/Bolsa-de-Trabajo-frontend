<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, MapPin, Paperclip, Phone } from 'lucide-vue-next'
import AdminShell from '../../components/admin/AdminShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import { ApiRequestError } from '../../services/http'
import { adminApplicantService } from '../../services/adminApplicantService'
import { offerService } from '../../services/offerService'
import type { JobOffer, ReceivedApplication } from '../../services/types'
import { applicationStatusLabels } from '../../utils/applicationStatus'
import { openCvInNewTab } from '../../utils/openCvInNewTab'
import { userFacingError } from '../../utils/userMessage'

const route = useRoute()
const offer = ref<JobOffer | null>(null)
const applications = ref<ReceivedApplication[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const title = computed(() => offer.value ? `${offer.value.titulo} — Postulaciones` : 'Postulaciones')
const subtitle = computed(() => {
  if (loading.value) return 'Cargando postulaciones...'
  if (!offer.value) return error.value ? 'No se pudieron cargar las postulaciones' : 'Oferta no encontrada'
  const total = applications.value.length
  return `${total} ${total === 1 ? 'postulación recibida' : 'postulaciones recibidas'} · ${offer.value.socioNombre}`
})

/** Un 404 quiere decir que la oferta no existe: se muestra «Oferta no encontrada» en lugar de un error. */
function notFoundAs<T>(fallback: T) {
  return (cause: unknown) => {
    if (cause instanceof ApiRequestError && cause.status === 404) return fallback
    throw cause
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const id = Number(route.params.offerId)
    const [loadedOffer, received] = await Promise.all([
      offerService.get(id).catch(notFoundAs(null)),
      adminApplicantService.listOfferApplications(id).catch(notFoundAs<ReceivedApplication[]>([])),
    ])
    offer.value = loadedOffer
    applications.value = loadedOffer ? received : []
  } catch (cause) {
    error.value = userFacingError(cause, 'cargar las postulaciones')
  } finally {
    loading.value = false
  }
}

type ApplicationWithCv = ReceivedApplication & { cvId: number }

/** El botón del CV solo existe si la postulación lo tiene; así openCv no necesita revisarlo. */
function hasCv(application: ReceivedApplication): application is ApplicationWithCv {
  return application.cvId !== null
}

async function openCv(application: ApplicationWithCv) {
  error.value = null
  try {
    await openCvInNewTab(() => adminApplicantService.downloadCv(application.profileId, application.cvId))
  } catch (cause) {
    error.value = userFacingError(cause, 'abrir el CV')
  }
}

onMounted(load)
</script>

<template>
  <AdminShell active="ofertas" :title="title" :subtitle="subtitle">
    <template #header-actions>
      <RouterLink class="admin-back-button" to="/admin/ofertas">
        <ArrowLeft :size="15" /> Volver
      </RouterLink>
    </template>

    <AppAlert v-if="error" tone="error">{{ error }}</AppAlert>
    <p v-else-if="loading" class="loading-indicator" role="status">Cargando postulaciones...</p>
    <AppAlert v-else-if="!loading && offer && !applications.length" tone="info">Todavía no hay postulaciones para esta oferta.</AppAlert>

    <section v-if="applications.length" class="applications-list" aria-label="Postulaciones de la oferta">
      <article v-for="application in applications" :key="application.id" class="application-card">
        <header class="application-card__header applications-list__application-card-header">
          <span class="application-avatar" aria-hidden="true">{{ application.initials }}</span>
          <div class="application-card__header-box">
            <h2 class="application-card__header-heading applications-list__card-heading">{{ application.fullName }}</h2>
            <p class="application-card__header-text applications-list__card-text">
              <MapPin class="application-card__meta-icon" :size="15" aria-hidden="true" /> {{ application.location || 'Sin zona' }}
              <span v-if="application.phone" class="application-phone applications-list__application-phone">
                <Phone class="application-card__meta-icon" :size="15" aria-hidden="true" /> {{ application.phone }}
              </span>
            </p>
          </div>
          <span class="application-status applications-list__application-status" :class="`application-status--${application.status.toLowerCase()}`">
            {{ applicationStatusLabels[application.status] }}
          </span>
        </header>
        <div class="application-card__body applications-list__application-card-body">
          <strong class="application-profile-title applications-list__application-profile-title">Perfil: {{ application.profileName }}</strong>
          <p class="application-card__body-text applications-list__card-body-text">
            {{ application.experienceSummary || application.latestJob || 'Sin experiencia cargada.' }}
          </p>
          <p class="application-card__body-text applications-list__card-body-text">Se postuló el {{ application.appliedOn }}</p>
          <div v-if="application.tags.length" class="application-tags applications-list__application-tags">
            <span v-for="tag in application.tags" :key="tag" class="application-tags__tag applications-list__tag">{{ tag }}</span>
          </div>
          <button v-if="hasCv(application)" class="application-cv-button applications-list__application-cv-button" type="button" @click="openCv(application)">
            <Paperclip :size="15" aria-hidden="true" /> Ver CV de la postulación
          </button>
          <p v-else class="application-card__body-text applications-list__card-body-text">La postulación no tiene CV adjunto.</p>
        </div>
      </article>
    </section>
  </AdminShell>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { Car, Download, FileText, MapPin, Phone } from 'lucide-vue-next'
import AppButton from '../AppButton.vue'
import { availabilityLabel, type MockApplicantProfile } from '../../data/mockSocioBolsa'
import type { SocioProfileCv } from '../../services/types'

/** Lo que el detalle muestra de cada CV: sirve la lista de la API o el CV que trae una postulación. */
type CvSummary = Pick<SocioProfileCv, 'id' | 'fileName'> & { meta: string | null }

withDefaults(defineProps<{
  profile: MockApplicantProfile
  cvs?: CvSummary[]
  loadingCvs?: boolean
}>(), {
  cvs: () => [],
  loadingCvs: false,
})

const emit = defineEmits<{
  close: []
  downloadCv: [profileId: string, cvId?: number]
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <dialog open class="profile-modal" aria-modal="true" :aria-labelledby="`profile-modal-title-${profile.id}`">
    <div class="profile-modal__backdrop" @click="emit('close')"></div>
    <section class="profile-modal__panel">
      <header class="profile-modal__header">
        <div class="profile-modal__heading">
          <h2 :id="`profile-modal-title-${profile.id}`" class="profile-modal__name">{{ profile.fullName }}</h2>
          <p class="profile-modal__meta">
            <MapPin :size="15" aria-hidden="true" />
            {{ profile.location }}
            <template v-if="profile.phone"> · <Phone :size="15" aria-hidden="true" /> {{ profile.phone }}</template>
            <template v-if="profile.identityCard"> · CI: {{ profile.identityCard }}</template>
            <template v-if="profile.age"> · {{ profile.age }} años</template>
          </p>
          <ul class="profile-modal__pills">
            <li class="profile-modal__pills-item">{{ availabilityLabel[profile.availability] }}</li>
            <li class="profile-modal__pills-item">
              <Car :size="12" aria-hidden="true" />
              {{ profile.hasVehicle ? 'Con vehículo propio' : 'Sin vehículo' }}
            </li>
          </ul>
        </div>
        <span class="profile-modal__category">{{ profile.categoryLabel }}</span>
      </header>

      <div class="profile-modal__body">
        <section class="profile-modal__block">
          <h3 class="profile-modal__block-subheading">Áreas de interés</h3>
          <ul class="profile-modal__tags">
            <li v-for="interest in profile.interests" :key="interest" class="profile-modal__tags-item">{{ interest }}</li>
          </ul>
        </section>

        <section class="profile-modal__block">
          <h3 class="profile-modal__block-subheading">Resumen de experiencia</h3>
          <p class="profile-modal__block-text" :class="{ 'profile-modal__muted': !(profile.hasApplication && profile.experienceSummary) }">
            {{ profile.hasApplication ? (profile.experienceSummary || 'Todavía no informó un resumen de experiencia.') : 'Disponible después de una postulación a una oferta propia.' }}
          </p>
        </section>

        <section class="profile-modal__block">
          <h3 class="profile-modal__block-subheading">Último empleo</h3>
          <p class="profile-modal__block-text" :class="{ 'profile-modal__muted': !(profile.hasApplication && profile.latestJob) }">
            {{ profile.hasApplication ? (profile.latestJob || 'Todavía no informó su último empleo.') : 'Disponible después de una postulación a una oferta propia.' }}
          </p>
        </section>

        <section class="profile-modal__block">
          <h3 class="profile-modal__block-subheading">Currículums vitae adjuntos</h3>
          <p v-if="loadingCvs" class="loading-indicator profile-modal__block-text" role="status">Cargando CVs...</p>
          <p v-else-if="profile.hasApplication && !cvs.length" class="profile-modal__block-text">No se adjuntaron CVs a este perfil.</p>
          <div v-for="cv in cvs" :key="cv.id" class="profile-modal__cv">
            <div class="profile-modal__cv-file">
              <span class="profile-modal__cv-icon" aria-hidden="true">
                <FileText :size="18" />
              </span>
              <div>
                <strong class="profile-modal__cv-file-name">{{ cv.fileName || 'CV asociado al perfil' }}</strong>
                <small class="profile-modal__cv-file-note">{{ cv.meta }}</small>
              </div>
            </div>
            <AppButton class="profile-modal__cv-app-button" variant="secondary" type="button" @click="emit('downloadCv', profile.id, cv.id)">
              <Download :size="14" aria-hidden="true" />
              Descargar CV
            </AppButton>
          </div>
          <div v-if="!profile.hasApplication" class="profile-modal__cv">
            <div class="profile-modal__cv-file">
              <span class="profile-modal__cv-icon" aria-hidden="true"><FileText :size="18" /></span>
              <div><strong class="profile-modal__cv-file-name">CV asociado al perfil</strong><small class="profile-modal__cv-file-note">Disponible después de una postulación a una oferta propia</small></div>
            </div>
          </div>
          <div v-if="profile.hasApplication && !cvs.length && !loadingCvs" class="profile-modal__cv">
            <div class="profile-modal__cv-file">
              <span class="profile-modal__cv-icon" aria-hidden="true"><FileText :size="18" /></span>
              <div><strong class="profile-modal__cv-file-name">{{ profile.cvFileName || 'CV asociado al perfil' }}</strong><small class="profile-modal__cv-file-note">{{ profile.cvMeta || 'No se adjuntó un CV' }}</small></div>
            </div>
            <AppButton class="profile-modal__cv-app-button" variant="secondary" type="button" :disabled="!profile.hasCv" @click="emit('downloadCv', profile.id)">
              <Download :size="14" aria-hidden="true" /> Descargar CV
            </AppButton>
          </div>
        </section>
      </div>

      <footer class="profile-modal__actions">
        <AppButton class="profile-modal__actions-app-button" variant="secondary" type="button" @click="emit('close')">Cerrar</AppButton>
      </footer>
    </section>
  </dialog>
</template>

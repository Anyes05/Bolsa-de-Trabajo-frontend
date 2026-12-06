<script setup lang="ts">
import { ChevronDown, Mail, Phone } from 'lucide-vue-next'
import AppButton from '../AppButton.vue'
import ProfileAvatar from '../ProfileAvatar.vue'
import type { MockApplicantProfile } from '../../data/mockSocioBolsa'
import ProfileCard from './ProfileCard.vue'

withDefaults(defineProps<{
  applicant: {
    id: number
    fullName: string
    email: string
    phone?: string
    initials: string
    profiles: MockApplicantProfile[]
    estado?: 'ACTIVO' | 'INACTIVO'
    estadoDetalle?: string
    busquedaPausada?: boolean
  }
  expanded: boolean
  showEstado?: boolean
  showContact?: boolean
}>(), {
  showEstado: false,
  showContact: true,
})

const emit = defineEmits<{
  toggle: []
  view: [profile: MockApplicantProfile]
  contact: []
}>()
</script>

<template>
  <article class="applicant-group-card">
    <header class="applicant-group-card__header">
      <ProfileAvatar class="applicant-group-card__avatar applicant-group-card__header-avatar" :src="applicant.profiles[0]?.fotoUrl" :initials="applicant.initials" />
      <div class="applicant-group-card__identity">
        <h3 class="applicant-group-card__header-subheading">
          {{ applicant.fullName }}
          <span
            v-if="showEstado && applicant.estado"
            class="applicant-group-card__badge"
            :class="applicant.estado === 'ACTIVO'
              ? 'applicant-group-card__badge--activo'
              : 'applicant-group-card__badge--inactivo'"
            :title="applicant.estadoDetalle || undefined"
          >
            {{ applicant.busquedaPausada ? 'Búsqueda pausada' : applicant.estado === 'ACTIVO' ? 'Activo' : 'Inactivo' }}
          </span>
        </h3>
        <a class="applicant-group-card__contact applicant-group-card__header-link" :href="`mailto:${applicant.email}`">
          <Mail class="applicant-group-card__contact-icon" :size="15" aria-hidden="true" />{{ applicant.email }}
        </a>
        <a
          v-if="applicant.phone"
          class="applicant-group-card__contact applicant-group-card__header-link"
          :href="`tel:${applicant.phone.replace(/\s+/g, '')}`"
        >
          <Phone class="applicant-group-card__contact-icon" :size="15" aria-hidden="true" />{{ applicant.phone }}
        </a>
        <span v-else class="applicant-group-card__contact applicant-group-card__contact--muted">
          <Phone class="applicant-group-card__contact-icon" :size="15" aria-hidden="true" />Sin teléfono
        </span>
      </div>
      <span class="applicant-group-card__count applicant-group-card__header-avatar">
        {{ applicant.profiles.length }} {{ applicant.profiles.length === 1 ? 'perfil' : 'perfiles' }}
      </span>
    </header>
    <footer class="applicant-group-card__actions">
      <AppButton class="applicant-group-card__actions-app-button" variant="secondary" type="button" @click="emit('toggle')">
        Ver sus perfiles <ChevronDown class="applicant-group-card__chevron" :size="15" :class="{ 'applicant-group-card__chevron--open': expanded }" />
      </AppButton>
      <AppButton v-if="showContact" class="applicant-group-card__actions-app-button" variant="primary" type="button" @click="emit('contact')">
        <Mail :size="14" aria-hidden="true" /> Contactar
      </AppButton>
    </footer>
    <div v-if="expanded" class="applicant-group-card__profiles">
      <ProfileCard v-for="profile in applicant.profiles" :key="profile.id" :profile="profile" @view="emit('view', profile)" />
    </div>
  </article>
</template>

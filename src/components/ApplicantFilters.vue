<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'
import { availabilityLabel, type Availability } from '../data/mockSocioBolsa'

defineProps<{
  sectorOptions: string[]
  availabilityOptions: string[]
  loading: boolean
  hasFilters: boolean
}>()
defineEmits<{ clear: [] }>()
const search = defineModel<string>('search', { required: true })
const selectedSector = defineModel<string>('selectedSector', { required: true })
const selectedAvailability = defineModel<string>('selectedAvailability', { required: true })
const selectedLicense = defineModel<string>('selectedLicense', { required: true })

/** El servidor manda el código (FULL_TIME…); se muestra con el mismo rótulo que las tarjetas de la bolsa. */
function availabilityText(code: string) {
  return availabilityLabel[code as Availability] ?? code
}
</script>

<template>
  <div class="applicant-toolbar admin-applicant-filters" role="search" aria-label="Buscar y filtrar postulantes">
    <label class="applicant-search admin-applicant-filters__applicant-search">
      <Search :size="17" />
      <input v-model="search" class="applicant-search__input" aria-label="Buscar por nombre, correo, cédula o perfil" placeholder="Buscar por nombre, correo, cédula o perfil...">
    </label>
    <label class="admin-applicant-filter">Rubro
      <select v-model="selectedSector" class="admin-applicant-filter__select" :disabled="loading">
        <option value="">Todos los rubros</option>
        <option v-for="sector in sectorOptions" :key="sector" :value="sector">{{ sector }}</option>
      </select>
    </label>
    <label class="admin-applicant-filter">Disponibilidad
      <select v-model="selectedAvailability" class="admin-applicant-filter__select" :disabled="loading">
        <option value="">Todas las disponibilidades</option>
        <option v-for="availability in availabilityOptions" :key="availability" :value="availability">{{ availabilityText(availability) }}</option>
      </select>
    </label>
    <label class="admin-applicant-filter">Libreta
      <select v-model="selectedLicense" class="admin-applicant-filter__select" :disabled="loading">
        <option value="">Todos</option>
        <option value="yes">Tiene libreta</option>
        <option value="no">No tiene libreta</option>
      </select>
    </label>
    <button class="admin-applicant-clear" type="button" title="Limpiar búsqueda y filtros" aria-label="Limpiar búsqueda y filtros" :disabled="!hasFilters" @click="$emit('clear')"><X :size="17" /></button>
  </div>
</template>

<style scoped>
@layer blocks {
  .applicant-toolbar.admin-applicant-filters { display: flex; flex-wrap: wrap; align-items: flex-end !important; gap: 12px; }
  .admin-applicant-filters__applicant-search { flex: 2 1 260px; min-width: 0; height: 40px; margin: 0; box-sizing: border-box; }
  .admin-applicant-filter { display: grid; flex: 1 1 170px; min-width: 0; gap: 6px; color: var(--t-fg-526159); font-size: 12px; font-weight: 600; }
  .admin-applicant-filter__select { width: 100%; min-width: 0; height: 40px; padding: 0 10px; border: 1px solid var(--t-line-dfe5eb); border-radius: 6px; background: var(--t-bg-ffffff); color: var(--t-fg-34473b); font-family: var(--font-family); font-size: var(--text-md); font-weight: 400; text-overflow: ellipsis; }
  .admin-applicant-clear { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 40px; height: 40px; padding: 0; border: 1px solid var(--t-line-dfe5eb); border-radius: 6px; background: var(--t-bg-ffffff); color: var(--t-fg-526159); cursor: pointer; }
  .admin-applicant-filter__select:focus-visible, .admin-applicant-clear:focus-visible { outline: 2px solid var(--t-line-07974e); outline-offset: 2px; }
  .admin-applicant-clear:disabled { opacity: .5; cursor: not-allowed; }
  @media (max-width: 650px) {
    .applicant-toolbar.admin-applicant-filters { flex-direction: row; }
    .admin-applicant-filters__applicant-search { flex-basis: 100%; }
  }
}
</style>

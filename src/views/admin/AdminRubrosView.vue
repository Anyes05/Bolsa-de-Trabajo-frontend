<script setup lang="ts">
import { Pencil, Plus, Search, Tags } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import AdminShell from '../../components/admin/AdminShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import PaginationBar from '../../components/PaginationBar.vue'
import { useServerList } from '../../composables/useServerList'
import { emptyPage } from '../../services/pagination'
import { rubroService, type RubroAdmin, type RubroPage } from '../../services/rubroService'
import { userFacingError } from '../../utils/userMessage'

const query = ref('')
const error = ref('')
const formBusy = ref(false)
const formError = ref('')
const showForm = ref(false)
const editing = ref<RubroAdmin | null>(null)
const form = reactive({ nombreRubro: '' })

// Búsqueda y paginación: las resuelve el backend.
const listado = useServerList<RubroPage>({
  fetch: (page) => rubroService.list({ incluirInactivos: true, q: query.value, page }),
  search: query,
  initial: { pagina: emptyPage(), activos: 0 },
  onError: (exception) => { error.value = userFacingError(exception, 'cargar los rubros') },
})
const filtered = computed(() => listado.data.value.pagina.content)
const activos = computed(() => listado.data.value.activos)
const busy = computed(() => listado.loading.value)

onMounted(load)

function load(page = listado.page.value) {
  error.value = ''
  return listado.load(page)
}

function openCreate() {
  editing.value = null
  form.nombreRubro = ''
  formError.value = ''
  showForm.value = true
}

function openEdit(rubro: RubroAdmin) {
  editing.value = rubro
  form.nombreRubro = rubro.nombreRubro
  formError.value = ''
  showForm.value = true
}

function closeForm() {
  showForm.value = false
  editing.value = null
  form.nombreRubro = ''
  formError.value = ''
}

async function save() {
  const nombre = form.nombreRubro.trim()
  if (!nombre) {
    formError.value = 'Ingresa el nombre del rubro.'
    return
  }
  formBusy.value = true
  formError.value = ''
  try {
    if (editing.value) await rubroService.update(editing.value.id, nombre)
    else await rubroService.create(nombre)
    closeForm()
    // El orden y la página los define el servidor: se recarga la página actual.
    await load()
  } catch (exception) {
    formError.value = userFacingError(exception, 'guardar el rubro')
  } finally {
    formBusy.value = false
  }
}

async function toggleActivo(rubro: RubroAdmin) {
  error.value = ''
  try {
    await rubroService.setActivo(rubro.id, !rubro.activo)
    await load()
  } catch (exception) {
    error.value = userFacingError(exception, 'actualizar el rubro')
  }
}
</script>

<template>
  <AdminShell active="rubros" title="Gestión de Rubros" subtitle="Catálogo usado por socios, ofertas y postulantes">
    <div class="company-actions">
      <button class="company-button company-button--primary company-actions__company-button" type="button" @click="openCreate">
        <Plus :size="16" /> Nuevo Rubro
      </button>
    </div>

    <section class="company-search-card">
      <label class="company-search">
        <Search :size="17" />
        <input v-model="query" class="company-search__input" placeholder="Buscar rubro...">
      </label>
      <span class="company-search-card__summary">{{ activos }} activos · {{ listado.data.value.pagina.totalElements }} listados</span>
    </section>

    <AppAlert v-if="error">{{ error }}</AppAlert>
    <p v-else-if="busy && !filtered.length" class="loading-indicator company-empty" role="status">Cargando rubros...</p>
    <p v-else-if="!filtered.length" class="company-empty">No hay rubros para mostrar.</p>

    <section v-else class="company-table-card">
      <div class="company-table-wrap">
        <table class="company-table">
          <thead class="company-table__head">
            <tr>
              <th class="company-table__header-cell">Rubro</th>
              <th class="company-table__header-cell">Estado</th>
              <th class="company-table__header-cell">Activo</th>
              <th class="company-table__header-cell">Acciones</th>
            </tr>
          </thead>
          <tbody class="company-table__tbody">
            <tr v-for="rubro in filtered" :key="rubro.id" class="company-table__row">
              <td class="company-table__name company-table__cell company-table__cell--title">
                <strong class="company-table__name-value">{{ rubro.nombreRubro }}</strong>
                <small class="company-table__name-note">ID {{ rubro.id }}</small>
              </td>
              <td class="company-table__cell" data-label="Estado">
                <span class="cash-status" :class="rubro.activo ? 'cash-status--green' : 'cash-status--red'">
                  {{ rubro.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>
              <td class="company-table__cell" data-label="Activo">
                <button
                  class="company-toggle"
                  :class="{ 'company-toggle--on': rubro.activo }"
                  type="button"
                  :aria-label="rubro.activo ? 'Desactivar rubro' : 'Activar rubro'"
                  @click="toggleActivo(rubro)"
                >
                  <i class="company-toggle__knob" />
                </button>
              </td>
              <td class="company-table__cell">
                <button class="company-edit" type="button" @click="openEdit(rubro)">
                  <Pencil :size="12" /> Editar
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PaginationBar
        :page="listado.page.value"
        :total-pages="listado.data.value.pagina.totalPages"
        :total-elements="listado.data.value.pagina.totalElements"
        :loading="busy"
        label="Paginación de rubros"
        @change="listado.goTo"
      />
    </section>

    <div v-if="showForm" class="admin-modal" role="dialog" aria-modal="true">
      <button class="admin-modal__backdrop" type="button" aria-label="Cerrar" @click="closeForm" />
      <section class="new-company-card admin-modal__card rubro-form-card">
        <header class="new-company-card__header">
          <h2 class="new-company-card__header-heading">
            <Tags :size="18" aria-hidden="true" />
            {{ editing ? 'Editar rubro' : 'Nuevo rubro' }}
          </h2>
          <p class="new-company-card__header-text">Este catálogo alimenta socios, ofertas laborales y perfiles de postulantes.</p>
        </header>
        <form class="new-company-form" @submit.prevent="save">
          <label class="new-company-form__wide new-company-form__label">Nombre del rubro *
            <input v-model="form.nombreRubro" class="new-company-form__input" required maxlength="100" placeholder="Ej: Atención al Cliente">
          </label>
          <AppAlert v-if="formError">{{ formError }}</AppAlert>
          <footer class="new-company-form__footer">
            <button class="new-company-cancel new-company-form__footer-button" type="button" @click="closeForm">Cancelar</button>
            <button class="new-company-submit new-company-form__footer-button" type="submit" :disabled="formBusy" :class="{ 'loading-indicator': formBusy }" :aria-busy="formBusy || undefined">
              {{ formBusy ? 'Guardando...' : (editing ? 'Guardar cambios' : 'Crear rubro') }}
            </button>
          </footer>
        </form>
      </section>
    </div>
  </AdminShell>
</template>

<style scoped>
@layer blocks {
  .rubro-form-card {
    width: min(100%, 520px);
  }

  .new-company-card__header-heading {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
}
</style>

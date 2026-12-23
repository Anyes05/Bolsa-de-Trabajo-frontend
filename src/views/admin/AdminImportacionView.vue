<script setup lang="ts">
import { FileSpreadsheet, Upload, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import AdminShell from '../../components/admin/AdminShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import { socioService, type ImportacionFila, type ImportacionPreview, type ImportacionResultado } from '../../services/socioService'
import { labelsCamposFicticios } from '../../utils/camposFicticios'
import { userFacingError } from '../../utils/userMessage'

const fileInput = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const preview = ref<ImportacionPreview | null>(null)
const resultado = ref<ImportacionResultado | null>(null)
const error = ref('')
const busy = ref(false)
const importing = ref(false)

const canImport = computed(() => Boolean(file.value && preview.value && preview.value.resumen.importables > 0 && !busy.value && !importing.value))
const canCancel = computed(() => Boolean((file.value || preview.value) && !busy.value && !importing.value && !resultado.value))

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  file.value = input.files?.[0] ?? null
  preview.value = null
  resultado.value = null
  error.value = ''
}

function cancelarSubida() {
  if (busy.value || importing.value) return
  file.value = null
  preview.value = null
  resultado.value = null
  error.value = ''
  if (fileInput.value) fileInput.value.value = ''
}

function estadoTone(estado: string) {
  if (estado === 'IMPORTABLE') return 'green'
  if (estado === 'DUPLICADO') return 'yellow'
  if (estado === 'INACTIVO') return 'red'
  return 'red'
}

function estadoLabel(estado: string) {
  if (estado === 'IMPORTABLE') return 'Se va a importar'
  if (estado === 'INACTIVO') return 'Inactivo'
  if (estado === 'DUPLICADO') return 'Duplicado'
  return 'Error'
}

async function runPreview() {
  if (!file.value) {
    error.value = 'Seleccioná un archivo Excel (.xlsx o .xls).'
    return
  }
  busy.value = true
  error.value = ''
  resultado.value = null
  try {
    preview.value = await socioService.previewImportacion(file.value)
  } catch (exception) {
    preview.value = null
    error.value = userFacingError(exception, 'previsualizar el Excel')
  } finally {
    busy.value = false
  }
}

async function confirmar() {
  if (!file.value || !canImport.value) return
  importing.value = true
  error.value = ''
  try {
    resultado.value = await socioService.confirmarImportacion(file.value)
  } catch (exception) {
    error.value = userFacingError(exception, 'importar los socios')
  } finally {
    importing.value = false
  }
}

function ficticios(fila: ImportacionFila) {
  return labelsCamposFicticios(fila.camposFicticios)
}
</script>

<template>
  <AdminShell
    active="importacion"
    title="Carga masiva de socios"
    subtitle="Subí el padrón Excel, revisá los datos provisionales y confirmá la importación"
  >
    <section class="fee-panel fee-current">
      <div class="fee-current__intro">
        <h2 class="fee-current__heading">1. Subir Excel</h2>
        <p class="fee-current__intro-text">
          La primera fila tiene que ser el encabezado (razón social, dirección, celular, localidad, giro, mail, RUT, BPS, inicio, fecha de afiliación).
          WhatsApp, lista de difusión, mes y número se ignoran. Los campos vacíos se completan con datos provisionales bien marcados.
          Las celdas o filas en rojo del Excel son socios inactivos: se importan igual, pero quedan dados de baja.
        </p>
      </div>
      <label class="import-file">
        <FileSpreadsheet :size="18" />
        <input ref="fileInput" class="import-file__input" type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" @change="onFileChange">
        <span>{{ file ? file.name : 'Elegir archivo .xlsx' }}</span>
      </label>
      <div class="import-actions">
        <button class="fee-save fee-panel__fee-save" type="button" :disabled="!file || busy || importing" :class="{ 'loading-indicator': busy }" :aria-busy="busy || undefined" @click="runPreview">
          <Upload v-if="!busy" :size="16" /> {{ busy ? 'Leyendo...' : 'Previsualizar' }}
        </button>
        <button v-if="canCancel" class="import-cancel" type="button" @click="cancelarSubida">
          <X :size="16" /> Cancelar subida
        </button>
      </div>
    </section>

    <AppAlert v-if="error">{{ error }}</AppAlert>

    <section v-if="preview" class="fee-panel">
      <div class="fee-panel__intro">
        <h2 class="fee-panel__step-heading">2. Previsualización</h2>
        <p class="fee-panel__intro-text">
          Revisá qué se va a crear. Los duplicados y las filas sin razón social no se importan.
          Las etiquetas amarillas son los campos que no venían en el Excel y se van a completar con datos provisionales.
          El estado rojo <strong>Inactivo</strong> es un socio pintado en rojo en el Excel: se crea, pero no puede entrar al sistema.
        </p>
      </div>
      <div class="import-stats">
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.total }}</strong><span class="import-stats__label">Filas</span></article>
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.importables }}</strong><span class="import-stats__label">A importar</span></article>
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.conFicticios }}</strong><span class="import-stats__label">Con datos provisionales</span></article>
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.duplicados }}</strong><span class="import-stats__label">Duplicados</span></article>
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.inactivos ?? 0 }}</strong><span class="import-stats__label">Inactivos</span></article>
        <article class="import-stats__article"><strong class="import-stats__value">{{ preview.resumen.errores }}</strong><span class="import-stats__label">Errores</span></article>
      </div>
      <div class="cash-table-wrap">
        <table class="cash-table">
          <thead class="cash-table__head">
            <tr>
              <th class="cash-table__header-cell">Fila</th>
              <th class="cash-table__header-cell">Estado</th>
              <th class="cash-table__header-cell">Razón social</th>
              <th class="cash-table__header-cell">BPS</th>
              <th class="cash-table__header-cell">RUT</th>
              <th class="cash-table__header-cell">Campos provisionales</th>
              <th class="cash-table__header-cell">Motivo</th>
            </tr>
          </thead>
          <tbody class="cash-table__tbody">
            <tr v-for="fila in preview.filas" :key="fila.filaExcel" class="cash-table__row">
              <td class="cash-table__cell" data-label="Fila">{{ fila.filaExcel }}</td>
              <td class="cash-table__cell" data-label="Estado">
                <span class="cash-status" :class="`cash-status--${estadoTone(fila.estado)}`">
                  {{ estadoLabel(fila.estado) }}
                </span>
              </td>
              <td class="cash-table__cell cash-table__cell--wide" data-label="Razón social">{{ fila.razonSocial || '—' }}</td>
              <td class="cash-table__cell" data-label="BPS">{{ fila.bps || '—' }}</td>
              <td class="cash-table__cell" data-label="RUT">{{ fila.rut || '—' }}</td>
              <td class="cash-table__cell cash-table__cell--wide" data-label="Campos provisionales">
                <span v-if="ficticios(fila).length" class="import-tags">
                  <b v-for="label in ficticios(fila)" :key="label" class="import-tags__tag">{{ label }}</b>
                </span>
                <span v-else>—</span>
              </td>
              <td class="cash-table__cell cash-table__cell--wide" data-label="Motivo">{{ fila.motivo || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="import-actions">
        <button class="fee-save" type="button" :disabled="!canImport" :class="{ 'loading-indicator': importing }" :aria-busy="importing || undefined" @click="confirmar">
          {{ importing ? 'Importando...' : `Confirmar importación (${preview.resumen.importables})` }}
        </button>
        <button v-if="!resultado" class="import-cancel" type="button" :disabled="busy || importing" @click="cancelarSubida">
          <X :size="16" /> Cancelar subida
        </button>
      </div>
    </section>

    <section v-if="resultado" class="fee-panel">
      <div class="fee-panel__intro">
        <h2 class="fee-panel__step-heading">3. Resultado</h2>
        <p class="fee-panel__intro-text">
          Se crearon <strong>{{ resultado.resumen.creados }}</strong> socios
          <template v-if="resultado.resumen.inactivos"> ({{ resultado.resumen.inactivos }} inactivos)</template>.
          Quedan visibles en Gestión de Socios y en Caja. Los inactivos no pueden entrar; el resto tampoco hasta que completes BPS y email reales y habilites el ingreso.
        </p>
      </div>
      <div class="import-actions">
        <button class="import-cancel" type="button" @click="cancelarSubida">
          <X :size="16" /> Nueva carga
        </button>
      </div>
    </section>
  </AdminShell>
</template>

<style scoped>
@layer blocks {
  .import-file {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin: 8px 0 16px;
    padding: 10px 14px;
    border: 1px dashed var(--t-line-b7c4bc);
    border-radius: 10px;
    color: var(--t-fg-445249);
    font-weight: 600;
    cursor: pointer;
  }

  .import-file__input {
    display: none;
  }

  .import-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 12px;
    margin: 16px 0 20px;
  }

  .import-stats__article {
    padding: 12px 14px;
    border: 1px solid var(--t-line-e4e9ee);
    border-radius: 10px;
    background: var(--t-bg-ffffff);
  }

  .import-stats__value {
    display: block;
    color: var(--t-fg-0a7a3e);
    font-size: 1.4rem;
  }

  .import-stats__label {
    color: var(--t-fg-5a6870);
    font-size: 0.85rem;
  }

  .import-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .import-tags__tag {
    padding: 3px 7px;
    border-radius: 999px;
    background: var(--t-bg-fef9c3);
    color: var(--t-fg-854d0e);
    font-size: 11px;
    font-weight: 700;
  }

  .import-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 16px;
    align-items: center;
  }

  .fee-save {
    margin-top: 0;
  }

  .import-cancel {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 10px 14px;
    border: 1px solid var(--t-line-c9d4cc);
    border-radius: 10px;
    background: var(--t-bg-ffffff);
    color: var(--t-fg-445249);
    font-weight: 600;
    cursor: pointer;
  }

  .import-cancel:hover:not(:disabled) {
    background: var(--t-bg-f4f7f5);
  }

  .import-cancel:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  @media (max-width: 800px) {
    .import-stats {
      grid-template-columns: 1fr 1fr;
    }
  }
}
</style>

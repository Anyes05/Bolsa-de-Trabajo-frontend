<script setup lang="ts">
import { AlertCircle, CheckCircle2, Clock3, Download, LockKeyhole, Pencil, Plus, Save, Search, Trash2, UsersRound, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AdminShell from '../../components/admin/AdminShell.vue'
import AppAlert from '../../components/AppAlert.vue'
import PaginationBar from '../../components/PaginationBar.vue'
import { SEARCH_DEBOUNCE_MS, useServerList } from '../../composables/useServerList'
import { cajaService } from '../../services/cajaService'
import { cajaExcelService } from '../../services/cajaExcelService'
import { emptyPage, type Page } from '../../services/pagination'
import { estadoMorosidadLabel, estadoMorosidadTone } from '../../services/socioService'
import type { CajaResumen, CuentaCaja, EstadoMorosidad, HistorialCaja, MetodoPago, ReintegroProgramado } from '../../services/types'
import { nextCajaFilterFromMetric, type CajaFilter } from '../../utils/cajaFilters'
import { userFacingError } from '../../utils/userMessage'
import { cajaExportRangeError } from '../../utils/cajaExportRange'

const resumen = ref<CajaResumen | null>(null)
const query = ref('')
const filter = ref<CajaFilter>('TODOS')
const error = ref('')
const resumenBusy = ref(false)
const exporting = ref(false)
const exportOpen = ref(false)
const exportStates = ref<EstadoMorosidad[]>(['AL_DIA', 'MOROSO', 'INACTIVO'])
const exportMode = ref<'TODOS' | 'SELECCIONADOS'>('TODOS')
const exportSearch = ref('')
const exportSelectedIds = ref<number[]>([])
const exportError = ref('')
const exportFrom = ref('')
const exportTo = ref('')
const exportRangeError = computed(() => cajaExportRangeError({ desde: exportFrom.value, hasta: exportTo.value }))
const selectedCompany = ref<CuentaCaja | null>(null)
const selectedHistory = ref<HistorialCaja | null>(null)
const historyBusy = ref(false)
let historyRevision = 0
const historyError = ref('')
const historyFrom = ref('')
const historyTo = ref('')
const paymentMethod = ref<MetodoPago>('EFECTIVO')
const receivedAmount = ref('')
const chargeHistory = ref<HistorialCaja | null>(null)
const chargeLoading = ref(false)
const expenseCompany = ref<CuentaCaja | null>(null)
const expenseTab = ref<'GASTOS' | 'RECURRENTES'>('GASTOS')
const expenseConcept = ref('')
const expenseAmount = ref('')
const expenseRecurring = ref(false)
const expenseBusy = ref(false)
const expenseLoading = ref(false)
const expenseError = ref('')
const expenseSuccess = ref('')
const programmed = ref<ReintegroProgramado[]>([])
const programmedEditing = ref<ReintegroProgramado | null>(null)
const programmedToDelete = ref<number | null>(null)
const externalReference = ref('')
const paymentNotes = ref('')
const chargeBusy = ref(false)
const chargeError = ref('')

const filters: Array<{ key: CajaFilter; label: string }> = [
  { key: 'TODOS', label: 'Todos' },
  { key: 'AL_DIA', label: 'Al día' },
  { key: 'DEUDA', label: 'Con deuda' },
  { key: 'INACTIVO', label: 'Inactivo' },
]

const paymentMethods: Array<{ key: MetodoPago; label: string }> = [
  { key: 'EFECTIVO', label: 'Efectivo' },
  { key: 'TRANSFERENCIA', label: 'Transferencia' },
  { key: 'COBRADOR', label: 'Cobrador' },
]

const metrics = computed(() => [
  { label: 'Total Socios', value: resumen.value?.totalSocios ?? 0, icon: UsersRound, tone: 'blue', filterKey: 'TODOS' as CajaFilter },
  { label: 'Al Día', value: resumen.value?.alDia ?? 0, icon: CheckCircle2, tone: 'green', filterKey: 'AL_DIA' as CajaFilter },
  { label: 'Pendiente', value: resumen.value?.pendiente ?? 0, icon: Clock3, tone: 'orange', filterKey: 'DEUDA' as CajaFilter },
  { label: 'Inactivos', value: resumen.value?.inactivos ?? 0, icon: AlertCircle, tone: 'red', filterKey: 'INACTIVO' as CajaFilter },
])

function applyMetricFilter(next: CajaFilter) {
  filter.value = nextCajaFilterFromMetric(filter.value, next)
}

// Búsqueda, filtro y paginación de cuentas: los resuelve el backend.
const cuentas = useServerList<Page<CuentaCaja>>({
  fetch: (page) => cajaService.listarCuentas({ q: query.value, filtro: filter.value, page }),
  filters: [filter],
  search: query,
  initial: emptyPage(),
  onError: (exception) => { error.value = userFacingError(exception, 'cargar el control de caja') },
})
const companies = computed(() => cuentas.data.value.content)
const busy = computed(() => resumenBusy.value || cuentas.loading.value)

// El monto no deshabilita «Confirmar Cobro»: si está mal, el clic muestra qué corregir (CS13).
const canCharge = computed(() => !!selectedCompany.value && !!chargeHistory.value
  && canChargeCompany(chargeHistory.value) && !chargeLoading.value)

// El aviso aparece cuando el admin terminó de escribir el monto o intentó confirmar, no al abrir el cobro.
const amountTouched = ref(false)

/** CS13: dice qué está mal en el monto recibido; vacío si es válido. */
const amountError = computed(() => {
  const value = String(receivedAmount.value).trim()
  if (!value) return 'Ingresá el monto recibido.'
  const amount = Number(value)
  if (!(amount > 0)) return 'El monto tiene que ser mayor a cero.'
  if (amount >= 10000000000) return 'El monto no puede superar $ 9.999.999.999,99.'
  if (!validAmount(value)) return 'El monto admite hasta dos decimales.'
  return ''
})
const showAmountError = computed(() => amountTouched.value && !!amountError.value)

// Exportación: el servidor filtra por estados (elegibles) y por estados + búsqueda (candidatos).
const exportEligible = ref<CuentaCaja[]>([])
const exportCandidates = ref<CuentaCaja[]>([])
const exportLoading = ref(false)
let exportRevision = 0
let exportSearchTimer: ReturnType<typeof globalThis.setTimeout> | undefined

async function loadExportOptions() {
  const revision = ++exportRevision
  exportLoading.value = true
  exportError.value = ''
  try {
    const states = [...exportStates.value]
    const [eligible, candidates] = await Promise.all([
      cajaService.cuentasExportacion(states),
      exportSearch.value.trim() ? cajaService.cuentasExportacion(states, exportSearch.value) : null,
    ])
    if (revision !== exportRevision) return
    exportEligible.value = eligible
    exportCandidates.value = candidates ?? eligible
    const eligibleIds = new Set(eligible.map((company) => company.socioId))
    exportSelectedIds.value = exportSelectedIds.value.filter((id) => eligibleIds.has(id))
  } catch (exception) {
    if (revision === exportRevision) exportError.value = userFacingError(exception, 'cargar los socios a exportar')
  } finally {
    if (revision === exportRevision) exportLoading.value = false
  }
}

watch(exportStates, () => { if (exportOpen.value) void loadExportOptions() })
watch(exportSearch, () => {
  if (!exportOpen.value) return
  if (exportSearchTimer) globalThis.clearTimeout(exportSearchTimer)
  exportSearchTimer = globalThis.setTimeout(() => { void loadExportOptions() }, SEARCH_DEBOUNCE_MS)
})
onBeforeUnmount(() => { if (exportSearchTimer) globalThis.clearTimeout(exportSearchTimer) })

const exportCompanies = computed(() => {
  if (exportMode.value === 'TODOS') return exportEligible.value
  const selected = new Set(exportSelectedIds.value)
  return exportEligible.value.filter((company) => selected.has(company.socioId))
})
const exportAllVisibleSelected = computed(() => exportCandidates.value.length > 0
  && exportCandidates.value.every((company) => exportSelectedIds.value.includes(company.socioId)))
const exportSomeVisibleSelected = computed(() => !exportAllVisibleSelected.value
  && exportCandidates.value.some((company) => exportSelectedIds.value.includes(company.socioId)))
const balanceAfterPayment = computed(() => {
  const currentBalance = chargeHistory.value?.saldo ?? 0
  const paymentAmount = Number(receivedAmount.value || 0)
  return Math.round((currentBalance - paymentAmount) * 100) / 100
})

const historyRangeInvalid = computed(() => !!historyFrom.value && !!historyTo.value
  && historyFrom.value > historyTo.value)

const historyMovements = computed(() => {
  if (historyRangeInvalid.value) return []
  return (selectedHistory.value?.movimientos ?? [])
    .filter((movement) => {
      const date = movement.fecha.slice(0, 10)
      return (!historyFrom.value || date >= historyFrom.value)
        && (!historyTo.value || date <= historyTo.value)
    })
    .reverse()
})

/** Recurrentes mensuales (pestaña "Reintegros recurrentes"). */
const programmedRecurring = computed(() => programmed.value.filter((entry) => !entry.unico))
/** Cargos únicos que se emiten con la próxima facturación (mes vencido). */
const programmedPending = computed(() => programmed.value.filter((entry) => entry.unico))

/** Mes (YYYY-MM) de la próxima facturación: el 1° del mes siguiente al actual. */
const nextBillingLabel = computed(() => {
  const today = new Date()
  const next = new Date(today.getFullYear(), today.getMonth() + 1, 1)
  return next.toLocaleDateString('es-UY', { day: 'numeric', month: 'long' })
})

const chargeTotals = computed(() => {
  const today = new Date()
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const history = chargeHistory.value?.movimientos ?? []
  // Mes vencido: el período a cobrar es el último facturado (la cuota del mes anterior se
  // emite el 1° de este mes, con sus reintegros), no el mes calendario en curso.
  const billedMonth = history
    .filter((entry) => entry.tipo !== 'PAGO')
    .map((entry) => entry.fecha.slice(0, 7))
    .reduce((latest, month) => (month > latest ? month : latest), '') || currentMonth
  const entries = history
    .filter((entry) => entry.fecha.slice(0, 7) === billedMonth)
  const pendingCents = (type: 'CUOTA' | 'REINTEGRO') => entries
    .filter((entry) => entry.tipo === type)
    .reduce((sum, entry) => sum + Math.round(entry.pendiente * 100), 0)
  const cuotaCents = pendingCents('CUOTA')
  const reintegroCents = pendingCents('REINTEGRO')
  return {
    cuotaEmitida: entries.some((entry) => entry.tipo === 'CUOTA'),
    cuotaAnteriorPaga: history.some((entry) => entry.tipo === 'CUOTA'
      && entry.fecha.slice(0, 7) < billedMonth && entry.pendiente === 0),
    tieneReintegros: entries.some((entry) => entry.tipo === 'REINTEGRO'),
    cuotas: cuotaCents / 100,
    reintegros: reintegroCents / 100,
    total: (cuotaCents + reintegroCents) / 100,
  }
})

onMounted(loadResumen)

/** Métricas + página actual del listado (tras un cobro o reintegro cambian ambas). */
async function loadResumen() {
  resumenBusy.value = true
  error.value = ''
  try {
    const [summary] = await Promise.all([cajaService.getResumen(), cuentas.load()])
    resumen.value = summary
  } catch (exception) {
    error.value = userFacingError(exception, 'cargar el control de caja')
  } finally {
    resumenBusy.value = false
  }
}

function openExcelExport() {
  exportFrom.value = ''
  exportTo.value = ''
  exportStates.value = ['AL_DIA', 'MOROSO', 'INACTIVO']
  exportMode.value = 'TODOS'
  exportSearch.value = ''
  exportSelectedIds.value = []
  exportError.value = ''
  exportOpen.value = true
  void loadExportOptions()
}

function closeExcelExport() {
  if (!exporting.value) exportOpen.value = false
}

function toggleExportVisible() {
  const visibleIds = new Set(exportCandidates.value.map((company) => company.socioId))
  exportSelectedIds.value = exportAllVisibleSelected.value
    ? exportSelectedIds.value.filter((id) => !visibleIds.has(id))
    : [...new Set([...exportSelectedIds.value, ...visibleIds])]
}

async function downloadExcel() {
  if (exporting.value || exportLoading.value || !exportCompanies.value.length) return
  if (exportRangeError.value) {
    exportError.value = exportRangeError.value
    return
  }
  exporting.value = true
  exportError.value = ''
  try {
    await cajaExcelService.download([...exportCompanies.value], { desde: exportFrom.value, hasta: exportTo.value })
    exportOpen.value = false
  } catch (exception) {
    exportError.value = userFacingError(exception, 'descargar el Excel')
  } finally {
    exporting.value = false
  }
}

async function openCharge(company: CuentaCaja) {
  selectedCompany.value = company
  paymentMethod.value = 'EFECTIVO'
  receivedAmount.value = '0'
  amountTouched.value = false
  chargeHistory.value = null
  externalReference.value = ''
  paymentNotes.value = ''
  chargeError.value = ''
  chargeLoading.value = true
  try {
    chargeHistory.value = await cajaService.getHistorial(company.socioId)
  } catch (exception) {
    chargeError.value = userFacingError(exception, 'cargar la cuenta del socio')
  } finally {
    chargeLoading.value = false
  }
}

async function openHistory(company: CuentaCaja) {
  const revision = ++historyRevision
  selectedHistory.value = null
  historyError.value = ''
  clearHistoryDates()
  historyBusy.value = true
  try {
    const history = await cajaService.getHistorial(company.socioId)
    if (revision === historyRevision) selectedHistory.value = history
  } catch (exception) {
    if (revision === historyRevision) historyError.value = userFacingError(exception, 'cargar el historial')
  } finally {
    if (revision === historyRevision) historyBusy.value = false
  }
}

function closeHistory() {
  historyRevision++
  historyBusy.value = false
  selectedHistory.value = null
  historyError.value = ''
}

function clearHistoryDates() {
  historyFrom.value = ''
  historyTo.value = ''
}

async function confirmCharge() {
  if (!selectedCompany.value || chargeBusy.value || chargeLoading.value) return
  if (!chargeHistory.value || !canChargeCompany(chargeHistory.value)) {
    chargeError.value = 'No hay una cuenta disponible para cobrar o el socio inactivo ya no tiene deuda pendiente. Actualizá el estado de cuenta.'
    return
  }
  if (amountError.value) {
    amountTouched.value = true
    return
  }
  chargeBusy.value = true
  chargeError.value = ''
  try {
    await cajaService.registrarCobro({
      socioId: selectedCompany.value.socioId,
      metodoPago: paymentMethod.value,
      montoRecibido: Number(receivedAmount.value),
      nroCobranzaExterno: externalReference.value.trim() || null,
      observaciones: paymentNotes.value.trim() || null,
    })
    selectedCompany.value = null
    await loadResumen()
  } catch (exception) {
    chargeError.value = userFacingError(exception, 'registrar el cobro')
  } finally {
    chargeBusy.value = false
  }
}

function validAmount(value: string | number) {
  return /^\d+(\.\d{1,2})?$/.test(String(value)) && Number(value) > 0 && Number(value) < 10000000000
}

function balanceLabel(value: number) {
  return formatMoney(Math.abs(value))
}

async function openExpense(company: CuentaCaja) {
  expenseCompany.value = company
  expenseTab.value = 'GASTOS'
  expenseConcept.value = ''
  expenseAmount.value = ''
  expenseRecurring.value = false
  expenseError.value = ''
  expenseSuccess.value = ''
  programmed.value = []
  programmedEditing.value = null
  programmedToDelete.value = null
  expenseLoading.value = true
  try {
    const history = await cajaService.getHistorial(company.socioId)
    programmed.value = history.reintegrosProgramados.map(entry => ({ ...entry }))
  } catch (exception) {
    expenseError.value = userFacingError(exception, 'cargar los reintegros')
  } finally {
    expenseLoading.value = false
  }
}

async function saveExpense() {
  if (!expenseCompany.value || expenseBusy.value) return
  expenseError.value = ''
  expenseSuccess.value = ''
  if (!expenseConcept.value.trim() || !validAmount(expenseAmount.value)) {
    expenseError.value = 'Ingrese concepto y monto positivo con hasta dos decimales.'
    return
  }
  expenseBusy.value = true
  // openExpense reinicia el formulario: se guarda el tipo antes para que el mensaje sea el correcto.
  const recurrente = expenseRecurring.value
  try {
    const account = await cajaService.registrarReintegro(expenseCompany.value.socioId, {
      concepto: expenseConcept.value.trim(),
      monto: Number(expenseAmount.value),
      recurrente,
    })
    await loadResumen()
    await openExpense(account)
    expenseSuccess.value = recurrente
      ? `Reintegro recurrente registrado. Se factura a mes vencido: el ${nextBillingLabel.value} junto a la cuota, y después todos los meses. Recién ahí aparece en el historial.`
      : `Reintegro puntual registrado. Se factura una sola vez a mes vencido: el ${nextBillingLabel.value} junto a la cuota. Recién ahí aparece en el historial.`
  } catch (exception) {
    expenseError.value = userFacingError(exception, 'registrar el reintegro')
  } finally {
    expenseBusy.value = false
  }
}

async function saveProgrammed(entry: ReintegroProgramado) {
  if (!expenseCompany.value || expenseBusy.value) return
  expenseError.value = ''
  expenseSuccess.value = ''
  if (!entry.concepto.trim() || !validAmount(entry.monto)) {
    expenseError.value = 'El reintegro recurrente necesita concepto y monto positivo con hasta dos decimales.'
    return
  }
  const socioId = expenseCompany.value.socioId
  expenseBusy.value = true
  try {
    const saved = await cajaService.actualizarProgramado(socioId, entry)
    programmed.value = programmed.value.map((item) => item.id === saved.id ? saved : item)
    programmedEditing.value = null
    expenseSuccess.value = 'Configuración guardada. Los cambios se aplicarán desde el próximo mes; el cargo de este mes se factura con los valores anteriores y los cargos ya emitidos no cambian.'
    void refreshProgrammed(socioId)
  } catch (exception) {
    expenseError.value = userFacingError(exception, 'guardar la configuración')
  } finally {
    expenseBusy.value = false
  }
}

function toggleProgrammed(entry: ReintegroProgramado, event: Event) {
  const checkbox = event.target as HTMLInputElement
  const active = checkbox.checked
  checkbox.checked = entry.activo
  void saveProgrammed({ ...entry, activo: active })
}

function editProgrammed(entry: ReintegroProgramado) {
  if (expenseBusy.value) return
  programmedEditing.value = { ...entry }
  programmedToDelete.value = null
  expenseError.value = ''
  expenseSuccess.value = ''
}

function requestProgrammedDeletion(entry: ReintegroProgramado) {
  if (expenseBusy.value) return
  programmedToDelete.value = entry.id
  programmedEditing.value = null
  expenseError.value = ''
  expenseSuccess.value = ''
}

async function deleteProgrammed(entry: ReintegroProgramado) {
  if (!expenseCompany.value || expenseBusy.value || programmedToDelete.value !== entry.id) return
  const socioId = expenseCompany.value.socioId
  expenseError.value = ''
  expenseSuccess.value = ''
  expenseBusy.value = true
  try {
    await cajaService.eliminarProgramado(socioId, entry.id)
    programmed.value = programmed.value.filter((item) => item.id !== entry.id)
    programmedToDelete.value = null
    expenseSuccess.value = entry.unico
      ? 'Reintegro pendiente cancelado. No se facturará.'
      : 'Reintegro recurrente eliminado. No se generarán nuevos cargos; el cargo de este mes se factura igual con la próxima cuota y los anteriores se conservan.'
    if (!entry.unico) void refreshProgrammed(socioId)
  } catch (exception) {
    expenseError.value = userFacingError(exception, entry.unico ? 'cancelar el reintegro pendiente' : 'eliminar el reintegro recurrente')
  } finally {
    expenseBusy.value = false
  }
}

/**
 * Al cambiar o borrar un recurrente, el servidor deja el cargo del mes como pendiente de
 * facturar: se relee la lista sin bloquear ni mostrar error si falla (los datos locales siguen válidos).
 * Si mientras tanto se cerró el modal o se abrió el de otro socio, no se toca la lista.
 */
async function refreshProgrammed(socioId: number) {
  try {
    const history = await cajaService.getHistorial(socioId)
    if (expenseCompany.value?.socioId === socioId && history?.reintegrosProgramados) {
      programmed.value = history.reintegrosProgramados.map(item => ({ ...item }))
    }
  } catch {
    // Se conserva la lista local.
  }
}

function closeCharge() {
  if (!chargeBusy.value && !chargeLoading.value) selectedCompany.value = null
}

function closeExpense() {
  if (!expenseBusy.value && !expenseLoading.value) expenseCompany.value = null
}

function selectExpenseTab(tab: 'GASTOS' | 'RECURRENTES') {
  if (expenseBusy.value || expenseTab.value === tab) return
  expenseTab.value = tab
  programmedEditing.value = null
  programmedToDelete.value = null
  expenseError.value = ''
  expenseSuccess.value = ''
}

function formatMoney(value: number | null | undefined) {
  if (value == null) return 'Sin cuota emitida'
  return new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function formatDate(value: string | null | undefined) {
  if (!value) return '-'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-UY', { day: '2-digit', month: 'short', year: 'numeric' })
}

function canChargeCompany(company: Pick<CuentaCaja, 'estadoMorosidad' | 'saldo'>) {
  return company.estadoMorosidad !== 'INACTIVO' || company.saldo > 0
}

/** Dato fiscal del socio: RUT o, si no tiene, su cédula (campo "RUT o cédula"). */
function rutCedula(socio: { rut: string | null }) {
  return socio.rut?.trim() || '-'
}

function paymentLabel(method: MetodoPago | null) {
  if (method === 'TRANSFERENCIA') return 'Transferencia'
  if (method === 'COBRADOR') return 'Cobrador'
  return 'Efectivo'
}
</script>

<template>
  <AdminShell active="dashboard" title="Control de Caja y Cobranza" subtitle="Gestión de cuotas y cobros">
    <section class="cash-metrics" aria-label="Resumen de cobranza">
      <button
        v-for="metric in metrics"
        :key="metric.label"
        type="button"
        class="cash-metric"
        :class="{ 'cash-metric--active': filter === metric.filterKey }"
        :aria-pressed="filter === metric.filterKey"
        :aria-label="`Filtrar por ${metric.label}`"
        @click="applyMetricFilter(metric.filterKey)"
      >
        <span class="cash-metric__icon cash-metric__label" :class="`cash-metric__icon--${metric.tone}`"><component :is="metric.icon" :size="20" /></span>
        <div class="cash-metric__box"><strong class="cash-metric__value">{{ metric.value }}</strong><span class="cash-metric__label">{{ metric.label }}</span></div>
      </button>
    </section>

    <section class="cash-toolbar">
      <label class="cash-search"><Search :size="17" /><input v-model="query" class="cash-search__input" aria-label="Buscar socios por razón social, RUT, cédula o rubro" placeholder="Buscar por razón social, RUT / Cédula o rubro..."></label>
      <div class="cash-filters">
        <button v-for="option in filters" :key="option.key" class="cash-filter" :class="{ 'cash-filter--active': filter === option.key }" type="button" @click="filter = option.key">{{ option.label }}</button>
      </div>
      <button class="cash-download" type="button" :disabled="exporting || busy || !resumen?.totalSocios" @click="openExcelExport"><Download :size="16" /> Descargar Excel</button>
    </section>

    <AppAlert v-if="error">{{ error }}</AppAlert>
    <p v-else-if="busy && !companies.length" class="loading-indicator company-empty" role="status">Cargando control de caja...</p>
    <p v-else-if="!companies.length" class="company-empty">No hay socios para mostrar.</p>
    <section v-else class="cash-table-card" :aria-busy="busy">
      <div class="cash-table-wrap">
        <table class="cash-table">
          <thead class="cash-table__head">
            <tr>
              <th class="cash-table__header-cell">N°</th>
              <th class="cash-table__header-cell">Razón social</th>
              <th class="cash-table__header-cell">RUT / Cédula</th>
              <th class="cash-table__header-cell">Rubro</th>
              <th class="cash-table__header-cell">Saldo</th>
              <th class="cash-table__header-cell">Estado</th>
              <th class="cash-table__header-cell">Acciones</th>
            </tr>
          </thead>
          <tbody class="cash-table__tbody">
            <tr v-for="company in companies" :key="company.socioId" class="cash-table__row">
              <td class="cash-table__number cash-table__cell">#S{{ String(company.socioId).padStart(3, '0') }}</td>
              <td class="cash-table__company cash-table__cell">{{ company.razonSocial }}</td>
              <td class="cash-table__cell" data-label="RUT / Cédula">{{ rutCedula(company) }}</td>
              <td class="cash-table__cell" data-label="Rubro">{{ company.nombreRubro || '-' }}</td>
              <td class="cash-table__cell" data-label="Saldo" :class="{ 'cash-table__cell--credit': company.saldo < 0 }">{{ company.saldo < 0 ? '+' : '' }}{{ balanceLabel(company.saldo) }}</td>
              <td class="cash-table__cell" data-label="Estado">
                <span class="cash-status" :class="`cash-status--${estadoMorosidadTone(company.estadoMorosidad)}`">
                  {{ estadoMorosidadLabel[company.estadoMorosidad] }}
                </span>
              </td>
              <td class="cash-table__actions cash-table__cell">
                <button v-if="canChargeCompany(company)" class="cash-charge cash-table__actions-button" type="button" @click="openCharge(company)">
                  <Plus :size="12" /> Cobro
                </button>
                <button v-if="company.estadoMorosidad !== 'INACTIVO'" class="cash-history cash-table__actions-button" type="button" @click="openExpense(company)">
                  <Plus :size="12" /> Reintegro
                </button>
                <button class="cash-history cash-table__actions-button" type="button" @click="openHistory(company)">Historial</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PaginationBar
        :page="cuentas.page.value"
        :total-pages="cuentas.data.value.totalPages"
        :total-elements="cuentas.data.value.totalElements"
        :loading="busy"
        label="Paginación de cuentas"
        @change="cuentas.goTo"
      />
    </section>

    <div v-if="exportOpen" class="cash-modal-layer" @click.self="closeExcelExport" @keydown.esc.stop.prevent="closeExcelExport">
      <section class="cash-modal excel-modal" role="dialog" aria-modal="true" aria-labelledby="excel-modal-title" :aria-busy="exporting">
        <header class="cash-modal__header">
          <div><h2 id="excel-modal-title" class="cash-modal__header-heading">Exportar control de caja</h2></div>
          <button class="cash-modal__header-button" type="button" aria-label="Cerrar" :disabled="exporting" @click="closeExcelExport"><X :size="18" /></button>
        </header>
        <div class="cash-modal__body">
          <fieldset class="excel-options" :disabled="exporting">
            <legend class="excel-options__legend">Período de los movimientos</legend>
            <div class="excel-date-range">
              <label class="excel-date-range__label excel-options__label">Desde<input v-model="exportFrom" class="excel-date-range__input excel-options__input" type="date" :max="exportTo || undefined" :aria-invalid="!!exportRangeError"></label>
              <label class="excel-date-range__label excel-options__label">Hasta<input v-model="exportTo" class="excel-date-range__input excel-options__input" type="date" :min="exportFrom || undefined" :aria-invalid="!!exportRangeError"></label>
            </div>
            <small>Ambas fechas se incluyen. Dejá los campos vacíos para exportar todo el historial. Los saldos y pendientes son actuales, no un cierre histórico del período.</small>
            <AppAlert v-if="exportRangeError">{{ exportRangeError }}</AppAlert>
          </fieldset>
          <fieldset class="excel-options" :disabled="exporting">
            <legend class="excel-options__legend">Estado de los socios</legend>
            <div class="excel-states">
              <label v-for="(label, state) in estadoMorosidadLabel" :key="state" class="excel-options__label">
                <input v-model="exportStates" class="excel-options__input" type="checkbox" :value="state">
                <span class="cash-status" :class="`cash-status--${estadoMorosidadTone(state)}`">{{ label }}</span>
              </label>
            </div>
          </fieldset>
          <fieldset class="excel-options" :disabled="exporting">
            <legend class="excel-options__legend">Socios a incluir</legend>
            <label class="excel-options__label"><input v-model="exportMode" class="excel-options__input" type="radio" name="excel-scope" value="TODOS"> Todos los socios de los estados elegidos</label>
            <label class="excel-options__label"><input v-model="exportMode" class="excel-options__input" type="radio" name="excel-scope" value="SELECCIONADOS"> Elegir socios</label>
          </fieldset>
          <fieldset v-if="exportMode === 'SELECCIONADOS'" class="excel-options" :disabled="exporting">
            <legend class="excel-options__legend">Seleccionar socios</legend>
            <label class="cash-search excel-search excel-options__label"><Search class="excel-search__icon" :size="17" /><input v-model="exportSearch" class="cash-search__input excel-options__input" type="search" placeholder="Buscar por razón social, RUT / Cédula o rubro..." aria-label="Buscar socios para exportar"></label>
            <label class="excel-select-all excel-options__label">
              <input class="excel-options__input" type="checkbox" :checked="exportAllVisibleSelected" :indeterminate="exportSomeVisibleSelected" :disabled="!exportCandidates.length" @change="toggleExportVisible">
              Seleccionar todos los resultados ({{ exportCandidates.length }})
            </label>
            <div class="excel-company-list" aria-label="Socios disponibles">
              <label v-for="company in exportCandidates" :key="company.socioId" class="excel-company excel-options__label excel-options__excel-company">
                <input v-model="exportSelectedIds" class="excel-options__input" type="checkbox" :value="company.socioId">
                <span class="excel-company__name"><strong class="excel-company__name-value">{{ company.razonSocial }}</strong><small class="excel-company__name-note excel-company__note">{{ rutCedula(company) }}</small></span>
                <span class="cash-status" :class="`cash-status--${estadoMorosidadTone(company.estadoMorosidad)}`">{{ estadoMorosidadLabel[company.estadoMorosidad] }}</span>
              </label>
              <p v-if="exportLoading" class="loading-indicator excel-empty" role="status">Buscando socios...</p>
              <p v-else-if="!exportCandidates.length" class="excel-empty">No hay socios que coincidan con los estados y la búsqueda.</p>
            </div>
          </fieldset>
          <p v-if="!exportStates.length" class="excel-empty" role="status">Selecciona al menos un estado.</p>
          <AppAlert v-if="exportError">{{ exportError }}</AppAlert>
        </div>
        <footer class="cash-modal__footer excel-footer">
          <span class="excel-footer__count" role="status">{{ exportCompanies.length }} socios seleccionados</span>
          <div class="excel-footer__box">
            <button class="cash-history cash-modal__footer-button cash-modal__footer-cash-history excel-footer__cash-history excel-footer__button" type="button" :disabled="exporting" @click="closeExcelExport">Cancelar</button>
            <button class="cash-modal__confirm cash-modal__footer-button excel-footer__button excel-footer__cash-modal-confirm" type="button" :disabled="exporting || exportLoading || !exportCompanies.length || !!exportRangeError" :class="{ 'loading-indicator': exporting }" :aria-busy="exporting || undefined" @click="downloadExcel"><Download v-if="!exporting" :size="16" /> {{ exporting ? 'Generando...' : 'Descargar Excel' }}</button>
          </div>
        </footer>
      </section>
    </div>

    <div v-if="selectedCompany" class="cash-modal-layer" @click.self="closeCharge">
      <section class="cash-modal" role="dialog" aria-modal="true" aria-labelledby="cash-modal-title">
        <header class="cash-modal__header"><div><h2 id="cash-modal-title" class="cash-modal__header-heading">Registrar Cobro</h2><p class="cash-modal__header-text">{{ selectedCompany.razonSocial }}</p></div><button class="cash-modal__header-button" type="button" aria-label="Cerrar" :disabled="chargeBusy || chargeLoading" @click="closeCharge"><X :size="18" /></button></header>
        <div class="cash-modal__body">
          <p v-if="chargeLoading" role="status" class="loading-indicator">Cargando estado de cuenta...</p>
          <template v-if="chargeHistory?.estadoMorosidad === 'INACTIVO'">
            <AppAlert tone="info">Este cobro se aplica a la deuda pendiente. El socio seguirá inactivo y no se reanudará su suscripción.</AppAlert>
            <dl class="account-summary"><div class="account-summary__box"><dt class="account-summary__term">Deuda pendiente total</dt><dd class="account-summary__value">{{ formatMoney(Math.max(0, chargeHistory.saldo)) }}</dd></div></dl>
          </template>
          <dl v-else-if="chargeHistory" class="account-summary">
            <div class="account-summary__box">
              <dt class="account-summary__term">Reintegros del período</dt>
              <dd class="account-summary__value">{{ !chargeTotals.tieneReintegros ? 'Sin reintegros' : chargeTotals.reintegros === 0 ? 'Pagado' : formatMoney(chargeTotals.reintegros) }}</dd>
            </div>
            <div class="account-summary__box">
              <dt class="account-summary__term">Cuota a pagar</dt>
              <dd class="account-summary__value">{{ !chargeTotals.cuotaEmitida && !chargeTotals.cuotaAnteriorPaga ? 'Sin cuota emitida' : chargeTotals.cuotas === 0 ? 'Paga' : formatMoney(chargeTotals.cuotas) }}</dd>
            </div>
            <div class="account-summary__box"><dt class="account-summary__term">Total</dt><dd class="account-summary__value">{{ formatMoney(chargeTotals.total) }}</dd></div>
          </dl>
          <fieldset class="cash-payment">
            <legend class="cash-payment__legend">Metodo de pago</legend>
            <div class="cash-payment__box">
              <button
                v-for="method in paymentMethods"
                :key="method.key"
                class="cash-payment__button"
                type="button"
                :class="{ 'cash-payment__button--active': paymentMethod === method.key }"
                @click="paymentMethod = method.key"
              >
                {{ method.label }}
              </button>
            </div>
          </fieldset>
          <label class="cash-amount">Monto recibido<input v-model="receivedAmount" class="cash-amount__input" type="number" min="0.01" max="9999999999.99" step="0.01" :disabled="chargeLoading || chargeBusy" :aria-invalid="showAmountError || undefined" :aria-describedby="showAmountError ? 'cash-amount-error' : undefined" @change="amountTouched = true"></label>
          <p v-if="showAmountError" id="cash-amount-error" class="cash-amount-error" role="alert">{{ amountError }}</p>
          <p v-else-if="validAmount(receivedAmount)" class="account-result" role="status">Saldo después del pago: <strong>{{ balanceLabel(balanceAfterPayment) }}</strong></p>
          <label class="cash-payment-detail">Referencia de cobranza<input v-model="externalReference" class="cash-payment-detail__input" maxlength="80" placeholder="Opcional"></label>
          <label class="cash-payment-detail">Observaciones<textarea v-model="paymentNotes" class="cash-payment-detail__textarea" maxlength="2000" placeholder="Opcional" /></label>
          <dl class="cash-receipt-detail"><div class="cash-receipt-detail__box"><dt class="cash-receipt-detail__term">Socio N°</dt><dd class="cash-receipt-detail__value">#S{{ String(selectedCompany.socioId).padStart(3, '0') }}</dd></div><div class="cash-receipt-detail__box"><dt class="cash-receipt-detail__term">RUT / Cédula</dt><dd class="cash-receipt-detail__value">{{ rutCedula(selectedCompany) }}</dd></div></dl>
          <AppAlert v-if="chargeError">{{ chargeError }}</AppAlert>
        </div>
        <footer class="cash-modal__footer"><button class="cash-history cash-modal__footer-button cash-modal__footer-cash-history" type="button" :disabled="chargeBusy || chargeLoading" @click="closeCharge">Cancelar</button><button class="cash-modal__confirm cash-modal__footer-button" type="button" :disabled="!canCharge || chargeBusy" :class="{ 'loading-indicator': chargeBusy }" :aria-busy="chargeBusy || undefined" @click="confirmCharge">{{ chargeBusy ? 'Registrando...' : 'Confirmar Cobro' }}</button></footer>
      </section>
    </div>

    <div v-if="historyBusy || selectedHistory || historyError" class="cash-modal-layer" @click.self="closeHistory">
      <section class="history-modal" role="dialog" aria-modal="true" aria-labelledby="history-modal-title">
        <header class="history-modal__header"><div><p class="history-modal__header-text">BITACORA DE MOVIMIENTOS</p><h2 id="history-modal-title" class="history-modal__header-heading">{{ selectedHistory?.razonSocial || 'Historial' }}</h2><span class="history-modal__header-document">{{ selectedHistory ? rutCedula(selectedHistory) : '-' }} - {{ selectedHistory?.nombreRubro || 'Sin rubro' }}</span></div><button class="history-modal__header-button" type="button" aria-label="Cerrar" @click="closeHistory"><X :size="18" /></button></header>
        <AppAlert v-if="historyError">{{ historyError }}</AppAlert>
        <p v-else-if="historyBusy" class="loading-indicator company-empty" role="status">Cargando historial...</p>
        <template v-else-if="selectedHistory">
          <div class="history-summary">
            <div class="history-summary__box"><span class="history-summary__label">Saldo actual</span><strong class="history-summary__value" :class="selectedHistory.saldo < 0 ? 'account-credit' : 'account-debt'">{{ balanceLabel(selectedHistory.saldo) }}</strong></div>
            <em class="history-summary__note"><LockKeyhole :size="11" /> Registro inmutable</em>
          </div>
          <div class="history-date-filters">
            <label class="history-date-filters__label">
              Desde
              <input v-model="historyFrom" class="history-date-filters__input" type="date" :max="historyTo || undefined" :aria-invalid="historyRangeInvalid" :aria-describedby="historyRangeInvalid ? 'history-date-error' : undefined">
            </label>
            <label class="history-date-filters__label">
              Hasta
              <input v-model="historyTo" class="history-date-filters__input" type="date" :min="historyFrom || undefined" :aria-invalid="historyRangeInvalid" :aria-describedby="historyRangeInvalid ? 'history-date-error' : undefined">
            </label>
            <button class="history-date-filters__button" type="button" title="Limpiar filtro de fechas" aria-label="Limpiar filtro de fechas" :disabled="!historyFrom && !historyTo" @click="clearHistoryDates">
              <X :size="16" />
            </button>
          </div>
          <p v-if="historyRangeInvalid" id="history-date-error" class="history-date-error" role="alert">La fecha desde no puede ser posterior a la fecha hasta.</p>
          <div class="history-list">
            <article v-for="movement in historyMovements" :key="`${movement.tipo}:${movement.id}`" class="history-entry">
              <i
                class="history-entry__dot"
                :class="movement.tipo === 'PAGO' ? 'history-entry__dot--green' : 'history-entry__dot--red'"
              />
              <div class="history-entry__box">
                <span
                  class="history-entry__tag"
                  :class="movement.tipo === 'PAGO' ? 'history-entry__tag--green' : 'history-entry__tag--red'"
                >
                  {{ movement.tipo }}
                </span>
                <span
                  v-if="movement.tipo === 'REINTEGRO' && movement.recurrente != null"
                  class="history-entry__tag history-entry__tag--tipo"
                >
                  {{ movement.recurrente ? 'Recurrente' : 'Puntual' }}
                </span>
                <strong class="history-entry__concept">{{ movement.concepto }}</strong>
                <p class="history-entry__text">{{ movement.metodoPago ? paymentLabel(movement.metodoPago) : `Vence ${formatDate(movement.fechaVencimiento)}` }}</p>
                <p v-if="movement.referencia" class="history-entry__text">Referencia: {{ movement.referencia }}</p>
                <p v-if="movement.observaciones" class="history-entry__text">{{ movement.observaciones }}</p>
                <time class="history-entry__time">{{ formatDate(movement.fecha) }}</time>
                <p class="history-entry__text">Saldo anterior: {{ balanceLabel(movement.saldoAnterior) }}</p>
                <p class="history-entry__text">Saldo resultante: {{ balanceLabel(movement.saldoResultante) }}</p>
                <p v-if="movement.saldoFavorUtilizado > 0" class="account-credit history-entry__text">Saldo a favor utilizado: {{ formatMoney(movement.saldoFavorUtilizado) }}</p>
                <p v-if="movement.tipo !== 'PAGO'" class="history-entry__text">Pendiente: {{ formatMoney(movement.pendiente) }}</p>
              </div>
              <aside class="history-entry__aside">
                <b class="history-entry__amount" :class="movement.tipo === 'PAGO' ? 'account-credit' : 'account-debt'">
                  {{ movement.tipo === 'PAGO' ? '+' : '' }}{{ formatMoney(movement.monto) }}
                </b>
              </aside>
            </article>
            <p v-if="!historyMovements.length && !historyRangeInvalid" class="company-empty">
              {{ selectedHistory.movimientos.length ? 'No hay movimientos en el rango seleccionado.' : 'No hay movimientos registrados.' }}
            </p>
          </div>
        </template>
        <footer class="history-modal__footer"><span class="history-modal__footer-text">Movimientos de la cuenta del socio.</span><button class="history-modal__footer-button" type="button" @click="closeHistory">Cerrar</button></footer>
      </section>
    </div>

    <div v-if="expenseCompany" class="cash-modal-layer" @click.self="closeExpense">
      <section class="cash-modal expense-modal" role="dialog" aria-modal="true" aria-labelledby="expense-title">
        <header class="cash-modal__header"><div><h2 id="expense-title" class="cash-modal__header-heading">Reintegros</h2><p class="cash-modal__header-text">{{ expenseCompany.razonSocial }}</p></div><button class="cash-modal__header-button" type="button" aria-label="Cerrar" :disabled="expenseBusy || expenseLoading" @click="closeExpense"><X :size="18" /></button></header>
        <div class="expense-tabs" role="tablist" aria-label="Tipo de reintegro">
          <button
            id="expense-tab-gastos"
            class="expense-tabs__button"
            type="button"
            role="tab"
            aria-controls="expense-panel-gastos"
            :aria-selected="expenseTab === 'GASTOS'"
            :disabled="expenseBusy"
            @click="selectExpenseTab('GASTOS')"
          >
            Reintegro de gastos
          </button>
          <button
            id="expense-tab-recurrentes"
            class="expense-tabs__button"
            type="button"
            role="tab"
            aria-controls="expense-panel-recurrentes"
            :aria-selected="expenseTab === 'RECURRENTES'"
            :disabled="expenseBusy"
            @click="selectExpenseTab('RECURRENTES')"
          >
            Reintegros recurrentes
          </button>
        </div>
        <div class="cash-modal__body">
          <form
            v-show="expenseTab === 'GASTOS'"
            id="expense-panel-gastos"
            role="tabpanel"
            aria-labelledby="expense-tab-gastos"
            @submit.prevent="saveExpense"
          >
            <label class="cash-payment-detail">Concepto<input v-model="expenseConcept" class="cash-payment-detail__input" maxlength="200" required placeholder="Timbre, fotocopias, trámite..."></label>
            <label class="cash-payment-detail">Importe<input v-model="expenseAmount" class="cash-payment-detail__input" type="number" min="0.01" max="9999999999.99" step="0.01" required></label>
            <label class="expense-recurring">
              <input v-model="expenseRecurring" class="expense-recurring__input" type="checkbox">
              Recurrente mensual
            </label>
            <p class="expense-type-hint" role="note">
              Tipo a guardar:
              <strong class="expense-type-hint__type">{{ expenseRecurring ? 'Recurrente' : 'Puntual' }}</strong>
              — {{ expenseRecurring
                ? `se factura el ${nextBillingLabel} con la cuota (mes vencido) y queda programado para los siguientes.`
                : `se factura una sola vez, el ${nextBillingLabel} con la cuota (mes vencido).` }}
            </p>
            <p class="expense-programmed__notice" role="note">
              <AlertCircle class="expense-programmed__notice-icon" :size="16" aria-hidden="true" />
              <span>Los reintegros se cobran a mes vencido: no se cargan en la cuenta al registrarlos, sino con la facturación del mes próximo, junto a la cuota. Recién ahí aparecen en el historial.</span>
            </p>
            <section v-if="programmedPending.length" class="expense-pending" aria-labelledby="expense-pending-title">
              <h3 id="expense-pending-title" class="expense-programmed__subheading">
                Pendientes de facturar
                <span class="expense-programmed__count">Se facturan el {{ nextBillingLabel }}</span>
              </h3>
              <article v-for="entry in programmedPending" :key="entry.id" class="expense-programmed__entry expense-pending__entry">
                <div class="expense-programmed__header">
                  <div class="expense-programmed__detail">
                    <strong class="expense-programmed__detail-title">{{ entry.concepto }}</strong>
                    <span>{{ formatMoney(entry.monto) }} · {{ entry.tipo === 'RECURRENTE' ? 'Cargo del mes de un recurrente' : 'Puntual' }}</span>
                  </div>
                  <div class="expense-programmed__actions">
                    <button
                      class="expense-programmed__delete expense-programmed__button"
                      type="button"
                      :disabled="expenseBusy"
                      :aria-label="`Cancelar ${entry.concepto}`"
                      title="Cancelar reintegro pendiente"
                      @click="requestProgrammedDeletion(entry)"
                    >
                      <Trash2 :size="16" />
                    </button>
                  </div>
                </div>
                <div v-if="programmedToDelete === entry.id" class="expense-programmed__confirmation">
                  <p>¿Cancelar el reintegro pendiente «{{ entry.concepto }}»? Todavía no se facturó, así que no se cobrará.</p>
                  <div class="expense-programmed__actions">
                    <button class="cash-history expense-programmed__button" type="button" :disabled="expenseBusy" @click="programmedToDelete = null">Volver</button>
                    <button class="expense-programmed__delete expense-programmed__button" type="button" :disabled="expenseBusy" :class="{ 'loading-indicator': expenseBusy && programmedToDelete === entry.id }" :aria-busy="(expenseBusy && programmedToDelete === entry.id) || undefined" @click="deleteProgrammed(entry)">
                      <Trash2 v-if="!expenseBusy" :size="14" /> {{ expenseBusy ? 'Cancelando...' : 'Sí, cancelar' }}
                    </button>
                  </div>
                </div>
              </article>
            </section>
          </form>
          <section
            v-show="expenseTab === 'RECURRENTES'"
            id="expense-panel-recurrentes"
            class="expense-programmed"
            role="tabpanel"
            aria-labelledby="expense-tab-recurrentes"
          >
            <h3 v-if="!expenseLoading" class="expense-programmed__subheading">
              Reintegros registrados
              <span class="expense-programmed__count">{{ programmedRecurring.filter((entry) => entry.activo).length }} activos · {{ programmedRecurring.filter((entry) => !entry.activo).length }} inactivos</span>
            </h3>
            <p class="expense-programmed__notice" role="note">
              <AlertCircle class="expense-programmed__notice-icon" :size="16" aria-hidden="true" />
              <span>Las modificaciones y la activación o desactivación se aplican desde el próximo mes. El cargo de este mes se factura igual con la próxima cuota (queda en «Pendientes de facturar») y los cargos ya emitidos no cambian.</span>
            </p>
            <p v-if="expenseLoading" role="status" class="loading-indicator">Cargando reintegros recurrentes...</p>
            <p v-else-if="!programmedRecurring.length && !expenseError" class="company-empty">No hay reintegros recurrentes registrados.</p>
            <article
              v-for="entry in programmedRecurring"
              :key="entry.id"
              class="expense-programmed__entry"
            >
              <div class="expense-programmed__header">
                <div class="expense-programmed__detail">
                  <strong class="expense-programmed__detail-title">{{ entry.concepto }}</strong>
                  <span>{{ formatMoney(entry.monto) }}</span>
                  <label class="expense-programmed__toggle" :class="{ 'expense-programmed__toggle--active': entry.activo }">
                    <input
                      class="expense-programmed__toggle-input"
                      type="checkbox"
                      :checked="entry.activo"
                      :disabled="expenseBusy"
                      :aria-label="`${entry.activo ? 'Desactivar' : 'Activar'} ${entry.concepto}`"
                      @change="toggleProgrammed(entry, $event)"
                    >
                    {{ entry.activo ? 'Activo' : 'Inactivo' }}
                  </label>
                </div>
                <div class="expense-programmed__actions">
                  <button
                    class="expense-programmed__edit expense-programmed__button"
                    type="button"
                    :disabled="expenseBusy"
                    :aria-label="`Modificar ${entry.concepto}`"
                    title="Modificar reintegro recurrente"
                    @click="editProgrammed(entry)"
                  >
                    <Pencil :size="16" />
                  </button>
                  <button
                    class="expense-programmed__delete expense-programmed__button"
                    type="button"
                    :disabled="expenseBusy"
                    :aria-label="`Eliminar ${entry.concepto}`"
                    title="Eliminar reintegro recurrente"
                    @click="requestProgrammedDeletion(entry)"
                  >
                    <Trash2 :size="16" />
                  </button>
                </div>
              </div>
              <form
                v-if="programmedEditing && programmedEditing.id === entry.id"
                @submit.prevent="saveProgrammed(programmedEditing)"
              >
                <label class="cash-payment-detail">
                  Concepto
                  <input v-model="programmedEditing.concepto" class="cash-payment-detail__input" maxlength="200" required :disabled="expenseBusy">
                </label>
                <label class="cash-payment-detail">
                  Importe mensual
                  <input v-model.number="programmedEditing.monto" class="cash-payment-detail__input" type="number" min="0.01" max="9999999999.99" step="0.01" required :disabled="expenseBusy">
                </label>
                <label class="expense-recurring">
                  <input v-model="programmedEditing.activo" class="expense-recurring__input" type="checkbox" :disabled="expenseBusy">
                  Activo
                </label>
                <div class="expense-programmed__actions">
                  <button class="cash-history expense-programmed__button" type="button" :disabled="expenseBusy" @click="programmedEditing = null">Cancelar</button>
                  <button class="cash-history expense-programmed__button" type="submit" :disabled="expenseBusy" :class="{ 'loading-indicator': expenseBusy }" :aria-busy="expenseBusy || undefined">
                    <Save v-if="!expenseBusy" :size="14" /> {{ expenseBusy ? 'Guardando...' : 'Guardar cambios' }}
                  </button>
                </div>
              </form>
              <div v-if="programmedToDelete === entry.id" class="expense-programmed__confirmation">
                <p>¿Estás seguro de que querés eliminar el reintegro recurrente «{{ entry.concepto }}»? No se generarán cargos desde el próximo mes. El cargo de este mes se factura igual con la próxima cuota y los gastos anteriores se conservan. Esta acción no se puede deshacer.</p>
                <div class="expense-programmed__actions">
                  <button class="cash-history expense-programmed__button" type="button" :disabled="expenseBusy" @click="programmedToDelete = null">Cancelar</button>
                  <button class="expense-programmed__delete expense-programmed__button" type="button" :disabled="expenseBusy" :class="{ 'loading-indicator': expenseBusy && programmedToDelete === entry.id }" :aria-busy="(expenseBusy && programmedToDelete === entry.id) || undefined" @click="deleteProgrammed(entry)">
                    <Trash2 v-if="!expenseBusy" :size="14" /> Sí, eliminar
                  </button>
                </div>
              </div>
            </article>
          </section>
          <AppAlert v-if="expenseError">{{ expenseError }}</AppAlert>
          <p v-if="expenseSuccess" class="expense-success" role="status">{{ expenseSuccess }}</p>
        </div>
        <footer class="cash-modal__footer expense-modal__footer">
          <button class="cash-history cash-modal__footer-button cash-modal__footer-cash-history expense-modal__footer-button" type="button" :disabled="expenseBusy || expenseLoading" @click="closeExpense">Cerrar</button>
          <button
            v-if="expenseTab === 'GASTOS'"
            class="cash-history cash-modal__footer-button cash-modal__footer-cash-history expense-modal__footer-button"
            type="submit"
            form="expense-panel-gastos"
            :disabled="expenseBusy || expenseLoading"
            :class="{ 'loading-indicator': expenseBusy }"
            :aria-busy="expenseBusy || undefined"
          >
            {{ expenseBusy ? 'Guardando...' : 'Registrar reintegro' }}
          </button>
        </footer>
      </section>
    </div>
  </AdminShell>
</template>

<style scoped>
@layer blocks {
  .excel-date-range { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
  .excel-date-range__input { width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid var(--t-line-cfd9d3); border-radius: 8px; padding: 10px 12px; background: var(--t-bg-ffffff); color: var(--t-fg-24352b); font: inherit; }
  .excel-date-range__input:focus-visible { outline: 2px solid var(--t-line-078844); outline-offset: 2px; }
  .excel-modal { width: min(100%, 640px); }
  .excel-options { min-width: 0; margin: 0 0 20px; padding: 0; border: 0; }
  .excel-options__legend { margin-bottom: 10px; color: var(--t-fg-34473b); font-size: 0.95rem; font-weight: 700; }
  .excel-options__label { display: flex; align-items: center; gap: 10px; min-height: 42px; color: var(--t-fg-445249); font-size: 0.95rem; cursor: pointer; }
  /* Va después de excel-options__label (la etiqueta de fecha lleva las dos clases): texto arriba del campo. */
  .excel-date-range__label { display: grid; gap: 6px; min-width: 0; }
  .excel-options__input[type="checkbox"],.excel-options__input[type="radio"] { flex-shrink: 0; width: 18px; height: 18px; margin: 0; accent-color: var(--t-fg-07974e); }
  .excel-options__input:focus-visible { outline: 2px solid var(--t-line-07974e); outline-offset: 2px; }
  .excel-states { display: flex; flex-wrap: wrap; gap: 10px 20px; }
  .excel-search { box-sizing: border-box; width: 100%; margin-bottom: 8px; }
  .excel-search__icon { flex-shrink: 0; }
  .excel-select-all { padding: 6px 0; font-size: 0.95rem; }
  .excel-company-list { max-height: 250px; overflow-y: auto; border-top: 1px solid var(--t-line-e0e6eb); border-bottom: 1px solid var(--t-line-e0e6eb); }
  .excel-options__excel-company { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 10px; padding: 12px 4px; border-bottom: 1px solid var(--t-line-edf0f3); }
  .excel-company:last-child { border-bottom: 0; }
  .excel-company__name { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
  .excel-company__name-value { color: var(--t-fg-34473b); font-size: 0.95rem; font-weight: 600; }
  .excel-company__name-note { color: var(--t-fg-526159); font-size: 0.875rem; }
  .excel-empty { margin: 12px 0; color: var(--t-fg-526159); font-size: 0.95rem; line-height: 1.5; }
  .excel-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .excel-footer__count { color: var(--t-fg-526159); font-size: 0.95rem; }
  .excel-footer__box { display: flex; flex-wrap: wrap; gap: 8px; }
  .excel-footer__button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: auto; min-height: 44px; font-size: 0.95rem; }
  .cash-modal, .history-modal { display: flex; flex-direction: column; max-height: calc(100dvh - 40px); border-radius: 8px; }
  .cash-modal__body, .history-list { overflow-y: auto; min-height: 0; }
  .cash-modal__header, .cash-modal__footer, .history-modal__header, .history-modal__footer { flex-shrink: 0; }
  .cash-table__actions-button,.expense-programmed__button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
  .cash-table__actions { min-width: 260px; }
  .account-summary { display: grid; gap: 9px; margin: 0 0 20px; font-size: 12px; }
  .account-summary__box { display: flex; justify-content: space-between; gap: 12px; }
  .account-summary__term { color: var(--t-fg-68737c); }
  .account-summary__value { margin: 0; font-weight: 700; text-align: right; }
  .account-result { color: var(--t-fg-34473b); background: var(--t-bg-eef8f2); padding: 10px; font-size: 12px; line-height: 1.5; }
  .cash-amount-error { margin: 0; color: var(--t-fg-a52c32); font-size: 0.95rem; }
  .cash-amount__input[aria-invalid="true"] { border-color: var(--t-line-a52c32); }
  .account-credit { color: var(--t-fg-08775f) !important; }
  .cash-table__cell--credit { color: var(--t-fg-005c36) !important; font-weight: 800; }
  .account-debt { color: var(--t-fg-a52c32) !important; }
  .history-summary { grid-template-columns: 1fr 1fr; }
  .history-summary__label { font-size: 0.875rem; }
  .history-summary__value { font-size: 1.25rem; }
  .history-date-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)) 40px; align-items: end; gap: 14px; width: calc(100% - 48px); max-width: 520px; margin: 8px auto 24px; flex-shrink: 0; }
  .history-date-filters__label { display: grid; gap: 6px; min-width: 0; color: var(--t-fg-445249); font-size: 0.95rem; font-weight: 600; }
  .history-date-filters__input { box-sizing: border-box; width: 100%; min-width: 0; min-height: 42px; padding: 8px 10px; border: 1px solid var(--t-line-e0e6eb); border-radius: 6px; background: var(--t-bg-ffffff); color: var(--t-fg-34473b); font: inherit; font-size: 0.95rem; }
  .history-date-filters__button { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 42px; border: 1px solid var(--t-line-e0e6eb); border-radius: 6px; background: var(--t-bg-ffffff); color: var(--t-fg-526159); cursor: pointer; }
  .history-date-filters__input:focus-visible,.history-date-filters__button:focus-visible { outline: 2px solid var(--t-line-07974e); outline-offset: 2px; }
  .history-date-error { width: calc(100% - 48px); max-width: 520px; margin: 0 auto 16px; color: var(--t-fg-a52c32); font-size: 0.95rem; }
  .history-entry { padding-bottom: 18px; grid-template-columns: 16px minmax(0, 1fr) auto; }
  .history-entry__text,.history-entry__concept,.history-entry__time { overflow-wrap: anywhere; font-size: 0.95rem; }
  .history-entry__concept { font-size: 1rem; font-weight: 600; }
  .history-entry__aside .history-entry__amount { font-size: 1.05rem; }
  .expense-modal { width: min(100%, 480px); }
  .expense-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); flex-shrink: 0; border-bottom: 1px solid var(--t-line-e0e6eb); }
  .expense-tabs__button { min-height: 48px; padding: 12px 8px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--t-fg-526159); font: inherit; font-size: 12px; font-weight: 600; line-height: 1.4; cursor: pointer; overflow-wrap: anywhere; }
  .expense-tabs__button[aria-selected="true"] { border-bottom-color: var(--t-line-07974e); color: var(--t-fg-08775f); background: var(--t-bg-eef8f2); }
  .expense-tabs__button:focus-visible { outline: 2px solid var(--t-line-07974e); outline-offset: -4px; }
  .expense-recurring { display: flex; align-items: center; gap: 8px; margin: 16px 0; color: var(--t-fg-526159); font-size: 12px; }
  .expense-recurring__input { accent-color: var(--t-fg-07974e); }
  .expense-modal__footer { display: flex; gap: 12px; }
  .expense-modal__footer-button.expense-modal__footer-button { flex: 1; min-width: 0; width: auto; min-height: 36px; white-space: normal; }
  .expense-programmed { margin-top: 0; }
  .expense-pending { margin-top: 8px; }
  .expense-programmed__subheading { margin: 16px 0; font-size: 14px; line-height: 1.5; }
  .expense-programmed__count { display: block; color: var(--t-fg-68737c); font-size: 12px; font-weight: 400; }
  .expense-programmed__notice { display: flex; align-items: flex-start; gap: 8px; margin: 16px 0; padding: 12px 0; border-top: 1px solid var(--t-line-e0e6eb); border-bottom: 1px solid var(--t-line-e0e6eb); color: var(--t-fg-526159); font-size: 12px; line-height: 1.5; }
  .expense-programmed__notice-icon { flex-shrink: 0; margin-top: 2px; }
  .expense-programmed__entry { padding: 16px 0; border-bottom: 1px solid var(--t-line-e0e6eb); }
  .expense-programmed__header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .expense-programmed__detail { display: grid; gap: 4px; min-width: 0; font-size: 12px; overflow-wrap: anywhere; }
  .expense-programmed__detail-title { font-size: 13px; }
  .expense-programmed__header .expense-programmed__actions { flex-shrink: 0; }
  .expense-programmed__toggle { display: inline-flex; align-items: center; gap: 8px; color: var(--t-fg-68737c); font-size: 12px; font-weight: 600; cursor: pointer; }
  .expense-programmed__toggle-input { margin: 0; accent-color: var(--t-fg-07974e); }
  .expense-programmed__toggle--active { color: var(--t-fg-08775f); }
  .expense-programmed__edit, .expense-programmed__delete { min-width: 36px; min-height: 36px; padding: 6px 10px; border: 1px solid var(--t-line-e0e6eb); border-radius: 6px; background: var(--t-bg-ffffff); font: inherit; font-size: 12px; cursor: pointer; }
  .expense-programmed__edit { color: var(--t-fg-08775f); }
  .expense-programmed__edit:focus-visible { outline: 2px solid var(--t-line-08775f); outline-offset: 2px; }
  .expense-programmed__delete { color: var(--t-fg-a52c32); }
  .expense-programmed__delete:focus-visible { outline: 2px solid var(--t-line-a52c32); outline-offset: 2px; }
  .expense-programmed__confirmation { margin-top: 16px; color: var(--t-fg-a52c32); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
  .expense-programmed__actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .expense-success { color: var(--t-fg-08775f); font-size: 12px; }
  :is(.cash-charge, .cash-download, .cash-filter, .cash-history, .cash-metric, .cash-modal__confirm, .cash-modal__header-button, .cash-payment__button, .expense-programmed__delete, .expense-programmed__edit, .expense-tabs__button, .history-date-filters__button, .history-modal__footer-button, .history-modal__header-button):disabled { opacity: .55; cursor: not-allowed; }
  @media (max-width: 980px) {
    .cash-table__actions { min-width: 0; display: grid; gap: 8px; }
    .cash-table__actions-button { width: 100%; min-height: 40px; }
    .excel-footer { flex-direction: column; align-items: stretch; }
    .excel-footer__box { width: 100%; }
    .excel-footer__button { flex: 1; }
  }

  @media (max-width: 450px) {
    .cash-modal-layer { padding: 10px; }
    .cash-modal, .history-modal { max-height: calc(100dvh - 20px); width: 100%; }
    .history-date-filters, .history-date-error { width: auto; max-width: none; margin-left: 20px; margin-right: 20px; }
    .history-date-filters { gap: 10px; grid-template-columns: 1fr; }
    .history-entry { grid-template-columns: 12px minmax(0, 1fr); }
    .history-entry__aside { grid-column: 2; justify-items: start; padding-top: 0; }
  }
}
</style>
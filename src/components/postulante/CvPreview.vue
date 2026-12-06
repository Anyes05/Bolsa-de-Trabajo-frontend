<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { FileText } from 'lucide-vue-next'
import { postulanteService } from '../../services/postulanteService'
import { renderFirstPage } from '../../services/pdfPreview'
import { useAuthStore } from '../../stores/auth'
import { userFacingError } from '../../utils/userMessage'

// Miniatura de la primera página del CV adjunto a una postulación. Al tocarla se abre el PDF completo.
const props = defineProps<{ cvId: number | null; nombre: string | null }>()

const auth = useAuthStore()
const canvas = ref<HTMLCanvasElement | null>(null)
const estado = ref<'cargando' | 'listo' | 'error' | 'sin-cv'>(props.cvId ? 'cargando' : 'sin-cv')
const abriendo = ref(false)
const errorAbrir = ref('')

const ANCHO = 180

onMounted(async () => {
  if (!props.cvId || !canvas.value) return
  try {
    const archivo = await postulanteService.cvArchivo(props.cvId, auth.token ?? undefined)
    await renderFirstPage(await archivo.arrayBuffer(), canvas.value, ANCHO)
    estado.value = 'listo'
  } catch {
    estado.value = 'error'
  }
})

async function abrirCompleto() {
  if (!props.cvId || abriendo.value) return
  abriendo.value = true
  errorAbrir.value = ''
  try {
    const { url } = await postulanteService.downloadCv(props.cvId, auth.token ?? undefined)
    window.open(url, '_blank', 'noopener,noreferrer')
  } catch (error) {
    errorAbrir.value = userFacingError(error, 'abrir el CV')
  } finally {
    abriendo.value = false
  }
}
</script>

<template>
  <div class="cv-preview">
    <button
      v-if="cvId"
      type="button"
      class="cv-preview__frame"
      :aria-label="`Abrir el CV ${nombre || 'de la postulación'} en una pestaña nueva`"
      :aria-busy="estado === 'cargando' || abriendo"
      @click="abrirCompleto"
    >
      <canvas v-show="estado === 'listo'" ref="canvas" class="cv-preview__canvas" />
      <span v-if="estado === 'cargando'" class="loading-indicator cv-preview__state" role="status">Cargando vista previa…</span>
      <span v-else-if="estado === 'error'" class="cv-preview__state"><FileText class="cv-preview__state-icon" :size="28" aria-hidden="true" />Vista previa no disponible. Tocá para abrir el PDF.</span>
    </button>
    <div v-else class="cv-preview__frame cv-preview__frame--empty">
      <span class="cv-preview__state"><FileText class="cv-preview__state-icon" :size="28" aria-hidden="true" />Sin CV adjunto</span>
    </div>
    <p v-if="errorAbrir" class="cv-preview__error" role="alert">{{ errorAbrir }}</p>
  </div>
</template>

<style scoped>
@layer blocks {
  .cv-preview { flex: 0 0 180px; width: 180px; }
  .cv-preview__frame {
    display: grid; place-items: center; width: 180px; aspect-ratio: 1 / 1.414; padding: 0; overflow: hidden;
    border: 1px solid var(--t-line-dce8df); border-radius: 10px; background: var(--t-bg-ffffff);
    box-shadow: 0 2px 8px #163c2914; cursor: pointer; transition: box-shadow .15s, border-color .15s;
  }
  .cv-preview__frame:hover { border-color: var(--t-line-078844); box-shadow: 0 4px 14px #163c2926; }
  .cv-preview__frame:focus-visible { outline: 2px solid var(--t-line-078844); outline-offset: 3px; }
  .cv-preview__frame--empty { cursor: default; background: var(--t-bg-eaf5ee); }
  .cv-preview__frame--empty:hover { border-color: var(--t-line-dce8df); box-shadow: 0 2px 8px #163c2914; }
  .cv-preview__canvas { display: block; width: 100%; height: 100%; object-fit: contain; }
  .cv-preview__state { display: grid; justify-items: center; gap: 8px; padding: 12px; font-size: .8rem; line-height: 1.4; text-align: center; color: var(--t-fg-64736a); }
  .cv-preview__error { margin: 6px 0 0; font-size: .8rem; color: var(--t-fg-b42318); }
  @media (max-width: 700px) {
    .cv-preview, .cv-preview__frame { width: 140px; flex-basis: 140px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .cv-preview__frame { transition: none; }
  }
}
</style>

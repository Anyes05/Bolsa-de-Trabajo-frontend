<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { isGlobalLoading } from '../services/loadingTracker'

const props = withDefaults(defineProps<{
  /** Espera antes de mostrarse, para no parpadear con respuestas instantáneas. */
  delayMs?: number
}>(), { delayMs: 150 })

const visible = ref(false)
let timer: ReturnType<typeof globalThis.setTimeout> | undefined

function clearTimer() {
  if (timer) globalThis.clearTimeout(timer)
  timer = undefined
}

watch(isGlobalLoading, (loading) => {
  clearTimer()
  if (!loading) {
    visible.value = false
    return
  }
  if (props.delayMs <= 0) {
    visible.value = true
    return
  }
  timer = globalThis.setTimeout(() => { visible.value = isGlobalLoading.value }, props.delayMs)
}, { immediate: true })

onBeforeUnmount(clearTimer)
</script>

<template>
  <div
    v-if="visible"
    class="global-loading-bar"
    role="progressbar"
    aria-label="Cargando"
    aria-valuetext="Cargando"
  >
    <span class="global-loading-bar__track" aria-hidden="true" />
  </div>
  <span class="visually-hidden" role="status" aria-live="polite">{{ visible ? 'Cargando…' : '' }}</span>
</template>

<style>
@layer blocks {
  .global-loading-bar {
    position: fixed;
    inset: 0 0 auto;
    z-index: 2000;
    height: 3px;
    overflow: hidden;
    background: color-mix(in srgb, var(--t-bg-07984c) 18%, transparent);
    pointer-events: none;
  }
  .global-loading-bar__track {
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
    background: var(--t-bg-07984c);
    animation: global-loading-slide 1.1s ease-in-out infinite;
  }
  @keyframes global-loading-slide {
    from { transform: translateX(-100%); }
    to { transform: translateX(260%); }
  }
  @media (prefers-reduced-motion: reduce) {
    .global-loading-bar__track { width: 100%; animation: global-loading-pulse 1.6s ease-in-out infinite alternate; }
    @keyframes global-loading-pulse { from { opacity: .35; } to { opacity: 1; } }
  }
}
</style>

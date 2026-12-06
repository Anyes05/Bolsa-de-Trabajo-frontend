import { onMounted, onUnmounted } from 'vue'

/**
 * Vuelve a pedir datos cuando el usuario regresa a la ventana o a la pestaña (por ejemplo, el postulante
 * vuelve a la Bolsa de Empleo después de que la empresa cambió el estado de su postulación). Como mucho
 * una vez cada `minIntervalMs`, para no repetir pedidos al cambiar de ventana seguido.
 */
export function useRefreshOnReturn(refresh: () => unknown, minIntervalMs = 10_000) {
  let lastRefresh = Date.now()

  function onReturn() {
    if (document.visibilityState === 'hidden') return
    const now = Date.now()
    if (now - lastRefresh < minIntervalMs) return
    lastRefresh = now
    void refresh()
  }

  onMounted(() => {
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
  })

  onUnmounted(() => {
    window.removeEventListener('focus', onReturn)
    document.removeEventListener('visibilitychange', onReturn)
  })
}

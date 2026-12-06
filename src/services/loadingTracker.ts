import { computed, readonly, ref } from 'vue'

/**
 * Contador global de trabajo en curso (requests HTTP y cambios de pantalla).
 * Lo lee la barra de carga de App.vue para mostrar que la aplicación está trabajando
 * aunque la vista no tenga su propio indicador.
 */
const pending = ref(0)

export const pendingLoads = readonly(pending)
export const isGlobalLoading = computed(() => pending.value > 0)

/** Marca el inicio de un trabajo; devuelve la función que lo da por terminado (idempotente). */
export function startLoading(): () => void {
  pending.value++
  let finished = false
  return () => {
    if (finished) return
    finished = true
    pending.value = Math.max(0, pending.value - 1)
  }
}

/** Ejecuta `work` contando como carga global hasta que termine (bien o con error). */
export async function trackLoading<T>(work: () => Promise<T>): Promise<T> {
  const stop = startLoading()
  try {
    return await work()
  } finally {
    stop()
  }
}

/** Solo para pruebas: deja el contador en cero. */
export function resetLoading() {
  pending.value = 0
}

import type { Router } from 'vue-router'

/** Destino que ya se intentó cargar completo después de un fallo de versión (para no recargar en ciclo). */
export const STALE_RELOAD_KEY = 'ccisj-recarga-por-version'

/**
 * El import de una vista falló porque su archivo ya no está en el servidor: la pestaña tiene cargada
 * una versión anterior a un deploy. Mensajes de Chrome/Edge, Firefox, Safari y de la precarga de Vite.
 */
export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(message)
}

/**
 * Después de un deploy, una pestaña abierta con la versión anterior pide vistas que ya no existen: el
 * import falla y la navegación se cancela sin aviso (por ejemplo, los botones del final del registro
 * «no hacían nada»). En ese caso se carga completa la página de destino, que trae la versión nueva.
 * Una sola vez por destino: si la carga completa vuelve a fallar, no se recarga en ciclo.
 */
export function installStaleChunkRecovery(router: Router, location: Pick<Location, 'assign'> = window.location) {
  router.onError((error, to) => {
    if (!isStaleChunkError(error) || sessionStorage.getItem(STALE_RELOAD_KEY) === to.fullPath) return
    sessionStorage.setItem(STALE_RELOAD_KEY, to.fullPath)
    location.assign(to.fullPath)
  })
  router.afterEach((_to, _from, failure) => {
    if (!failure) sessionStorage.removeItem(STALE_RELOAD_KEY)
  })
}

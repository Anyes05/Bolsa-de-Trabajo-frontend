// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { STALE_RELOAD_KEY, installStaleChunkRecovery, isStaleChunkError } from './staleChunkRecovery'

const Vacia = defineComponent({ render: () => h('div') })

describe('vistas de una versión anterior a un deploy', () => {
  it('reconoce el import fallido en Chrome, Firefox, Safari y la precarga de Vite', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true)
    expect(isStaleChunkError(new TypeError('error loading dynamically imported module: https://x/assets/A-1.js'))).toBe(true)
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleChunkError(new Error('Unable to preload CSS for /assets/A-1.css'))).toBe(true)
    expect(isStaleChunkError('Failed to fetch dynamically imported module')).toBe(true)
    expect(isStaleChunkError(new Error('Rol de sesión inválido'))).toBe(false)
    expect(isStaleChunkError(undefined)).toBe(false)
  })

  describe('al navegar', () => {
    let importar: () => Promise<unknown>
    const assign = vi.fn()

    function crearRouter() {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/', component: Vacia },
          { path: '/postulante/ofertas-empleo', component: () => importar() as Promise<typeof Vacia> },
          { path: '/otra', component: () => Promise.reject(new Error('Fallo de la vista')) },
        ],
      })
      installStaleChunkRecovery(router, { assign })
      return router
    }

    beforeEach(() => {
      sessionStorage.clear()
      assign.mockReset()
    })

    it('si la vista ya no existe en el servidor, carga la página de destino completa una sola vez', async () => {
      importar = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/PostulanteOfertasView-viejo.js'))
      const router = crearRouter()
      await router.push('/')

      await expect(router.push('/postulante/ofertas-empleo')).rejects.toThrow('Failed to fetch dynamically imported module')
      expect(assign).toHaveBeenCalledWith('/postulante/ofertas-empleo')
      expect(sessionStorage.getItem(STALE_RELOAD_KEY)).toBe('/postulante/ofertas-empleo')

      // Si después de la carga completa vuelve a fallar el mismo destino, no se recarga en ciclo.
      await expect(router.push('/postulante/ofertas-empleo')).rejects.toThrow()
      expect(assign).toHaveBeenCalledTimes(1)
    })

    it('una navegación que termina bien borra la marca; otros errores no recargan la página', async () => {
      importar = () => Promise.resolve(Vacia)
      const router = crearRouter()
      sessionStorage.setItem(STALE_RELOAD_KEY, '/postulante/ofertas-empleo')
      await router.push('/postulante/ofertas-empleo')
      expect(router.currentRoute.value.fullPath).toBe('/postulante/ofertas-empleo')
      expect(sessionStorage.getItem(STALE_RELOAD_KEY)).toBeNull()

      // Repetir la navegación actual es una falla («duplicada»): no borra una marca pendiente.
      sessionStorage.setItem(STALE_RELOAD_KEY, '/otra')
      await router.push('/postulante/ofertas-empleo')
      expect(sessionStorage.getItem(STALE_RELOAD_KEY)).toBe('/otra')

      await expect(router.push('/otra')).rejects.toThrow('Fallo de la vista')
      expect(assign).not.toHaveBeenCalled()
    })
  })
})

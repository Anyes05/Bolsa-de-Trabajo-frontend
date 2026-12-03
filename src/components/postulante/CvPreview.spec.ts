// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import CvPreview from './CvPreview.vue'
import { postulanteService } from '../../services/postulanteService'
import { renderFirstPage } from '../../services/pdfPreview'
import { useAuthStore } from '../../stores/auth'

vi.mock('../../services/postulanteService', () => ({ postulanteService: { cvArchivo: vi.fn(), downloadCv: vi.fn() } }))
vi.mock('../../services/pdfPreview', () => ({ renderFirstPage: vi.fn() }))

describe('vista previa del CV de una postulación', () => {
  let pinia: Pinia
  let abrir: ReturnType<typeof vi.spyOn>
  // jsdom no implementa Blob.arrayBuffer() (los navegadores sí): alcanza con un objeto que lo tenga.
  const pdf = () => ({ arrayBuffer: async () => new TextEncoder().encode('%PDF-1.7').buffer }) as unknown as Blob

  beforeEach(() => {
    vi.resetAllMocks()
    sessionStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setSession({ token: 'tok', email: 'ana@ejemplo.test', role: 'POSTULANTE' })
    abrir = vi.spyOn(window, 'open').mockReturnValue(null)
  })

  afterEach(() => abrir.mockRestore())

  const montar = (props: { cvId: number | null; nombre: string | null }) =>
    mount(CvPreview, { props, global: { plugins: [pinia] } })

  it('pide el PDF y dibuja su primera página', async () => {
    vi.mocked(postulanteService.cvArchivo).mockResolvedValue(pdf())
    vi.mocked(renderFirstPage).mockResolvedValue(undefined)
    const wrapper = montar({ cvId: 5, nombre: 'mi-cv.pdf' })
    expect(wrapper.text()).toContain('Cargando vista previa…')
    expect(wrapper.find('button').attributes('aria-busy')).toBe('true')
    await flushPromises()

    expect(postulanteService.cvArchivo).toHaveBeenCalledWith(5, 'tok')
    const [datos, canvas, ancho] = vi.mocked(renderFirstPage).mock.calls[0]
    expect(new TextDecoder().decode(datos)).toBe('%PDF-1.7')
    expect(canvas).toBe(wrapper.find('canvas').element)
    expect(ancho).toBe(180)
    expect(wrapper.find('canvas').isVisible()).toBe(true)
    expect(wrapper.text()).not.toContain('Cargando')
    expect(wrapper.find('button').attributes('aria-label')).toBe('Abrir el CV mi-cv.pdf en una pestaña nueva')
  })

  it('si no puede leer o dibujar el PDF ofrece abrirlo igual', async () => {
    vi.mocked(postulanteService.cvArchivo).mockRejectedValue(new Error('CV no encontrado'))
    const wrapper = montar({ cvId: 5, nombre: null })
    await flushPromises()
    expect(wrapper.text()).toContain('Vista previa no disponible. Tocá para abrir el PDF.')
    expect(wrapper.find('canvas').isVisible()).toBe(false)
    expect(wrapper.find('button').attributes('aria-label')).toBe('Abrir el CV de la postulación en una pestaña nueva')
  })

  it('al tocarla abre el PDF completo en una pestaña nueva', async () => {
    vi.mocked(postulanteService.cvArchivo).mockResolvedValue(pdf())
    vi.mocked(postulanteService.downloadCv).mockResolvedValue({ url: 'https://s3.test/cv.pdf' })
    const wrapper = montar({ cvId: 5, nombre: 'mi-cv.pdf' })
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(postulanteService.downloadCv).toHaveBeenCalledWith(5, 'tok')
    expect(abrir).toHaveBeenCalledWith('https://s3.test/cv.pdf', '_blank', 'noopener,noreferrer')
  })

  it('mientras abre no repite el pedido, y si falla lo informa', async () => {
    vi.mocked(postulanteService.cvArchivo).mockResolvedValue(pdf())
    let fallar: (e: Error) => void = () => {}
    vi.mocked(postulanteService.downloadCv).mockReturnValue(new Promise((_, reject) => { fallar = reject }))
    const wrapper = montar({ cvId: 5, nombre: 'mi-cv.pdf' })
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await wrapper.find('button').trigger('click')
    expect(postulanteService.downloadCv).toHaveBeenCalledTimes(1)
    fallar(new Error('Enlace vencido'))
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Enlace vencido')
    expect(abrir).not.toHaveBeenCalled()
  })

  it('sin CV adjunto lo dice y no pide nada; sin sesión pide sin token', async () => {
    const sinCv = montar({ cvId: null, nombre: null })
    await flushPromises()
    expect(sinCv.text()).toContain('Sin CV adjunto')
    expect(sinCv.find('button').exists()).toBe(false)
    expect(postulanteService.cvArchivo).not.toHaveBeenCalled()
    // Sin CV, abrir no hace nada.
    await (sinCv.vm as unknown as { abrirCompleto: () => Promise<void> }).abrirCompleto()
    expect(postulanteService.downloadCv).not.toHaveBeenCalled()

    sessionStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    vi.mocked(postulanteService.cvArchivo).mockResolvedValue(pdf())
    vi.mocked(postulanteService.downloadCv).mockResolvedValue({ url: 'https://s3.test/cv.pdf' })
    const sinSesion = montar({ cvId: 8, nombre: null })
    await flushPromises()
    await sinSesion.find('button').trigger('click')
    await flushPromises()
    expect(postulanteService.cvArchivo).toHaveBeenCalledWith(8, undefined)
    expect(postulanteService.downloadCv).toHaveBeenCalledWith(8, undefined)
  })
})

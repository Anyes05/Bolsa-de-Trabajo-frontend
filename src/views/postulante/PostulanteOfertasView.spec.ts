// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PostulanteOfertasView from './PostulanteOfertasView.vue'
import { applicantOfferService } from '../../services/applicantOfferService'
import { ApiRequestError } from '../../services/http'
import { postulanteService } from '../../services/postulanteService'
import type { JobOffer } from '../../services/types'
import { pageOf } from '../../test/pages'
import { userFacingError } from '../../utils/userMessage'

vi.mock('../../services/applicantOfferService', () => ({
  applicantOfferService: { list: vi.fn(), listRubros: vi.fn(), listApplications: vi.fn(), apply: vi.fn() },
}))
vi.mock('../../services/postulanteService', () => ({
  postulanteService: { listProfiles: vi.fn(), listCvs: vi.fn(), cvArchivo: vi.fn(), downloadCv: vi.fn() },
}))

const ShellStub = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) })

function oferta(id: number, rubroId: number, rubro: string): JobOffer {
  return {
    id, mostrarNombreEmpresa: true, socioId: 1, socioNombre: 'Empresa', rubroId, rubro, titulo: `Oferta ${id}`,
    cargo: null, descripcion: '', requisitos: null, zona: null, salario: null, tipoContrato: null,
    disponibilidadHoraria: 'FULL_TIME', vacantes: 1, fechaPublicacion: '2026-11-01', fechaCierre: null,
    estado: 'ACTIVA', postulaciones: 0,
  }
}

const ofertas = [oferta(1, 1, 'Ventas'), oferta(2, 2, 'Logística'), oferta(3, 1, 'Ventas')]

async function montar() {
  const wrapper = mount(PostulanteOfertasView, { global: { plugins: [createPinia()], stubs: { PostulanteShell: ShellStub } } })
  await flushPromises()
  return wrapper
}

const titulos = (wrapper: Awaited<ReturnType<typeof montar>>) => wrapper.findAll('.offer-card__title').map((t) => t.text())

describe('ofertas de empleo del postulante', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    // Doble del backend (PostulanteOfertaController.page): filtra por rubro y pagina.
    vi.mocked(applicantOfferService.list).mockImplementation(async ({ rubroId = null, page = 0 } = {}) => {
      const filtradas = ofertas.filter((o) => !rubroId || o.rubroId === rubroId)
      return pageOf(filtradas.slice(page * 2, page * 2 + 2), page, 2, filtradas.length)
    })
    vi.mocked(applicantOfferService.listRubros).mockResolvedValue([{ id: 1, nombreRubro: 'Ventas' }, { id: 2, nombreRubro: 'Logística' }])
    vi.mocked(applicantOfferService.listApplications).mockResolvedValue([])
    vi.mocked(postulanteService.listProfiles).mockResolvedValue([])
    vi.mocked(postulanteService.listCvs).mockResolvedValue([])
  })

  it('pide la primera página al servidor y muestra el total', async () => {
    const wrapper = await montar()
    expect(applicantOfferService.list).toHaveBeenCalledWith({ rubroId: null, page: 0 })
    expect(titulos(wrapper)).toEqual(['Oferta 1', 'Oferta 2'])
    expect(wrapper.text()).toContain('Ofertas activas (3)')
  })

  it('envía el rubro elegido al servidor (no filtra en el navegador)', async () => {
    const wrapper = await montar()
    await wrapper.find('.postulante-offers__filter select').setValue('2')
    await flushPromises()
    expect(applicantOfferService.list).toHaveBeenLastCalledWith({ rubroId: 2, page: 0 })
    expect(titulos(wrapper)).toEqual(['Oferta 2'])
    expect(wrapper.text()).toContain('Ofertas activas (1)')
  })

  it('pagina en el servidor', async () => {
    const wrapper = await montar()
    await wrapper.find('button[aria-label="Página siguiente"]').trigger('click')
    await flushPromises()
    expect(applicantOfferService.list).toHaveBeenLastCalledWith({ rubroId: null, page: 1 })
    expect(titulos(wrapper)).toEqual(['Oferta 3'])
  })

  describe('postulación', () => {
    const perfil = { id: 11, nombre: 'Perfil Ventas', visible: true, rubros: ['Ventas'] }
    const otroPerfil = { id: 12, nombre: 'Perfil Caja', visible: true, rubros: [] as string[] }
    const oculto = { id: 13, nombre: 'Oculto', visible: false, rubros: [] as string[] }
    const cv = { id: 21, perfilLaboralId: 11, nombreArchivo: 'mi-cv.pdf' }

    async function conPerfiles(perfiles: unknown[], cvs: unknown[]) {
      vi.mocked(postulanteService.listProfiles).mockResolvedValue(perfiles as never)
      vi.mocked(postulanteService.listCvs).mockResolvedValue(cvs as never)
      return montar()
    }

    const postularme = (wrapper: Awaited<ReturnType<typeof montar>>) =>
      wrapper.findAll('.offer-card')[0].findAll('button').find((b) => b.text() === 'Postularme')!

    it('sin perfil visible con CV avisa y no abre la selección', async () => {
      const wrapper = await conPerfiles([oculto, otroPerfil], [{ ...cv, perfilLaboralId: 13 }])
      await postularme(wrapper).trigger('click')
      expect(wrapper.text()).toContain('Para postularte necesitás al menos un perfil profesional visible con un CV')
      expect(wrapper.find('#apply-modal-title').exists()).toBe(false)
    })

    it('elige el perfil, confirma y marca la oferta como postulada', async () => {
      const wrapper = await conPerfiles([perfil, otroPerfil, oculto], [cv, { ...cv, id: 22, perfilLaboralId: 12, nombreArchivo: null }])
      const postulacion = { id: 1, ofertaId: 1, ofertaTitulo: 'Oferta 1', socioNombre: 'Empresa', rubro: 'Ventas', fecha: '2026-11-20T12:00:00Z', estado: 'RECIBIDA', perfilId: 12, perfilNombre: 'Perfil Caja', cvId: 22, cvNombre: null }
      vi.mocked(applicantOfferService.apply).mockResolvedValue(postulacion as never)
      vi.mocked(applicantOfferService.listApplications).mockResolvedValue([postulacion] as never)

      await postularme(wrapper).trigger('click')
      expect(wrapper.find('#apply-modal-title').text()).toBe('Seleccionar Perfil')
      const opciones = wrapper.findAll('.modal-profile')
      expect(opciones).toHaveLength(2)
      expect(opciones[0].text()).toContain('Ventas · mi-cv.pdf')
      expect(opciones[1].text()).toContain('Sin rubros indicados · CV del perfil')
      await opciones[1].find('input').setValue(true)
      await wrapper.findAll('button').find((b) => b.text() === 'Confirmar Postulación')!.trigger('click')
      await flushPromises()

      expect(applicantOfferService.apply).toHaveBeenCalledWith(1, 12)
      expect(wrapper.text()).toContain('Tu postulación se envió correctamente.')
      expect(wrapper.find('#apply-modal-title').exists()).toBe(false)
      expect(wrapper.findAll('.offer-card')[0].text()).toContain('Postulado')
    })

    const confirmar = (wrapper: Awaited<ReturnType<typeof montar>>) =>
      wrapper.findAll('button').find((b) => b.text() === 'Confirmar Postulación')!

    it('si el servidor rechaza la postulación muestra el motivo dentro del modal y deja reintentar', async () => {
      const wrapper = await conPerfiles([perfil], [cv])
      vi.mocked(applicantOfferService.apply).mockRejectedValue(new Error('Sin conexión con el servidor'))
      await postularme(wrapper).trigger('click')
      await confirmar(wrapper).trigger('click')
      await flushPromises()
      expect(wrapper.find('.modal__options .app-alert').text()).toContain('Sin conexión con el servidor')
      expect(wrapper.find('.postulante-offers .app-alert').exists()).toBe(false)
      expect(wrapper.find('#apply-modal-title').exists()).toBe(true)
      expect(confirmar(wrapper).attributes('disabled')).toBeUndefined()
      expect(applicantOfferService.list).toHaveBeenCalledTimes(1)
    })

    it('un 400 (perfil sin CV, por ejemplo) se explica en el modal sin recargar la lista', async () => {
      const wrapper = await conPerfiles([perfil], [cv])
      vi.mocked(applicantOfferService.apply).mockRejectedValue(
        new ApiRequestError(400, '/postulante/ofertas/1/postulaciones', null, 'El perfil seleccionado necesita un CV asociado'))
      await postularme(wrapper).trigger('click')
      await confirmar(wrapper).trigger('click')
      await flushPromises()
      expect(wrapper.find('.modal__options .app-alert').text()).toContain('El perfil seleccionado necesita un CV asociado')
      expect(confirmar(wrapper).attributes('disabled')).toBeUndefined()
      expect(applicantOfferService.list).toHaveBeenCalledTimes(1)
      expect(applicantOfferService.listApplications).toHaveBeenCalledTimes(1)
    })

    it.each([409, 404])('si la oferta cambió con el modal abierto (%i) lo explica ahí, no deja reintentar y actualiza la lista', async (status) => {
      const wrapper = await conPerfiles([perfil], [cv])
      const rechazo = new ApiRequestError(status, '/postulante/ofertas/1/postulaciones', null, 'La oferta ya no recibe postulaciones')
      vi.mocked(applicantOfferService.apply).mockRejectedValue(rechazo)
      await postularme(wrapper).trigger('click')
      await confirmar(wrapper).trigger('click')
      await flushPromises()

      expect(wrapper.find('.modal__options .app-alert').text()).toBe(userFacingError(rechazo, 'enviar la postulación'))
      expect(wrapper.find('.postulante-offers .app-alert').exists()).toBe(false)
      expect(confirmar(wrapper).attributes('disabled')).toBeDefined()
      // La lista de ofertas y «Mis postulaciones» se vuelven a pedir para mostrar el estado actual.
      expect(applicantOfferService.list).toHaveBeenCalledTimes(2)
      expect(applicantOfferService.listApplications).toHaveBeenCalledTimes(2)

      // Al volver a abrir el modal arranca sin el error y con el botón habilitado.
      await wrapper.findAll('button').find((b) => b.text() === 'Cancelar')!.trigger('click')
      await postularme(wrapper).trigger('click')
      expect(wrapper.find('.modal__options .app-alert').exists()).toBe(false)
      expect(confirmar(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('cancelar y el fondo cierran la selección sin postular', async () => {
      const wrapper = await conPerfiles([perfil], [cv])
      await postularme(wrapper).trigger('click')
      await wrapper.findAll('button').find((b) => b.text() === 'Cancelar')!.trigger('click')
      expect(wrapper.find('#apply-modal-title').exists()).toBe(false)
      await postularme(wrapper).trigger('click')
      await wrapper.find('.modal__backdrop').trigger('click')
      expect(wrapper.find('#apply-modal-title').exists()).toBe(false)
      expect(applicantOfferService.apply).not.toHaveBeenCalled()
    })
  })

  it('la pestaña "Mis postulaciones" lista cada postulación con su estado, y vuelve a las ofertas', async () => {
    vi.mocked(applicantOfferService.listApplications).mockResolvedValue([
      { id: 1, ofertaId: 1, ofertaTitulo: 'Oferta 1', socioNombre: 'Empresa', rubro: 'Ventas', fecha: '2026-11-20T12:00:00Z', estado: 'CONTACTADA', perfilId: 11, perfilNombre: 'Perfil Ventas', cvId: 21, cvNombre: 'mi-cv.pdf' },
      { id: 2, ofertaId: 2, ofertaTitulo: 'Oferta 2', socioNombre: 'Otra', rubro: 'Logística', fecha: '2026-11-21T12:00:00Z', estado: 'DESCARTADA', perfilId: null, perfilNombre: null, cvId: null, cvNombre: null },
    ] as never)
    const wrapper = await montar()
    const pestañas = wrapper.findAll('.postulante-offers__tab')
    expect(pestañas[1].text()).toBe('Mis postulaciones (2)')

    await pestañas[1].trigger('click')
    expect(pestañas[1].classes()).toContain('postulante-offers__tab--active')
    expect(wrapper.find('.postulante-offers__filter').exists()).toBe(false)
    const tarjetas = wrapper.findAll('.application-card')
    expect(tarjetas).toHaveLength(2)
    expect(tarjetas[0].find('.application-card__title').text()).toBe('Oferta 1')
    expect(tarjetas[0].find('.application-card__company').text()).toBe('Empresa · Ventas')
    expect(tarjetas[0].text()).toContain('Perfil Ventas')
    expect(tarjetas[0].text()).toContain('CV: mi-cv.pdf')
    expect(tarjetas[0].find('.application-card__status').text()).toBe('Contactada')
    expect(tarjetas[0].find('.application-card__status').classes()).toContain('application-card__status--contactada')
    expect(tarjetas[1].text()).toContain('Perfil anterior')
    expect(tarjetas[1].text()).not.toContain('CV:')
    expect(tarjetas[1].find('.application-card__status').text()).toBe('Descartada')

    await pestañas[0].trigger('click')
    expect(wrapper.find('.application-card').exists()).toBe(false)
    expect(titulos(wrapper)).toEqual(['Oferta 1', 'Oferta 2'])
  })

  it('al volver a la ventana actualiza el estado de «Mis postulaciones»; si falla, conserva la lista', async () => {
    const ahora = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    try {
      const recibida = { id: 1, ofertaId: 1, ofertaTitulo: 'Oferta 1', socioNombre: 'Empresa', rubro: 'Ventas', fecha: '2026-11-20T12:00:00Z', estado: 'RECIBIDA', perfilId: 11, perfilNombre: 'Perfil Ventas', cvId: 21, cvNombre: 'mi-cv.pdf' }
      vi.mocked(applicantOfferService.listApplications).mockResolvedValue([recibida] as never)
      const wrapper = await montar()
      await wrapper.findAll('.postulante-offers__tab')[1].trigger('click')
      expect(wrapper.find('.application-card__status').text()).toBe('Recibida')

      vi.mocked(applicantOfferService.listApplications).mockResolvedValue([{ ...recibida, estado: 'CONTACTADA' }] as never)
      ahora.mockReturnValue(1_011_000)
      window.dispatchEvent(new Event('focus'))
      await flushPromises()
      expect(wrapper.find('.application-card__status').text()).toBe('Contactada')

      vi.mocked(applicantOfferService.listApplications).mockRejectedValue(new Error('Sin conexión'))
      ahora.mockReturnValue(1_022_000)
      window.dispatchEvent(new Event('focus'))
      await flushPromises()
      expect(applicantOfferService.listApplications).toHaveBeenCalledTimes(3)
      expect(wrapper.find('.application-card__status').text()).toBe('Contactada')
      expect(wrapper.text()).not.toContain('Sin conexión')
      wrapper.unmount()
    } finally {
      ahora.mockRestore()
    }
  })

  it('sin postulaciones lo indica en su pestaña', async () => {
    const wrapper = await montar()
    await wrapper.findAll('.postulante-offers__tab')[1].trigger('click')
    expect(wrapper.text()).toContain('Todavía no tienes postulaciones.')
  })

  it('muestra el error si falla la carga de perfiles o postulaciones', async () => {
    vi.mocked(postulanteService.listProfiles).mockRejectedValue(new Error('Perfiles no disponibles'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Perfiles no disponibles')
  })

  it('muestra el error de carga de ofertas', async () => {
    vi.mocked(applicantOfferService.list).mockReset().mockRejectedValue(new Error('Ofertas no disponibles'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Ofertas no disponibles')
  })

describe('ofertas de empleo del postulante: estados defensivos', () => {
  it('sin CV para el perfil elegido no confirma la postulación y formatea fechas faltantes o inválidas', async () => {
    vi.mocked(applicantOfferService.list).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } as never)
    vi.mocked(applicantOfferService.listRubros).mockResolvedValue([])
    vi.mocked(applicantOfferService.listApplications).mockResolvedValue([])
    vi.mocked(postulanteService.listProfiles).mockResolvedValue([])
    vi.mocked(postulanteService.listCvs).mockResolvedValue([])
    const wrapper = await montar()
    const vm = wrapper.vm as unknown as {
      selectedProfileId: number | null; selectedProfileCv: unknown
      confirmApply: () => Promise<void>; formatDate: (value: string | null) => string
    }
    vm.selectedProfileId = 999
    expect(vm.selectedProfileCv).toBeNull()
    await vm.confirmApply()
    expect(applicantOfferService.apply).not.toHaveBeenCalled()
    expect(vm.formatDate(null)).toBe('Fecha no disponible')
    expect(vm.formatDate('no-es-fecha')).toBe('no-es-fecha')
  })
})
})

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import AdminOfferApplicationsView from './AdminOfferApplicationsView.vue'
import { ApiRequestError } from '../../services/http'
import { adminApplicantService } from '../../services/adminApplicantService'
import { offerService } from '../../services/offerService'
import type { JobOffer, ReceivedApplication } from '../../services/types'
import { openCvInNewTab } from '../../utils/openCvInNewTab'

vi.mock('../../services/offerService', () => ({ offerService: { get: vi.fn() } }))
vi.mock('../../services/adminApplicantService', () => ({
  adminApplicantService: { listOfferApplications: vi.fn(), downloadCv: vi.fn() },
}))
vi.mock('../../utils/openCvInNewTab', () => ({ openCvInNewTab: vi.fn() }))

// El layout administrativo se reemplaza por un contenedor que expone título, subtítulo y acciones.
const AdminShellStub = defineComponent({
  props: { title: String, subtitle: String, active: String },
  setup(props, { slots }) {
    return () => h('div', { class: 'shell', 'data-active': props.active, 'data-title': props.title, 'data-subtitle': props.subtitle }, [
      h('div', { class: 'acciones' }, slots['header-actions']?.()),
      slots.default?.(),
    ])
  },
})

const Vacia = defineComponent({ render: () => h('div') })

function oferta(id: number): JobOffer {
  return {
    id, mostrarNombreEmpresa: false, socioId: 1, socioNombre: 'Ferretería Centro', rubroId: 1, rubro: 'Ventas',
    titulo: `Vendedor ${id}`, cargo: null, descripcion: 'Desc', requisitos: null, zona: null, salario: null,
    tipoContrato: null, disponibilidadHoraria: 'FULL_TIME', vacantes: 1, fechaPublicacion: '2026-01-01',
    fechaCierre: null, estado: 'ACTIVA', postulaciones: 2,
  }
}

function postulacion(id: number, cambios: Partial<ReceivedApplication> = {}): ReceivedApplication {
  return {
    id, fullName: `Postulante ${id}`, initials: 'PP', profileId: id * 10, profileName: 'Vendedor', location: 'Libertad',
    tags: ['ventas', 'caja'], status: 'RECIBIDA', appliedOn: '5/12/2026', availability: 'PART_TIME', hasVehicle: true,
    license: 'Categoría A', latestJob: 'Comercio', experienceSummary: 'Tres años en atención al público', identityCard: '1.234.567-8',
    phone: '099 111 222', cvId: 5, cvFileName: 'cv.pdf', cvMeta: 'PDF · 80 KB', ...cambios,
  }
}

describe('postulaciones de una oferta (vista administrativa)', () => {
  let router: Router

  beforeEach(async () => {
    vi.resetAllMocks()
    vi.mocked(openCvInNewTab).mockImplementation(async (obtener) => { await obtener() })
    vi.mocked(adminApplicantService.downloadCv).mockResolvedValue({ url: 'https://cv.test/5' })
    router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/admin/ofertas/:offerId/postulaciones', name: 'admin-offer-applications', component: Vacia }],
    })
    await router.push('/admin/ofertas/3/postulaciones')
  })

  async function montar() {
    const wrapper = mount(AdminOfferApplicationsView, {
      global: { plugins: [router], stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
    })
    await flushPromises()
    return wrapper
  }

  it('muestra las postulaciones reales de la oferta con su estado, perfil y CV', async () => {
    vi.mocked(offerService.get).mockResolvedValue(oferta(3))
    vi.mocked(adminApplicantService.listOfferApplications).mockResolvedValue([
      postulacion(1, { status: 'CONTACTADA' }),
      postulacion(2, { phone: null, status: 'DESCARTADA', tags: [], experienceSummary: null, latestJob: null, cvId: null, location: null }),
    ])

    const wrapper = await montar()

    expect(offerService.get).toHaveBeenCalledWith(3)
    expect(adminApplicantService.listOfferApplications).toHaveBeenCalledWith(3)
    const shell = wrapper.find('.shell')
    expect(shell.attributes('data-active')).toBe('ofertas')
    expect(shell.attributes('data-title')).toBe('Vendedor 3 — Postulaciones')
    // El administrador ve el nombre real de la empresa aunque la oferta sea reservada.
    expect(shell.attributes('data-subtitle')).toBe('2 postulaciones recibidas · Ferretería Centro')
    const volver = wrapper.findComponent(RouterLinkStub)
    expect(volver.props('to')).toBe('/admin/ofertas')

    const tarjetas = wrapper.findAll('.application-card')
    expect(tarjetas).toHaveLength(2)
    expect(tarjetas[0]!.find('h2').text()).toBe('Postulante 1')
    expect(tarjetas[0]!.find('.application-phone').text()).toBe('099 111 222')
    expect(tarjetas[0]!.find('.application-status').text()).toBe('Contactada')
    expect(tarjetas[0]!.find('.application-status').classes()).toContain('application-status--contactada')
    expect(tarjetas[0]!.find('.application-profile-title').text()).toBe('Perfil: Vendedor')
    expect(tarjetas[0]!.text()).toContain('Tres años en atención al público')
    expect(tarjetas[0]!.text()).toContain('Se postuló el 5/12/2026')
    expect(tarjetas[0]!.findAll('.application-tags__tag').map((tag) => tag.text())).toEqual(['ventas', 'caja'])

    expect(tarjetas[1]!.find('.application-phone').exists()).toBe(false)
    expect(tarjetas[1]!.find('.application-status').classes()).toContain('application-status--descartada')
    expect(tarjetas[1]!.text()).toContain('Sin zona')
    expect(tarjetas[1]!.text()).toContain('Sin experiencia cargada.')
    expect(tarjetas[1]!.find('.application-tags').exists()).toBe(false)
    expect(tarjetas[1]!.find('.application-cv-button').exists()).toBe(false)
    expect(tarjetas[1]!.text()).toContain('La postulación no tiene CV adjunto.')

    await tarjetas[0]!.find('.application-cv-button').trigger('click')
    await flushPromises()
    expect(adminApplicantService.downloadCv).toHaveBeenCalledWith(10, 5)
  })

  it('usa el último empleo si no hay resumen de experiencia y avisa si el CV no abre', async () => {
    vi.mocked(offerService.get).mockResolvedValue(oferta(3))
    vi.mocked(adminApplicantService.listOfferApplications).mockResolvedValue([
      postulacion(1, { experienceSummary: null }),
    ])
    vi.mocked(openCvInNewTab).mockRejectedValue(new Error('El navegador bloqueó la pestaña de descarga.'))

    const wrapper = await montar()

    expect(wrapper.find('.application-card').text()).toContain('Comercio')
    expect(wrapper.find('.shell').attributes('data-subtitle')).toBe('1 postulación recibida · Ferretería Centro')
    await wrapper.find('.application-cv-button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('El navegador bloqueó la pestaña de descarga.')
  })

  it('sin postulaciones lo dice; si la oferta no existe no muestra ninguna', async () => {
    vi.mocked(offerService.get).mockResolvedValueOnce(oferta(3))
    vi.mocked(adminApplicantService.listOfferApplications).mockResolvedValueOnce([])
    const vacia = await montar()
    expect(vacia.text()).toContain('Todavía no hay postulaciones para esta oferta.')
    expect(vacia.find('.applications-list').exists()).toBe(false)

    vi.mocked(offerService.get).mockRejectedValueOnce(new ApiRequestError(404, '/ofertas/3', null, ''))
    vi.mocked(adminApplicantService.listOfferApplications).mockResolvedValueOnce([postulacion(1)])
    const inexistente = await montar()
    expect(inexistente.find('.shell').attributes('data-title')).toBe('Postulaciones')
    expect(inexistente.find('.shell').attributes('data-subtitle')).toBe('Oferta no encontrada')
    expect(inexistente.findAll('.application-card')).toHaveLength(0)
    expect(inexistente.text()).not.toContain('Todavía no hay postulaciones')
  })

  it('si el servidor responde 404 a las dos consultas muestra «Oferta no encontrada», sin error', async () => {
    vi.mocked(offerService.get).mockRejectedValueOnce(new ApiRequestError(404, '/ofertas/3', null, 'Oferta no encontrada'))
    vi.mocked(adminApplicantService.listOfferApplications).mockRejectedValueOnce(
      new ApiRequestError(404, '/admin/ofertas/3/postulaciones', null, 'Oferta no encontrada'))
    const wrapper = await montar()
    expect(wrapper.find('.shell').attributes('data-subtitle')).toBe('Oferta no encontrada')
    expect(wrapper.find('.app-alert--error').exists()).toBe(false)
    expect(wrapper.findAll('.application-card')).toHaveLength(0)
  })

  it('mientras carga lo indica y si falla muestra el error', async () => {
    let fallar!: (motivo: unknown) => void
    vi.mocked(offerService.get).mockResolvedValue(oferta(3))
    vi.mocked(adminApplicantService.listOfferApplications).mockReturnValue(new Promise((_, rechazar) => { fallar = rechazar }))
    const wrapper = mount(AdminOfferApplicationsView, {
      global: { plugins: [router], stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
    })
    await flushPromises()
    expect(wrapper.find('.shell').attributes('data-subtitle')).toBe('Cargando postulaciones...')

    fallar(new ApiRequestError(500, '/admin/ofertas/3/postulaciones', null, ''))
    await flushPromises()
    expect(wrapper.find('.shell').attributes('data-subtitle')).toBe('No se pudieron cargar las postulaciones')
    expect(wrapper.find('.app-alert--error').text()).toContain('No se pudo cargar las postulaciones')

    // Un 500 al pedir la oferta no se toma como «oferta no encontrada».
    vi.mocked(offerService.get).mockRejectedValueOnce(new ApiRequestError(500, '/ofertas/3', null, ''))
    vi.mocked(adminApplicantService.listOfferApplications).mockResolvedValueOnce([])
    const conError = await montar()
    expect(conError.find('.shell').attributes('data-subtitle')).toBe('No se pudieron cargar las postulaciones')
  })
})

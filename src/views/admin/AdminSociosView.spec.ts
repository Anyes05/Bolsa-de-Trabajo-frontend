// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { DOMWrapper, flushPromises, mount, VueWrapper } from '@vue/test-utils'
import AdminSociosView from './AdminSociosView.vue'
import { socioService } from '../../services/socioService'
import { sociosExcelService } from '../../services/sociosExcelService'
import { ApiRequestError } from '../../services/http'
import type { SocioRecord } from '../../services/types'
import type { Page } from '../../services/pagination'
import { pageOf, waitForSearch } from '../../test/pages'

const push = vi.fn()

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}))

vi.mock('../../services/socioService', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../services/socioService')>()
  return {
    ...original,
    socioService: {
      getSocios: vi.fn(), pageSocios: vi.fn(), getRubros: vi.fn(), updateSocio: vi.fn(), deleteSocio: vi.fn(),
      habilitarAcceso: vi.fn(), resetClaveProvisional: vi.fn(), enviarCredenciales: vi.fn(),
    },
  }
})
vi.mock('../../services/sociosExcelService', () => ({ sociosExcelService: { download: vi.fn() } }))

// El layout administrativo se reemplaza por un contenedor que solo renderiza el contenido.
const AdminShellStub = defineComponent({
  props: { title: String, subtitle: String, active: String },
  setup(props, { slots }) {
    return () => h('div', { 'data-active': props.active, 'data-title': props.title }, slots.default?.())
  },
})

const RouterLinkStub = defineComponent({
  props: { to: [String, Object] },
  setup(props, { slots }) {
    return () => h('a', { href: String(props.to) }, slots.default?.())
  },
})

function socio(id: number, extra: Partial<SocioRecord> = {}): SocioRecord {
  return {
    id, bps: `10000000${id}`, razonSocial: `Socio ${id}`, rut: '211111110011',
    telefono: '099123456', emailContacto: null, emailUsuario: null, fotoUrl: null,
    calle: 'Artigas', numero: '123', localidad: 'San José de Mayo', rubroId: 1, nombreRubro: 'Comercio',
    estadoMorosidad: 'AL_DIA', esDirectivo: false, fechaAlta: '2020-01-15', fechaBaja: null,
    fechaAniversario: '2020-03-01', activo: true, ...extra,
  }
}

const rubros = [{ id: 1, nombreRubro: 'Comercio' }, { id: 2, nombreRubro: 'Industria' }]

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

type Wrapper = VueWrapper<InstanceType<typeof AdminSociosView>>

// Doble del backend (SocioService.pageSocios): busca, filtra por estado e identifica incompletos en el servidor.
function servidor(lista: SocioRecord[]) {
  vi.mocked(socioService.pageSocios).mockImplementation(async ({ q = '', incompletos = false, estado = '' } = {}) => {
    const term = q.trim().toLowerCase()
    return pageOf(lista.filter((s) => (!incompletos || (s.camposFicticios?.length ?? 0) > 0 || s.accesoHabilitado === false)
      && (!estado || s.estadoMorosidad === estado)
      && (!term || [s.razonSocial, s.bps, s.rut, s.nombreRubro, s.emailUsuario, s.emailContacto]
        .some((v) => (v ?? '').toLowerCase().includes(term)))))
  })
  // La exportación pide el padrón completo al servidor.
  vi.mocked(socioService.getSocios).mockResolvedValue([...lista])
}

async function montar(lista: SocioRecord[]) {
  servidor(lista)
  vi.mocked(socioService.getRubros).mockResolvedValueOnce(rubros)
  const wrapper = mount(AdminSociosView, {
    global: { stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
  }) as Wrapper
  await flushPromises()
  return wrapper
}

function boton(raiz: Wrapper | DOMWrapper<Element>, texto: string) {
  const encontrado = raiz.findAll('button').find((b) => b.text().trim() === texto)
  if (!encontrado) throw new Error(`No se encontró el botón "${texto}"`)
  return encontrado
}

function fila(wrapper: Wrapper, razonSocial: string) {
  const encontrada = wrapper.findAll('tbody tr').find((tr) => tr.text().includes(razonSocial))
  if (!encontrada) throw new Error(`No se encontró la fila ${razonSocial}`)
  return encontrada
}

function modal(wrapper: Wrapper) {
  return wrapper.find('[aria-labelledby="edit-socio-title"]')
}

function campo(wrapper: Wrapper, etiqueta: string) {
  const label = modal(wrapper).findAll('label').find((l) => l.text().startsWith(etiqueta))
  if (!label) throw new Error(`No se encontró el campo ${etiqueta}`)
  return label
}

async function abrirEdicion(wrapper: Wrapper, razonSocial: string) {
  await boton(fila(wrapper, razonSocial), 'Editar').trigger('click')
}

// Simula un click que llega aunque el botón esté deshabilitado (p. ej. doble click durante una carga).
async function clickForzado(elemento: DOMWrapper<Element>) {
  elemento.element.removeAttribute('disabled')
  elemento.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flushPromises()
}

const errorApi = (detalle: string) => new ApiRequestError(400, '/admin/socios', { detail: detalle }, detalle)

describe('gestión de socios del administrador', () => {
  let confirmar: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    vi.resetAllMocks()
    confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true)
  })
  afterEach(() => {
    confirmar.mockRestore()
  })

  describe('carga y listado', () => {
    it('muestra el aviso de carga mientras llegan los datos', async () => {
      const socios = deferred<Page<SocioRecord>>()
      vi.mocked(socioService.pageSocios).mockReturnValueOnce(socios.promise)
      vi.mocked(socioService.getRubros).mockResolvedValueOnce(rubros)
      const wrapper = mount(AdminSociosView, {
        global: { stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
      })
      await nextTick()
      expect(wrapper.text()).toContain('Cargando socios...')
      socios.resolve(pageOf([]))
      await flushPromises()
      expect(wrapper.text()).toContain('No hay socios para mostrar.')
      expect(wrapper.find('[data-active]').attributes('data-active')).toBe('socios')
      expect(boton(wrapper as Wrapper, 'Descargar Excel').attributes('disabled')).toBeDefined()
    })

    it('informa si falla la carga del listado', async () => {
      vi.mocked(socioService.pageSocios).mockRejectedValueOnce(errorApi('Servidor caído'))
      vi.mocked(socioService.getRubros).mockResolvedValueOnce(rubros)
      const wrapper = mount(AdminSociosView, {
        global: { stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
      })
      await flushPromises()
      expect(wrapper.text()).toContain('Servidor caído')
      expect(wrapper.find('table').exists()).toBe(false)
    })

    it('informa si falla la carga de los rubros', async () => {
      vi.mocked(socioService.pageSocios).mockResolvedValueOnce(pageOf([]))
      vi.mocked(socioService.getRubros).mockRejectedValueOnce(errorApi('Rubros no disponibles'))
      const wrapper = mount(AdminSociosView, {
        global: { stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
      })
      await flushPromises()
      expect(wrapper.text()).toContain('Rubros no disponibles')
    })

    it('renderiza cada socio con identificador, etiquetas, estado y fechas', async () => {
      const wrapper = await montar([
        socio(1, {
          razonSocial: 'Ferretería  del Centro', esDirectivo: true, emailUsuario: 'cuenta@f.com', emailContacto: 'contacto@f.com',
          fechaBaja: '2024-05-10', camposFicticios: ['bps'], importadoMasivo: true, accesoHabilitado: false,
        }),
        socio(2, {
          razonSocial: 'beta', rut: null, nombreRubro: null,
          estadoMorosidad: 'MOROSO', fechaAlta: null, activo: false,
        }),
        socio(3, { razonSocial: 'Gamma', estadoMorosidad: 'INACTIVO', fechaAlta: 'sin-fecha', accesoHabilitado: false }),
      ])

      expect(wrapper.text()).toContain('3 socios listados')
      expect(socioService.pageSocios).toHaveBeenCalledWith({ q: '', incompletos: false, estado: '', page: 0 })
      expect(wrapper.find('a[href="/admin/socios/importacion"]').text()).toBe('Carga masiva')
      expect(wrapper.find('a[href="/admin/socios/nueva"]').text()).toContain('Nuevo Socio')

      const primera = fila(wrapper, 'Ferretería')
      expect(primera.text()).toContain('BPS 100000001')
      expect(primera.text()).toContain('Datos incompletos')
      expect(primera.text()).toContain('Sin acceso')
      expect(primera.text()).toContain('Cuenta: cuenta@f.com')
      expect(primera.text()).toContain('Contacto: contacto@f.com')
      expect(primera.find('.cash-status--green').text()).toBe('Al día')
      expect(primera.findAll('td')[4].text()).toBe('Sí')
      expect(primera.findAll('td')[6].text()).not.toBe('—')
      expect(primera.find('.company-toggle').classes()).toContain('company-toggle--on')
      expect(primera.find('.company-toggle').attributes('aria-label')).toBe('Dar de baja al socio')

      const segunda = fila(wrapper, 'beta')
      expect(segunda.text()).toContain('BPS 100000002')
      expect(segunda.text()).not.toContain('Cédula')
      expect(segunda.text()).not.toContain('Datos incompletos')
      expect(segunda.text()).not.toContain('Cuenta:')
      expect(segunda.findAll('td')[1].text()).toBe('—')
      expect(segunda.findAll('td')[2].text()).toBe('—')
      expect(segunda.find('.cash-status--yellow').text()).toBe('Moroso')
      expect(segunda.findAll('td')[4].text()).toBe('No')
      expect(segunda.findAll('td')[5].text()).toBe('—')
      expect(segunda.findAll('td')[6].text()).toBe('—')
      expect(segunda.find('.company-toggle').attributes('aria-label')).toBe('Reactivar socio')

      const tercera = fila(wrapper, 'Gamma')
      expect(tercera.find('.cash-status--red').text()).toBe('Inactivo')
      expect(tercera.findAll('td')[5].text()).toBe('sin-fecha')
      // Sin carga masiva no se marca "Sin acceso" aunque el acceso esté deshabilitado.
      expect(tercera.text()).not.toContain('Sin acceso')
    })

    it('filtra por texto en varios campos y por datos incompletos', async () => {
      const wrapper = await montar([
        socio(1, { razonSocial: 'Alfa', camposFicticios: ['rut'] }),
        socio(2, { razonSocial: 'Beta', nombreRubro: 'Industria', accesoHabilitado: false }),
        socio(3, { razonSocial: 'Gamma', emailContacto: 'ventas@gamma.uy', rut: null, nombreRubro: null }),
      ])

      const buscador = wrapper.find('input[aria-label^="Buscar socios"]')
      await buscador.setValue('  INDUSTRIA ')
      await waitForSearch()
      expect(socioService.pageSocios).toHaveBeenLastCalledWith({ q: '  INDUSTRIA ', incompletos: false, estado: '', page: 0 })
      expect(wrapper.findAll('tbody tr')).toHaveLength(1)
      expect(wrapper.text()).toContain('1 socios listados')

      await buscador.setValue('ventas@')
      await waitForSearch()
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Gamma'])

      await buscador.setValue('nadie')
      await waitForSearch()
      expect(wrapper.text()).toContain('No hay socios para mostrar.')

      await buscador.setValue('')
      await waitForSearch()
      await wrapper.find('input[type="checkbox"]').setValue(true)
      await flushPromises()
      expect(socioService.pageSocios).toHaveBeenLastCalledWith({ q: '', incompletos: true, estado: '', page: 0 })
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Alfa', 'Beta'])

      await buscador.setValue('alfa')
      await waitForSearch()
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Alfa'])
    })

    it('filtra por estado en el servidor y se combina con los otros filtros (CS8)', async () => {
      const wrapper = await montar([
        socio(1, { razonSocial: 'Alfa' }),
        socio(2, { razonSocial: 'Beta', estadoMorosidad: 'MOROSO', camposFicticios: ['rut'] }),
        socio(3, { razonSocial: 'Gamma', estadoMorosidad: 'MOROSO' }),
        socio(4, { razonSocial: 'Delta', estadoMorosidad: 'INACTIVO', activo: false }),
      ])
      const filtro = wrapper.find('select.company-state-filter__select')
      expect(filtro.findAll('option').map((o) => o.text())).toEqual(['Todos los estados', 'Al día', 'Moroso', 'Inactivo'])
      expect((filtro.element as HTMLSelectElement).value).toBe('')

      await filtro.setValue('MOROSO')
      await flushPromises()
      expect(socioService.pageSocios).toHaveBeenLastCalledWith({ q: '', incompletos: false, estado: 'MOROSO', page: 0 })
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Beta', 'Gamma'])
      expect(wrapper.text()).toContain('2 socios listados')

      await wrapper.find('input[type="checkbox"]').setValue(true)
      await flushPromises()
      expect(socioService.pageSocios).toHaveBeenLastCalledWith({ q: '', incompletos: true, estado: 'MOROSO', page: 0 })
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Beta'])

      await wrapper.find('input[type="checkbox"]').setValue(false)
      await filtro.setValue('INACTIVO')
      await flushPromises()
      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('strong').text())).toEqual(['Delta'])

      // «Todos los estados» vuelve al listado completo.
      await filtro.setValue('')
      await flushPromises()
      expect(socioService.pageSocios).toHaveBeenLastCalledWith({ q: '', incompletos: false, estado: '', page: 0 })
      expect(wrapper.findAll('tbody tr')).toHaveLength(4)
    })
  })

  describe('descarga de Excel', () => {
    it('descarga una copia del listado e indica el progreso', async () => {
      const lista = [socio(1), socio(2)]
      const wrapper = await montar(lista)
      const descarga = deferred<void>()
      vi.mocked(sociosExcelService.download).mockReturnValueOnce(descarga.promise)

      await boton(wrapper, 'Descargar Excel').trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Descargando...')
      // La exportación es masiva: pide el padrón completo al servidor, no usa solo la página visible.
      expect(socioService.getSocios).toHaveBeenCalledTimes(1)
      const enviados = vi.mocked(sociosExcelService.download).mock.calls[0][0]
      expect(enviados).toEqual(lista)
      expect(enviados).not.toBe(lista)

      // Un segundo click durante la descarga se ignora.
      await clickForzado(boton(wrapper, 'Descargando...'))
      expect(sociosExcelService.download).toHaveBeenCalledTimes(1)

      descarga.resolve()
      await flushPromises()
      expect(boton(wrapper, 'Descargar Excel').attributes('disabled')).toBeUndefined()
    })

    it('ignora la descarga si no hay socios y muestra el error si falla', async () => {
      const vacio = await montar([])
      await clickForzado(boton(vacio, 'Descargar Excel'))
      expect(sociosExcelService.download).not.toHaveBeenCalled()

      const wrapper = await montar([socio(1)])
      vi.mocked(sociosExcelService.download).mockRejectedValueOnce(errorApi('No se pudo generar'))
      await boton(wrapper, 'Descargar Excel').trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('No se pudo generar')
    })

    it('no descarga mientras el listado sigue cargando', async () => {
      const socios = deferred<Page<SocioRecord>>()
      vi.mocked(socioService.pageSocios).mockReturnValueOnce(socios.promise)
      vi.mocked(socioService.getRubros).mockResolvedValueOnce(rubros)
      const wrapper = mount(AdminSociosView, {
        global: { stubs: { AdminShell: AdminShellStub, RouterLink: RouterLinkStub } },
      }) as Wrapper
      await clickForzado(boton(wrapper, 'Descargar Excel'))
      expect(sociosExcelService.download).not.toHaveBeenCalled()
      socios.resolve(pageOf([]))
      await flushPromises()
    })
  })

  describe('alta y baja', () => {
    it('pide confirmación con las consecuencias, da de baja al socio activo y refleja el resultado', async () => {
      const wrapper = await montar([socio(1), socio(2)])
      vi.mocked(socioService.deleteSocio).mockResolvedValueOnce(socio(1, { activo: false }))

      await fila(wrapper, 'Socio 1').find('.company-toggle').trigger('click')
      await flushPromises()

      expect(confirmar).toHaveBeenCalledTimes(1)
      const pregunta = String(confirmar.mock.calls[0]![0])
      expect(pregunta).toContain('¿Dar de baja a «Socio 1»?')
      expect(pregunta).toContain('Pierde el acceso al sistema y se le cierra la sesión abierta.')
      expect(pregunta).toContain('para reactivarlo se usa el historial de socios')
      expect(socioService.deleteSocio).toHaveBeenCalledWith(1)
      expect(fila(wrapper, 'Socio 1').find('.company-toggle').attributes('aria-label')).toBe('Reactivar socio')
      expect(fila(wrapper, 'Socio 2').find('.company-toggle').attributes('aria-label')).toBe('Dar de baja al socio')
    })

    it('si se cancela la confirmación, no da de baja y el interruptor queda como estaba (CS8)', async () => {
      const wrapper = await montar([socio(1)])
      confirmar.mockReturnValueOnce(false)

      await fila(wrapper, 'Socio 1').find('.company-toggle').trigger('click')
      await flushPromises()

      expect(confirmar).toHaveBeenCalledTimes(1)
      expect(socioService.deleteSocio).not.toHaveBeenCalled()
      const interruptor = fila(wrapper, 'Socio 1').find('.company-toggle')
      expect(interruptor.classes()).toContain('company-toggle--on')
      expect(interruptor.attributes('aria-label')).toBe('Dar de baja al socio')
    })

    it('muestra el error si falla la baja', async () => {
      const wrapper = await montar([socio(1)])
      vi.mocked(socioService.deleteSocio).mockRejectedValueOnce(errorApi('Tiene deuda pendiente'))
      await fila(wrapper, 'Socio 1').find('.company-toggle').trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Tiene deuda pendiente')
    })

    it('para reactivar navega al historial de suscripción del socio', async () => {
      const wrapper = await montar([socio(5, { activo: false })])
      await fila(wrapper, 'Socio 5').find('.company-toggle').trigger('click')
      await flushPromises()
      expect(push).toHaveBeenCalledWith({ name: 'admin-socios-historial', query: { socio: 5 } })
      // Reactivar no cambia nada todavía: el reingreso se confirma en el historial, con su fecha (CS9).
      expect(confirmar).not.toHaveBeenCalled()
      expect(socioService.deleteSocio).not.toHaveBeenCalled()
    })
  })

  describe('edición', () => {
    it('precarga el formulario con los datos del socio y se cierra con cancelar o el fondo', async () => {
      const wrapper = await montar([socio(1, {
        razonSocial: 'Alfa', rubroId: 2, esDirectivo: true, localidad: 'Localidad vieja', fechaAlta: '2020-01-15T00:00:00',
        estadoMorosidad: 'MOROSO', emailUsuario: 'cuenta@alfa.uy',
      })])
      await abrirEdicion(wrapper, 'Alfa')

      expect(modal(wrapper).exists()).toBe(true)
      expect(modal(wrapper).text()).toContain('El BPS de acceso y el email de cuenta no se cambian aquí.')
      expect(modal(wrapper).find('.socio-ficticios-list').exists()).toBe(false)
      expect((campo(wrapper, 'Razón social').find('input').element as HTMLInputElement).value).toBe('Alfa')
      expect((campo(wrapper, 'Identificador de acceso').find('input').element as HTMLInputElement).value).toBe('BPS 100000001')
      expect(campo(wrapper, 'Identificador de acceso').find('input').attributes('readonly')).toBeDefined()
      expect(campo(wrapper, 'Identificador de acceso').text()).toContain('Se define solo en el alta')
      expect(campo(wrapper, 'RUT o cédula').text()).toContain('Si no tiene RUT, va la cédula.')
      expect((campo(wrapper, 'Email de cuenta').find('input').element as HTMLInputElement).value).toBe('cuenta@alfa.uy')
      expect(campo(wrapper, 'Email de cuenta').text()).toContain('Con este correo se registró el usuario.')
      expect(campo(wrapper, 'Email de contacto').text()).toContain('Con este correo se contacta a la firma.')
      expect((campo(wrapper, 'Fecha de alta').find('input').element as HTMLInputElement).value).toBe('2020-01-15')
      expect((campo(wrapper, 'Rubro').find('select').element as HTMLSelectElement).value).toBe('2')
      expect(modal(wrapper).text()).not.toContain('Estado de cuenta')
      expect((campo(wrapper, 'Es directivo').find('input').element as HTMLInputElement).checked).toBe(true)
      // La localidad que no está en el catálogo se agrega como opción.
      const localidades = campo(wrapper, 'Localidad').findAll('option').map((o) => o.text())
      expect(localidades[1]).toBe('Localidad vieja')
      expect((campo(wrapper, 'Localidad').find('select').element as HTMLSelectElement).value).toBe('Localidad vieja')
      expect(modal(wrapper).text()).not.toContain('Habilitar acceso')

      await boton(modal(wrapper), 'Cancelar').trigger('click')
      expect(modal(wrapper).exists()).toBe(false)

      await abrirEdicion(wrapper, 'Alfa')
      await modal(wrapper).find('.admin-modal__backdrop').trigger('click')
      expect(modal(wrapper).exists()).toBe(false)
    })

    it('usa valores vacíos cuando el socio no tiene datos opcionales', async () => {
      const wrapper = await montar([socio(1, {
        razonSocial: 'Vacio', bps: null, rut: null, telefono: null, calle: null, numero: null, localidad: null,
        rubroId: null, fechaAlta: null, fechaAniversario: null, emailUsuario: null, emailContacto: null,
      })])
      await abrirEdicion(wrapper, 'Vacio')
      for (const etiqueta of ['RUT o cédula', 'Teléfono', 'Calle', 'Nro puerta', 'Fecha de alta', 'Fecha de aniversario', 'Email de contacto']) {
        expect((campo(wrapper, etiqueta).find('input').element as HTMLInputElement).value).toBe('')
      }
      expect((campo(wrapper, 'Email de cuenta').find('input').element as HTMLInputElement).value).toBe('')
      expect((campo(wrapper, 'Rubro').find('select').element as HTMLSelectElement).value).toBe('')
      expect((campo(wrapper, 'Identificador de acceso').find('input').element as HTMLInputElement).value).toBe('Sin identificador')
    })

    it('marca los campos provisionales de la carga masiva y permite editarlos', async () => {
      const todos = ['bps', 'rut', 'telefono', 'emailUsuario', 'emailContacto', 'fechaAlta', 'fechaAniversario', 'rubro', 'calle', 'numero', 'localidad']
      const wrapper = await montar([socio(1, {
        razonSocial: 'Importado', importadoMasivo: true, camposFicticios: todos, accesoHabilitado: false, emailUsuario: 'tmp@ficticio',
      })])
      await abrirEdicion(wrapper, 'Importado')

      expect(modal(wrapper).text()).toContain('Los campos en amarillo son datos provisionales')
      expect(modal(wrapper).find('.socio-ficticios-list').text()).toContain('Provisionales: BPS, RUT, Teléfono, Email de cuenta')
      expect(modal(wrapper).findAll('.field-ficticio')).toHaveLength(todos.length)
      expect(campo(wrapper, 'Identificador de acceso').find('input').attributes('readonly')).toBeUndefined()
      expect(campo(wrapper, 'Identificador de acceso').text()).toContain('Completá el BPS real.')
      expect(campo(wrapper, 'RUT o cédula').text()).toContain('Completá el RUT o cédula real.')
      expect(campo(wrapper, 'Teléfono').text()).toContain('Completá el teléfono real.')
      expect(campo(wrapper, 'Email de cuenta').text()).toContain('Completá el email real de la cuenta.')
      expect(campo(wrapper, 'Email de contacto').text()).toContain('Completá el email de contacto real.')
      expect(campo(wrapper, 'Fecha de alta').text()).toContain('Fecha provisional.')
      expect(campo(wrapper, 'Fecha de aniversario').text()).toContain('vino vacía en el Excel')
      expect(campo(wrapper, 'Calle').text()).toContain('Completá la dirección real.')
      expect(modal(wrapper).text()).toContain('Habilitar acceso')

      await campo(wrapper, 'Identificador de acceso').find('input').setValue('123.456.789-0')
      await campo(wrapper, 'Email de cuenta').find('input').setValue('  real@empresa.uy ')
      vi.mocked(socioService.updateSocio).mockResolvedValueOnce(socio(1, { razonSocial: 'Importado' }))
      await modal(wrapper).find('form').trigger('submit')
      await flushPromises()

      expect(socioService.updateSocio).toHaveBeenCalledWith(1, expect.objectContaining({
        bps: '1234567890', emailUsuario: 'real@empresa.uy',
      }))
    })

    it('envía el email de cuenta provisional como null si se deja vacío', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', camposFicticios: ['emailUsuario'] })])
      await abrirEdicion(wrapper, 'Importado')
      await campo(wrapper, 'Email de cuenta').find('input').setValue('   ')
      vi.mocked(socioService.updateSocio).mockResolvedValueOnce(socio(1, { razonSocial: 'Importado' }))
      await modal(wrapper).find('form').trigger('submit')
      await flushPromises()
      expect(socioService.updateSocio).toHaveBeenCalledWith(1, expect.objectContaining({ emailUsuario: null, bps: undefined }))
    })

    it('valida RUT o cédula y rubro antes de guardar', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa', rubroId: null })])
      await abrirEdicion(wrapper, 'Alfa')

      await campo(wrapper, 'RUT o cédula').find('input').setValue('1234')
      await modal(wrapper).find('form').trigger('submit')
      expect(modal(wrapper).text()).toContain('Ingresa un RUT (12 dígitos) o una cédula (8 dígitos).')

      await campo(wrapper, 'RUT o cédula').find('input').setValue('1.234.567-8')
      await modal(wrapper).find('form').trigger('submit')
      expect(modal(wrapper).text()).toContain('Selecciona un rubro.')
      expect(socioService.updateSocio).not.toHaveBeenCalled()
    })

    it('conserva el rubro desactivado del socio, marcado como inactivo, y lo guarda sin cambiarlo (CS17)', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa', rubroId: 9, nombreRubro: 'Textil' })])
      await abrirEdicion(wrapper, 'Alfa')

      const rubro = campo(wrapper, 'Rubro').find('select')
      expect(rubro.findAll('option').map((o) => o.text())).toEqual(['Seleccionar rubro', 'Comercio', 'Industria', 'Textil (inactivo)'])
      expect((rubro.element as HTMLSelectElement).value).toBe('9')

      vi.mocked(socioService.updateSocio).mockResolvedValueOnce(socio(1, { razonSocial: 'Alfa', rubroId: 9, nombreRubro: 'Textil' }))
      await modal(wrapper).find('form').trigger('submit')
      await flushPromises()
      expect(socioService.updateSocio).toHaveBeenCalledWith(1, expect.objectContaining({ rubroId: 9 }))
      expect(modal(wrapper).exists()).toBe(false)
    })

    it('guarda los cambios normalizando el payload y actualiza la fila', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa' }), socio(2, { razonSocial: 'Beta' })])
      await abrirEdicion(wrapper, 'Alfa')

      await campo(wrapper, 'Razón social').find('input').setValue('  Alfa Renovada  ')
      await campo(wrapper, 'RUT o cédula').find('input').setValue('21.111.111-0011')
      await campo(wrapper, 'Teléfono').find('input').setValue('  ')
      await campo(wrapper, 'Email de contacto').find('input').setValue(' hola@alfa.uy ')
      await campo(wrapper, 'Calle').find('input').setValue(' 18 de Julio ')
      await campo(wrapper, 'Nro puerta').find('input').setValue('')
      await campo(wrapper, 'Fecha de alta').find('input').setValue('')
      await campo(wrapper, 'Fecha de aniversario').find('input').setValue('2021-06-01')
      await campo(wrapper, 'Rubro').find('select').setValue('2')
      await campo(wrapper, 'Localidad').find('select').setValue('Libertad')
      await campo(wrapper, 'Es directivo').find('input').setValue(true)

      const guardado = deferred<SocioRecord>()
      vi.mocked(socioService.updateSocio).mockReturnValueOnce(guardado.promise)
      await modal(wrapper).find('form').trigger('submit')
      expect(boton(modal(wrapper), 'Guardando...').attributes('disabled')).toBeDefined()

      expect(socioService.updateSocio).toHaveBeenCalledWith(1, {
        bps: undefined,
        emailUsuario: undefined,
        razonSocial: 'Alfa Renovada',
        rut: '211111110011',
        telefono: null,
        emailContacto: 'hola@alfa.uy',
        calle: '18 de Julio',
        numero: null,
        localidad: 'Libertad',
        rubroId: 2,
        esDirectivo: true,
        fechaAlta: null,
        fechaAniversario: '2021-06-01',
      })

      guardado.resolve(socio(1, { razonSocial: 'Alfa Renovada', nombreRubro: 'Industria' }))
      await flushPromises()
      expect(modal(wrapper).exists()).toBe(false)
      expect(fila(wrapper, 'Alfa Renovada').text()).toContain('Industria')
      expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    })

    it('muestra el error de guardado y mantiene el modal abierto', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa' })])
      await abrirEdicion(wrapper, 'Alfa')
      vi.mocked(socioService.updateSocio).mockRejectedValueOnce(errorApi('El RUT ya existe'))
      await modal(wrapper).find('form').trigger('submit')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('El RUT ya existe')
      expect(boton(modal(wrapper), 'Guardar cambios').attributes('disabled')).toBeUndefined()
    })
  })

  describe('acceso y clave provisional', () => {
    it('habilita el acceso mostrando la clave y el mensaje del backend', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', importadoMasivo: true, accesoHabilitado: false })])
      await abrirEdicion(wrapper, 'Importado')

      const pedido = deferred<SocioRecord>()
      vi.mocked(socioService.habilitarAcceso).mockReturnValueOnce(pedido.promise)
      await boton(modal(wrapper), 'Habilitar acceso y enviar clave').trigger('click')
      expect(boton(modal(wrapper), 'Habilitando...').attributes('disabled')).toBeDefined()
      expect(socioService.habilitarAcceso).toHaveBeenCalledWith(1)

      pedido.resolve(socio(1, {
        razonSocial: 'Importado', importadoMasivo: true, accesoHabilitado: true,
        passwordProvisional: 'Clave-123', credencialesEnvioMensaje: 'Credenciales enviadas a cuenta@x.uy',
      }))
      await flushPromises()

      expect(modal(wrapper).text()).toContain('Credenciales enviadas a cuenta@x.uy')
      expect(modal(wrapper).text()).toContain('Clave provisional generada')
      expect((modal(wrapper).find('input[autocomplete="off"]').element as HTMLInputElement).value).toBe('Clave-123')
      expect(modal(wrapper).text()).not.toContain('Habilitar acceso y enviar clave')
      expect(fila(wrapper, 'Importado').text()).not.toContain('Sin acceso')
    })

    it('usa un mensaje por defecto al habilitar si el backend no envía uno ni clave', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', accesoHabilitado: false })])
      await abrirEdicion(wrapper, 'Importado')
      vi.mocked(socioService.habilitarAcceso).mockResolvedValueOnce(socio(1, { razonSocial: 'Importado', accesoHabilitado: false }))
      await boton(modal(wrapper), 'Habilitar acceso y enviar clave').trigger('click')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('Acceso habilitado. Comunicá la clave provisional al socio.')
      expect(modal(wrapper).text()).not.toContain('Clave provisional generada')
    })

    it('muestra el error si no se puede habilitar el acceso', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', accesoHabilitado: false })])
      await abrirEdicion(wrapper, 'Importado')
      vi.mocked(socioService.habilitarAcceso).mockRejectedValueOnce(errorApi('El BPS sigue siendo provisional'))
      await boton(modal(wrapper), 'Habilitar acceso y enviar clave').trigger('click')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('El BPS sigue siendo provisional')
      expect(boton(modal(wrapper), 'Habilitar acceso y enviar clave').attributes('disabled')).toBeUndefined()
    })

    it.each([
      ['dado de baja (cuenta inactiva)', { activo: false, estadoMorosidad: 'INACTIVO' as const }],
      ['con la ficha inactiva', { activo: true, estadoMorosidad: 'INACTIVO' as const }],
    ])('no ofrece habilitar el acceso a un socio importado %s: explica que primero hay que reactivarlo (CS10)', async (_caso, estado) => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', importadoMasivo: true, accesoHabilitado: false, ...estado })])
      await abrirEdicion(wrapper, 'Importado')

      const habilitar = boton(modal(wrapper), 'Habilitar acceso y enviar clave')
      expect(habilitar.attributes('disabled')).toBeDefined()
      expect(habilitar.attributes('aria-describedby')).toBe('habilitar-acceso-inactivo')
      expect(modal(wrapper).find('#habilitar-acceso-inactivo').text())
        .toBe('Para habilitar el acceso, primero reactivá al socio desde el historial de socios: está inactivo y no puede entrar al sistema.')
      expect(modal(wrapper).text()).not.toContain('Cuando BPS y email de cuenta sean reales')
      // Ni forzando el clic se pide al servidor (que igual lo rechaza con 409).
      await clickForzado(habilitar)
      expect(socioService.habilitarAcceso).not.toHaveBeenCalled()
    })

    it('al socio activo sin acceso le explica cuándo habilitarlo y el botón queda disponible', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Importado', importadoMasivo: true, accesoHabilitado: false })])
      await abrirEdicion(wrapper, 'Importado')
      const habilitar = boton(modal(wrapper), 'Habilitar acceso y enviar clave')
      expect(habilitar.attributes('disabled')).toBeUndefined()
      expect(habilitar.attributes('aria-describedby')).toBeUndefined()
      expect(modal(wrapper).text()).toContain('Cuando BPS y email de cuenta sean reales')
      expect(modal(wrapper).find('#habilitar-acceso-inactivo').exists()).toBe(false)
      // Sin acceso habilitado todavía no hay credenciales que reenviar.
      expect(modal(wrapper).findAll('button').some((b) => b.text().includes('Reenviar credenciales'))).toBe(false)
    })

    it('restablece la clave provisional y la limpia al cerrar', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa' })])
      await abrirEdicion(wrapper, 'Alfa')
      const pedido = deferred<SocioRecord>()
      vi.mocked(socioService.resetClaveProvisional).mockReturnValueOnce(pedido.promise)

      await boton(modal(wrapper), 'Generar nueva clave').trigger('click')
      expect(boton(modal(wrapper), 'Generando...').attributes('disabled')).toBeDefined()
      // Mientras se genera la clave tampoco se puede reenviar por correo.
      expect(boton(modal(wrapper), 'Reenviar credenciales').attributes('disabled')).toBeDefined()
      expect(socioService.resetClaveProvisional).toHaveBeenCalledWith(1)
      pedido.resolve(socio(1, { razonSocial: 'Alfa', passwordProvisional: 'Nueva-456' }))
      await flushPromises()

      expect(modal(wrapper).text()).toContain('Clave provisional generada. Comunícasela al socio: tiene 24 horas para cambiarla.')
      expect((modal(wrapper).find('input[autocomplete="off"]').element as HTMLInputElement).value).toBe('Nueva-456')

      await boton(modal(wrapper), 'Cancelar').trigger('click')
      await abrirEdicion(wrapper, 'Alfa')
      expect(modal(wrapper).text()).not.toContain('Comunícasela al socio')
    })

    it('restablece aunque el backend no devuelva la clave y muestra errores', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa' })])
      await abrirEdicion(wrapper, 'Alfa')
      vi.mocked(socioService.resetClaveProvisional).mockResolvedValueOnce(socio(1, { razonSocial: 'Alfa' }))
      await boton(modal(wrapper), 'Generar nueva clave').trigger('click')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('Comunícasela al socio')
      expect(modal(wrapper).text()).not.toContain('Clave provisional generada\n')
      expect(modal(wrapper).find('input[autocomplete="off"]').exists()).toBe(false)

      vi.mocked(socioService.resetClaveProvisional).mockRejectedValueOnce(errorApi('Socio sin email'))
      await boton(modal(wrapper), 'Generar nueva clave').trigger('click')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('Socio sin email')
      expect(modal(wrapper).text()).not.toContain('Comunícasela al socio')
    })

    it('reenvía las credenciales por correo después del alta, con confirmación (CS7)', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa', emailContacto: 'contacto@alfa.uy' })])
      await abrirEdicion(wrapper, 'Alfa')
      expect(modal(wrapper).text()).toContain('«Reenviar credenciales» genera una clave nueva y se la manda por correo al socio')

      const envio = deferred<{ destinatario: string; passwordProvisional: string; mensaje: string }>()
      vi.mocked(socioService.enviarCredenciales).mockReturnValueOnce(envio.promise)
      await boton(modal(wrapper), 'Reenviar credenciales').trigger('click')
      expect(String(confirmar.mock.calls[0]![0])).toContain('¿Reenviar las credenciales a «Alfa» por correo?')
      expect(String(confirmar.mock.calls[0]![0])).toContain('la que tenga deja de servir')
      expect(socioService.enviarCredenciales).toHaveBeenCalledWith(1)
      expect(boton(modal(wrapper), 'Enviando...').attributes('disabled')).toBeDefined()
      expect(boton(modal(wrapper), 'Enviando...').attributes('aria-busy')).toBe('true')
      expect(boton(modal(wrapper), 'Generar nueva clave').attributes('disabled')).toBeDefined()

      envio.resolve({ destinatario: 'contacto@alfa.uy', passwordProvisional: 'Mail-789', mensaje: 'Credenciales enviadas a contacto@alfa.uy' })
      await flushPromises()
      expect(modal(wrapper).text()).toContain('Mail enviado a contacto@alfa.uy con las credenciales y el aviso de 24 horas.')
      expect((modal(wrapper).find('input[autocomplete="off"]').element as HTMLInputElement).value).toBe('Mail-789')
      expect(boton(modal(wrapper), 'Reenviar credenciales').attributes('disabled')).toBeUndefined()
    })

    it('si se cancela no reenvía, y si el envío falla muestra el error', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Alfa' })])
      await abrirEdicion(wrapper, 'Alfa')

      confirmar.mockReturnValueOnce(false)
      await boton(modal(wrapper), 'Reenviar credenciales').trigger('click')
      expect(socioService.enviarCredenciales).not.toHaveBeenCalled()

      vi.mocked(socioService.enviarCredenciales).mockRejectedValueOnce(errorApi('El servicio de correo no está configurado'))
      await boton(modal(wrapper), 'Reenviar credenciales').trigger('click')
      await flushPromises()
      expect(modal(wrapper).text()).toContain('El servicio de correo no está configurado')
      expect(modal(wrapper).find('input[autocomplete="off"]').exists()).toBe(false)
      expect(boton(modal(wrapper), 'Reenviar credenciales').attributes('disabled')).toBeUndefined()
    })

    it('no ofrece reenviar las credenciales a un socio dado de baja', async () => {
      const wrapper = await montar([socio(1, { razonSocial: 'Baja', activo: false, estadoMorosidad: 'INACTIVO' })])
      await abrirEdicion(wrapper, 'Baja')
      expect(modal(wrapper).findAll('button').some((b) => b.text().includes('Reenviar credenciales'))).toBe(false)
      expect(modal(wrapper).text()).not.toContain('«Reenviar credenciales»')
    })
  })

  it('sin un socio en edición, guardar, habilitar acceso, resetear la clave y reenviar no hacen nada', async () => {
    const wrapper = await montar([socio(1)])
    const vm = wrapper.vm as unknown as {
      saveEdit: () => Promise<void>; habilitarAcceso: () => Promise<void>; resetClave: () => Promise<void>; reenviarCredenciales: () => Promise<void>
    }
    await vm.saveEdit()
    await vm.habilitarAcceso()
    await vm.resetClave()
    await vm.reenviarCredenciales()
    expect(socioService.updateSocio).not.toHaveBeenCalled()
    expect(socioService.habilitarAcceso).not.toHaveBeenCalled()
    expect(socioService.resetClaveProvisional).not.toHaveBeenCalled()
    expect(socioService.enviarCredenciales).not.toHaveBeenCalled()
    expect(confirmar).not.toHaveBeenCalled()
  })
})

import { expect, test, type Page } from '@playwright/test'

/*
 * Diseño adaptable (responsive) de las tablas anchas.
 * Cuando el espacio de la tabla mide menos de 900 px, cada fila pasa a ser una tarjeta con el nombre
 * de cada dato arriba del valor. Cuenta el espacio de la tabla y no el de la pantalla: a 1024 px el
 * menú lateral deja unos 700 px, así que ahí también se ven tarjetas.
 * Los estados se muestran como una etiqueta de color, sin punto adelante.
 * La API se simula con respuestas que respetan el contrato del backend, como en caja-negra.ui.spec.ts.
 */

const ANCHOS = [
  { ancho: 1366, alto: 900, modo: 'tabla' },
  { ancho: 1024, alto: 768, modo: 'tarjetas' },
  { ancho: 390, alto: 844, modo: 'tarjetas' },
] as const

const NOMBRE_LARGO = 'Ferretería y Barraca San José de Mayo Sociedad de Responsabilidad Limitada'
const RUBRO_LARGO = 'Comercio minorista y mayorista de materiales de construcción'
const EMAIL_LARGO = 'administracion.contacto@ferreteria-y-barraca-san-jose.com.uy'

type Estado = 'AL_DIA' | 'MOROSO' | 'INACTIVO'

function pagina<T>(content: T[]) {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 }
}

function socio(id: number, razonSocial: string, estadoMorosidad: Estado) {
  const inactivo = estadoMorosidad === 'INACTIVO'
  return {
    id, bps: String(520000100 + id), razonSocial, rut: String(210000000100 + id), telefono: '099 123 456',
    emailContacto: EMAIL_LARGO, emailUsuario: `cuenta${id}@example.test`, fotoUrl: null, calle: 'Avenida General Artigas',
    numero: '1234', localidad: 'San José de Mayo', rubroId: 1, nombreRubro: RUBRO_LARGO, estadoMorosidad,
    esDirectivo: id === 1, fechaAlta: '2019-05-10', fechaBaja: inactivo ? '2026-12-01T10:00:00Z' : null,
    fechaAniversario: '2020-03-01', activo: !inactivo, camposFicticios: [], importadoMasivo: false,
    accesoHabilitado: true, silenciarCorreos: false,
  }
}

const SOCIOS = [socio(1, NOMBRE_LARGO, 'AL_DIA'), socio(2, 'Supermercado El Trébol', 'MOROSO'), socio(3, 'Panadería La Espiga Dorada', 'INACTIVO')]

const POSTULANTE_LARGO = 'María Fernanda González Rodríguez de los Santos Pereira'

const SESIONES = {
  ADMIN: { token: 'token-admin', email: 'admin@example.test', role: 'ADMIN', fullName: 'Administración CCISJ' },
  SOCIO: { token: 'token-socio', email: 'socio@example.test', role: 'SOCIO', fullName: NOMBRE_LARGO, esDirectivo: true, debeCambiarPassword: false },
  POSTULANTE: { token: 'token-postulante', email: 'postulante@example.test', role: 'POSTULANTE', fullName: POSTULANTE_LARGO },
}

const RESPUESTAS: Record<string, unknown> = {
  '/admin/socios/pagina': pagina(SOCIOS),
  '/admin/socios/rubros': [{ id: 1, nombreRubro: RUBRO_LARGO }],
  '/admin/caja': { totalSocios: 3, alDia: 1, pendiente: 1, inactivos: 1 },
  '/admin/caja/cuentas': pagina(SOCIOS.map((s, i) => ({
    socioId: s.id, bps: s.bps, razonSocial: s.razonSocial, nombreRubro: s.nombreRubro, telefono: s.telefono,
    estadoMorosidad: s.estadoMorosidad, cuotaId: 100 + i, estadoCuota: 'PENDIENTE', montoCuota: 1250, montoTimbre: 150,
    timbreRecurrente: true, periodo: '2026-11', fechaVencimiento: '2026-12-10', saldo: 2800, deudaVencida: 2800, rut: s.rut,
  }))),
  '/admin/tarifas': [{ id: 1, anio: 2026, montoBase: 1250, diaVencimiento: 10, createdAt: '2026-01-02T10:00:00Z' }],
  '/socio/directorio': pagina(SOCIOS.map((s) => ({
    id: s.id, razonSocial: s.razonSocial, rubro: s.nombreRubro, telefono: s.telefono, email: s.emailContacto,
    estadoMorosidad: s.estadoMorosidad, fechaAlta: s.fechaAlta, esDirectivo: s.esDirectivo,
  }))),
  '/socio/perfil': SOCIOS[0],
  '/ofertas': pagina([]),
  '/postulante/ofertas': pagina([]),
  '/postulante/permanencia': { requiereAccion: false },
}

async function abrir(page: Page, rol: keyof typeof SESIONES, ruta: string) {
  const sesion = SESIONES[rol]
  await page.addInitScript((valor) => sessionStorage.setItem('ccisj-session', JSON.stringify(valor)), sesion)
  await page.route('**/api/**', (route) => {
    const camino = new URL(route.request().url()).pathname.replace(/^\/api/, '')
    if (camino === '/auth/me') return route.fulfill({ json: sesion })
    if (camino in RESPUESTAS) return route.fulfill({ json: RESPUESTAS[camino] })
    return route.fulfill({ json: route.request().method() === 'GET' ? [] : {} })
  })
  await page.goto(ruta)
}

/** Cómo se ve la tabla en este momento: modo, encabezado, etiquetas, desbordes y puntos en los estados. */
function medir(page: Page, tabla: string, estado: string) {
  return page.locator(tabla).evaluate((elemento, selectorEstado) => {
    const contenedor = elemento.parentElement as HTMLElement
    const encabezado = (elemento.querySelector('thead') as HTMLElement).getBoundingClientRect()
    const filas = [...elemento.querySelectorAll('tbody tr')].map((fila) => fila.getBoundingClientRect())
    const celdas = [...elemento.querySelectorAll<HTMLElement>('tbody td')]
    const estados = [...elemento.querySelectorAll<HTMLElement>(selectorEstado)]
    return {
      tarjetas: getComputedStyle(elemento).display !== 'table',
      encabezadoVisible: encabezado.width > 1 && encabezado.height > 1,
      etiquetas: [...new Set(celdas.filter((celda) => celda.dataset.label).map((celda) => getComputedStyle(celda, '::before').content))],
      desbordeDelContenedor: contenedor.scrollWidth - contenedor.clientWidth,
      filasFueraDePantalla: filas.filter((fila) => fila.left < -1 || fila.right > innerWidth + 1).length,
      textoCortado: celdas.filter((celda) => celda.scrollWidth > celda.clientWidth + 1).map((celda) => celda.textContent?.trim()),
      estados: estados.map((elementoEstado) => elementoEstado.textContent?.trim()),
      estadosConPunto: estados.filter((elementoEstado) => elementoEstado.children.length > 0
        || getComputedStyle(elementoEstado, '::before').content !== 'none'
        || getComputedStyle(elementoEstado, '::after').content !== 'none').length,
    }
  }, estado)
}

const PANTALLAS = [
  { nombre: 'directorio de socios', rol: 'SOCIO', ruta: '/socio/directorio', tabla: '.socio-directory__table', estado: '.socio-directory__status', etiquetas: ['Rubro', 'Teléfono', 'Email', 'Estado'] },
  { nombre: 'socios del administrador', rol: 'ADMIN', ruta: '/admin/socios', tabla: '.company-table--socios', estado: '.cash-status', etiquetas: ['RUT / Cédula', 'Rubro', 'Estado', 'Directivo', 'Alta', 'Baja', 'Activo'] },
  { nombre: 'caja', rol: 'ADMIN', ruta: '/admin', tabla: '.cash-table', estado: '.cash-status', etiquetas: ['RUT / Cédula', 'Rubro', 'Saldo', 'Estado'] },
] as const

test.describe('Diseño adaptable: tablas que pasan a tarjetas y estados sin punto', () => {
  for (const pantalla of PANTALLAS) {
    test(`${pantalla.nombre}: tabla con espacio, tarjetas con etiquetas sin él, nada se sale de la pantalla`, async ({ page }) => {
      await abrir(page, pantalla.rol, pantalla.ruta)
      await expect(page.locator(pantalla.tabla).locator('tbody tr')).toHaveCount(3)

      for (const { ancho, alto, modo } of ANCHOS) {
        await page.setViewportSize({ width: ancho, height: alto })
        const medida = await medir(page, pantalla.tabla, pantalla.estado)
        const donde = `${pantalla.nombre} a ${ancho} px`

        expect(medida.tarjetas, donde).toBe(modo === 'tarjetas')
        expect(medida.encabezadoVisible, donde).toBe(modo === 'tabla')
        if (modo === 'tarjetas') {
          // Sin encabezado visible, cada valor lleva su nombre arriba (y el lector de pantalla sigue leyendo el encabezado).
          expect(medida.etiquetas, donde).toEqual(pantalla.etiquetas.map((etiqueta) => `"${etiqueta}"`))
        } else {
          expect(medida.etiquetas, donde).toEqual(['none'])
        }
        expect(medida.desbordeDelContenedor, donde).toBeLessThanOrEqual(1)
        expect(medida.filasFueraDePantalla, donde).toBe(0)
        expect(medida.textoCortado, donde).toEqual([])
        expect(medida.estados, donde).toEqual(['Al día', 'Moroso', 'Inactivo'])
        expect(medida.estadosConPunto, donde).toBe(0)
      }
    })
  }
})

test.describe('Diseño adaptable: encabezado con un nombre de cuenta largo', () => {
  // Mis ofertas suma «Nueva oferta» al encabezado; el directorio y las ofertas del postulante no tienen acciones.
  const casos = [
    { rol: 'SOCIO', ruta: '/socio/directorio', bloque: 'socio-header', nombre: NOMBRE_LARGO },
    { rol: 'SOCIO', ruta: '/socio/mis-ofertas', bloque: 'socio-header', nombre: NOMBRE_LARGO },
    { rol: 'POSTULANTE', ruta: '/postulante/ofertas-empleo', bloque: 'postulante-header', nombre: POSTULANTE_LARGO },
  ] as const
  for (const caso of casos) {
    test(`${caso.ruta}: el título conserva su ancho, el nombre cede con «…» y «Cerrar sesión» entra en la pantalla`, async ({ page }) => {
      await abrir(page, caso.rol, caso.ruta)
      const encabezado = page.locator(`.${caso.bloque}`)
      await expect(encabezado.locator('.shell-exit')).toBeVisible()

      // Entre 981 y 1180 px el nombre de la cuenta está oculto; desde 1181 px se ve.
      for (const ancho of [1024, 1180, 1181, 1280, 1440]) {
        await page.setViewportSize({ width: ancho, height: 800 })
        const medida = await encabezado.evaluate((elemento, bloque) => {
          const titulo = elemento.querySelector(`.${bloque}__titles`) as HTMLElement
          const salir = (elemento.querySelector('.shell-exit') as HTMLElement).getBoundingClientRect()
          const identidad = (elemento.querySelector(`.${bloque}__identity`) as HTMLElement).getBoundingClientRect()
          const nombre = elemento.querySelector(`.${bloque}__identity-name`) as HTMLElement
          const rol = elemento.querySelector(`.${bloque}__identity-role`) as HTMLElement
          return {
            anchoTitulo: titulo.getBoundingClientRect().width,
            tituloDesborda: titulo.scrollWidth > titulo.clientWidth + 1,
            salirDentro: salir.left >= 0 && salir.right <= innerWidth + 1,
            nombreVisible: nombre.getBoundingClientRect().width > 0,
            nombreCortado: nombre.scrollWidth > nombre.clientWidth,
            nombreCompleto: nombre.title,
            // El nombre y el rol no se salen de su bloque (antes el rol quedaba debajo del avatar).
            identidadDesborda: [nombre, rol].some((parte) => {
              const caja = parte.getBoundingClientRect()
              return caja.width > 0 && (caja.left < identidad.left - 1 || caja.right > identidad.right + 1)
            }),
          }
        }, caso.bloque)
        const donde = `${caso.ruta} a ${ancho} px`

        expect(medida.salirDentro, donde).toBe(true)
        expect(medida.tituloDesborda, donde).toBe(false)
        expect(medida.nombreVisible, donde).toBe(ancho >= 1181)
        expect(medida.identidadDesborda, donde).toBe(false)
        if (ancho >= 1181) {
          expect(medida.anchoTitulo, donde).toBeGreaterThanOrEqual(239)
          expect(medida.nombreCortado, donde).toBe(true)
          expect(medida.nombreCompleto, donde).toBe(caso.nombre)
        }
      }
    })
  }
})

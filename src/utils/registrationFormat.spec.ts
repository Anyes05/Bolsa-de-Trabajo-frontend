import { describe, expect, it } from 'vitest'
import { cedulaError, cvFileError, telefonoError } from './registrationFormat'

const MENSAJE_CEDULA = 'La cédula debe tener entre 6 y 8 números. Podés escribirla con o sin puntos y guion.'
const MENSAJE_TELEFONO = 'El teléfono debe tener entre 8 y 15 números, por ejemplo 099123456.'

describe('formatos del registro de postulantes', () => {
  it.each([
    ['', 'Ingresá tu cédula.'],
    ['   ', 'Ingresá tu cédula.'],
    ['12345', MENSAJE_CEDULA],
    ['123456789', MENSAJE_CEDULA],
    ['4.876.54A-2', MENSAJE_CEDULA],
    ['123456', ''],
    ['4.876.543-2', ''],
    [' 48765432 ', ''],
  ])('cédula "%s" → "%s"', (valor, esperado) => {
    expect(cedulaError(valor)).toBe(esperado)
  })

  it.each([
    ['', 'Ingresá un teléfono.'],
    ['0991234', MENSAJE_TELEFONO],
    ['1234567890123456', MENSAJE_TELEFONO],
    ['099-12x-456', MENSAJE_TELEFONO],
    ['43420000', ''],
    ['+598 99 123 456', ''],
  ])('teléfono "%s" → "%s"', (valor, esperado) => {
    expect(telefonoError(valor)).toBe(esperado)
  })

  it('acepta solo PDF de hasta 10 MB', () => {
    const pdf = new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' })
    const imagen = new File(['x'], 'foto.png', { type: 'image/png' })
    const pesado = new File(['%PDF'], 'grande.pdf', { type: 'application/pdf' })
    Object.defineProperty(pesado, 'size', { value: 10 * 1024 * 1024 + 1 })
    expect(cvFileError(pdf)).toBe('')
    expect(cvFileError(imagen)).toBe('El archivo «foto.png» no es un PDF. Elegí tu CV en formato PDF.')
    expect(cvFileError(pesado)).toBe('El archivo «grande.pdf» pesa más de 10 MB. Elegí un PDF más liviano.')
  })
})

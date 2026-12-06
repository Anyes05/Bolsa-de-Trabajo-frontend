import { describe, expect, it } from 'vitest'
import { closingDateLabel } from './offerClosingDate'

describe('closingDateLabel', () => {
  it('muestra el día de cierre sin correrlo por la zona horaria', () => {
    const esperado = new Date(2027, 0, 5).toLocaleDateString('es-UY', { day: '2-digit', month: 'short', year: 'numeric' })
    expect(closingDateLabel('2027-01-05')).toBe(`Cierra el ${esperado}`)
    expect(closingDateLabel('2027-01-05')).toContain('05')
  })

  it('aclara cuando la oferta no tiene fecha de cierre', () => {
    expect(closingDateLabel(null)).toBe('Sin fecha de cierre')
    expect(closingDateLabel(undefined)).toBe('Sin fecha de cierre')
    expect(closingDateLabel('')).toBe('Sin fecha de cierre')
  })

  it('deja el valor tal cual si no es una fecha', () => {
    expect(closingDateLabel('pronto')).toBe('Cierra el pronto')
  })
})

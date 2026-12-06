/**
 * Texto de la fecha de cierre de una oferta, igual en la vista del socio y en la del administrador.
 * La fecha llega sin hora («2027-01-05»): se arma en hora local para que en Uruguay no se corra un día.
 */
export function closingDateLabel(value: string | null | undefined): string {
  if (!value) return 'Sin fecha de cierre'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return `Cierra el ${value}`
  return `Cierra el ${date.toLocaleDateString('es-UY', { day: '2-digit', month: 'short', year: 'numeric' })}`
}

// Mismas reglas que RegistrationFormat del backend, para avisar en cada paso antes de enviar.

const digitCount = (value: string) => value.replace(/\D/g, '').length

/** Entre 6 y 8 números; se aceptan puntos, guion y espacios (ej.: 4.876.543-2). */
export function cedulaError(value: string): string {
  const cedula = value.trim()
  if (!cedula) return 'Ingresá tu cédula.'
  if (!/^[0-9.\-\s]+$/.test(cedula) || digitCount(cedula) < 6 || digitCount(cedula) > 8) {
    return 'La cédula debe tener entre 6 y 8 números. Podés escribirla con o sin puntos y guion.'
  }
  return ''
}

/** Entre 8 y 15 números; se aceptan +, espacios, guiones y paréntesis. */
export function telefonoError(value: string): string {
  const telefono = value.trim()
  if (!telefono) return 'Ingresá un teléfono.'
  if (!/^[0-9+()\-\s]+$/.test(telefono) || digitCount(telefono) < 8 || digitCount(telefono) > 15) {
    return 'El teléfono debe tener entre 8 y 15 números, por ejemplo 099123456.'
  }
  return ''
}

export const CV_MAX_MB = 10

/** Valida el archivo de CV elegido: solo PDF y hasta 10 MB. */
export function cvFileError(file: File): string {
  if (file.type !== 'application/pdf') {
    return `El archivo «${file.name}» no es un PDF. Elegí tu CV en formato PDF.`
  }
  if (file.size > CV_MAX_MB * 1024 * 1024) {
    return `El archivo «${file.name}» pesa más de ${CV_MAX_MB} MB. Elegí un PDF más liviano.`
  }
  return ''
}

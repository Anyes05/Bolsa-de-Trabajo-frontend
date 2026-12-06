export type Role = 'ADMIN' | 'SOCIO' | 'POSTULANTE'

export type EstadoMorosidad = 'AL_DIA' | 'MOROSO' | 'INACTIVO'

export type EstadoCuota = 'PENDIENTE' | 'PAGADO'

export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'COBRADOR'

export type RubroOption = {
  id: number
  nombreRubro: string
}

export type TipoIdentificadorSocio = 'BPS' | 'CEDULA'

export type SocioRecord = {
  id: number
  bps: string | null
  cedula: string | null
  tipoIdentificador: TipoIdentificadorSocio | null
  razonSocial: string
  rut: string | null
  telefono: string | null
  emailContacto: string | null
  emailUsuario: string | null
  fotoUrl: string | null
  calle: string | null
  numero: string | null
  localidad: string | null
  rubroId: number | null
  nombreRubro: string | null
  estadoMorosidad: EstadoMorosidad
  esDirectivo: boolean
  fechaAlta: string | null
  fechaBaja: string | null
  fechaAniversario: string | null
  activo: boolean
  passwordProvisional?: string | null
  credencialesEnviadas?: boolean | null
  credencialesEnvioMensaje?: string | null
  camposFicticios?: string[]
  importadoMasivo?: boolean
  accesoHabilitado?: boolean
  silenciarCorreos?: boolean
}

export type SocioCreatePayload = {
  tipoIdentificador: TipoIdentificadorSocio
  identificador: string
  email: string
  razonSocial: string
  rut: string
  telefono?: string | null
  emailContacto?: string | null
  calle: string
  numero?: string | null
  localidad: string
  rubroId: number
  esDirectivo: boolean
  fechaAlta?: string | null
  fechaAniversario?: string | null
}

export type CredencialesEnviadas = {
  destinatario: string
  passwordProvisional: string
  mensaje: string
}

export type SocioUpdatePayload = {
  bps?: string | null
  emailUsuario?: string | null
  razonSocial: string
  rut: string
  telefono?: string | null
  emailContacto?: string | null
  calle: string
  numero?: string | null
  localidad: string
  rubroId: number
  esDirectivo: boolean
  fechaAlta?: string | null
  fechaAniversario?: string | null
}

export type CuentaCaja = {
  socioId: number
  bps: string | null
  razonSocial: string
  nombreRubro: string | null
  telefono: string | null
  estadoMorosidad: EstadoMorosidad
  cuotaId: number | null
  estadoCuota: EstadoCuota | null
  montoCuota: number | null
  montoTimbre: number | null
  timbreRecurrente: boolean
  periodo: string | null
  fechaVencimiento: string | null
  saldo: number
  deudaVencida: number
  rut: string | null
  cedula: string | null
}

export type CajaResumen = {
  totalSocios: number
  alDia: number
  pendiente: number
  inactivos: number
}

export type MovimientoCaja = {
  id: number
  tipo: 'CUOTA' | 'REINTEGRO' | 'PAGO'
  concepto: string
  fecha: string
  fechaVencimiento: string | null
  monto: number
  saldoAnterior: number
  saldoResultante: number
  saldoFavorUtilizado: number
  pendiente: number
  metodoPago: MetodoPago | null
  referencia: string | null
  observaciones: string | null
  /** true = reintegro/timbre recurrente; false = puntual; null = no aplica */
  recurrente: boolean | null
}

export type ReintegroProgramado = {
  id: number
  concepto: string
  monto: number
  activo: boolean
  /** Tipo que tendrá el reintegro al emitirse. */
  tipo?: 'PUNTUAL' | 'RECURRENTE'
  /** true: cargo pendiente que se emite una sola vez con la próxima facturación (mes vencido). */
  unico?: boolean
  /** Primer período (YYYY-MM-01) que se factura. */
  periodo?: string | null
}

export type RegistrarReintegroPayload = {
  concepto: string
  monto: number
  recurrente: boolean
}

export type HistorialCaja = {
  socioId: number
  razonSocial: string
  bps: string | null
  nombreRubro: string | null
  estadoMorosidad: EstadoMorosidad
  saldo: number
  deudaVencida: number
  movimientos: MovimientoCaja[]
  reintegrosProgramados: ReintegroProgramado[]
  rut: string | null
  cedula: string | null
}

export type RegistrarCobroPayload = {
  socioId: number
  metodoPago: MetodoPago
  montoRecibido: number
  nroCobranzaExterno?: string | null
  observaciones?: string | null
}

export type Tarifa = {
  id: number
  anio: number
  montoBase: number
  diaVencimiento: number
  createdAt: string
}

export type GuardarTarifaPayload = {
  anio: number
  montoBase: number
  diaVencimiento: number
}

export type FacturacionGenerada = {
  periodo: string
  tarifaId: number
  sociosActivos: number
  cuotasGeneradas: number
  cuotasExistentes: number
}

export type AuthResponse = {
  token: string
  email: string
  role: Role
  fullName?: string | null
  esDirectivo?: boolean | null
  debeCambiarPassword?: boolean | null
}

export type CurrentUserResponse = {
  email: string
  fotoUrl: string | null
  roles: unknown[]
  fullName: string | null
  esDirectivo?: boolean | null
  debeCambiarPassword?: boolean | null
}

export type ChangePasswordPayload = {
  currentPassword: string
  newPassword: string
}

export type RegisterApplicantPayload = {
  fullName: string
  identityCard: string
  phone: string
  email: string
  password: string
  residenceArea: string
  profileName: string
  sectors: string[]
  availability: 'FULL_TIME' | 'PART_TIME'
  hasVehicle: boolean
  latestJob: string
  experienceDescription: string
  acceptedTerms: boolean
}

export type GoogleCredential = { credential: string; nonce: string }
export type GoogleRegistration = {
  registrationToken: string
  fullName: string
  email: string
  fotoUrl: string | null
}
export type GoogleAuthResult =
  | { status: 'LOGIN'; session: AuthResponse }
  | ({ status: 'REGISTER' } & GoogleRegistration)
  | { status: 'LINK_REQUIRED'; email: string; fullName: string }
export type GoogleRegistrationPayload = Omit<RegisterApplicantPayload, 'email' | 'password'> & {
  registrationToken: string
}

export type CvResponse = {
  id: number
  perfilLaboralId: number | null
  resumen: string | null
  nombreArchivo: string | null
  mimeType: string | null
  sizeBytes: number | null
  fechaCarga: string
  downloadUrl: string
}

export type ProfessionalProfile = {
  id: number
  nombre: string
  disponibilidadHoraria: 'FULL_TIME' | 'PART_TIME' | 'INDEFINIDO'
  tieneVehiculo: boolean
  libreta: string | null
  ultimoEmpleo: string | null
  descripcionExperiencia: string | null
  visible: boolean
  rubros: string[]
}

export type DisponibilidadLaboral = {
  busquedaPausada: boolean
}

export type ApplicantProfileCard = {
  id: number
  fotoUrl: string | null
  applicantId: number
  fullName: string
  email: string
  phone: string | null
  initials: string
  profileName: string
  categoryLabel: string
  location: string | null
  sectors: string[]
  availability: Availability
  license: string | null
  hasVehicle: boolean
  hasApplication: boolean
  hasCv: boolean
  identityCard: string | null
  age: number | null
  experienceSummary: string | null
  latestJob: string | null
  cvFileName: string | null
  cvMeta: string | null
}

export type SocioCvLink = { url: string }

export type SocioProfileCv = {
  id: number
  fileName: string | null
  meta: string
  active: boolean
  uploadedAt: string
}

export type AdminApplicantProfile = Omit<ApplicantProfileCard, 'hasApplication'> & {
  busquedaPausada: boolean
  cuentaActiva: boolean
  visibleEnBolsa: boolean
  perfilVisible: boolean
  /** ACTIVO | INACTIVO — visible en bolsa para socios */
  estado: 'ACTIVO' | 'INACTIVO'
}

export type PersonalProfile = {
  nombreCompleto: string
  cedulaIdentidad: string | null
  telefono: string | null
  zonaResidencia: string | null
  email: string
  fotoUrl: string | null
}

export type OfferStatus = 'ACTIVA' | 'PAUSADA' | 'CERRADA' | 'VENCIDA'
export type Availability = 'FULL_TIME' | 'PART_TIME' | 'INDEFINIDO'
export type ContractType = 'EFECTIVO' | 'TEMPORARIA' | 'ZAFRA' | 'PASANTIA'

export type JobOffer = {
  id: number
  mostrarNombreEmpresa: boolean
  socioId: number
  socioNombre: string
  rubroId: number
  rubro: string
  titulo: string
  cargo: string | null
  descripcion: string
  requisitos: string | null
  zona: string | null
  salario: string | null
  tipoContrato: ContractType | null
  disponibilidadHoraria: Availability
  vacantes: number
  fechaPublicacion: string
  fechaCierre: string | null
  estado: OfferStatus
  postulaciones: number
}

export type JobOfferPayload = Omit<JobOffer, 'id' | 'socioId' | 'socioNombre' | 'rubro' | 'fechaPublicacion' | 'estado' | 'postulaciones'> & {
  socioId?: number | null
}

export type ActiveSocioOption = { id: number; razonSocial: string }

export type ApplicantApplication = {
  id: number
  ofertaId: number
  ofertaTitulo: string
  socioNombre: string
  rubro: string
  fecha: string
  estado: 'RECIBIDA' | 'REVISADA' | 'CONTACTADA' | 'SELECCIONADA' | 'DESCARTADA'
  perfilId: number | null
  perfilNombre: string | null
  cvId: number | null
  cvNombre: string | null
}

export type ReceivedApplication = {
  id: number
  fullName: string
  initials: string
  profileId: number
  profileName: string
  location: string | null
  tags: string[]
  status: ApplicantApplication['estado']
  appliedOn: string
  availability: Availability
  hasVehicle: boolean
  license: string | null
  latestJob: string | null
  experienceSummary: string | null
  identityCard: string | null
  phone: string | null
  cvId: number | null
  cvFileName: string | null
  cvMeta: string | null
}

export type CvDownloadResponse = {
  url: string
}

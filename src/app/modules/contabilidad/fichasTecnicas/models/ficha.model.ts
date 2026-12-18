/**
 * Contratos de datos del módulo Fichas Técnicas Médicas.
 *
 * Reflejan las respuestas de `/api/fichas-tecnicas/*` del backend Laravel.
 * Ninguna interfaz usa `any`: si el backend agrega campos, se declaran aquí.
 */

// ─────────────────────────────────────────────────────────────────────────
// Envolturas de respuesta
// ─────────────────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  has_more: boolean;
  total?: number;
  last_page?: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
}

// ─────────────────────────────────────────────────────────────────────────
// Estados del workflow (espejo del enum EstadoFicha de PHP)
// ─────────────────────────────────────────────────────────────────────────

export type EstadoCodigo =
  | 'borrador'
  | 'generada'
  | 'autorizada'
  | 'por_aprobar'
  | 'finalizada'
  | 'rechazada'
  | 'cancelada'
  | 'actualizacion_generada'
  | 'actualizacion_en_proceso'
  | 'actualizacion_autorizada'
  | 'actualizacion_finalizada'
  | 'actualizacion_rechazada'
  | 'pendiente_agremiacion'
  | 'os_pendiente_agremiacion';

export type VigenciaEstado = 'VIGENTE' | 'PROXIMA' | 'ALERTA' | 'CRITICA' | 'VENCIDA';

export type BandejaFichas =
  | 'borradores'
  | 'procesando'
  | 'por-autorizar'
  | 'por-aprobar'
  | 'por-agremiacion'
  | 'rechazados'
  | 'finalizadas'
  | 'vencidas'
  | 'proximas-vencer';

export interface FichEstado {
  id: number;
  codigo: EstadoCodigo;
  descripcion: string;
  tipo: 'ficha' | 'actualizacion';
  color_hex: string;
  es_editable: boolean;
  es_final: boolean;
}

// ─────────────────────────────────────────────────────────────────────────
// Catálogos
// ─────────────────────────────────────────────────────────────────────────

export interface Agremiacion {
  id: number;
  nombre: string;
  nit: string | null;
  rep_legal?: string | null;
  cc_rep_legal?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  correo?: string | null;
  estado?: boolean;
}

export interface Especialidad {
  id: number;
  descripcion: string;
  perfil: string | null;
  estado?: boolean;
}

export interface Profesional {
  id: number;
  documento: string;
  nombre: string;
  tarjeta_profesional: string | null;
  correo?: string | null;
  telefono?: string | null;
  estado?: boolean;
  especialidades?: Especialidad[];
  /** Código de Fabric (código de documento, coincide con documento). */
  codigo?: string;
}

/** Profesional desde Fabric */
export interface ProfesionalDeEspecialidad {
  /** Número de documento / código Fabric del profesional. */
  codigo: string;
  nombre: string;
  identificacion?: string | null;
  profesion: string | null;
  sucursal_sede: string | null;
  /** Especialidad principal */
  especialidad?: string | null;
  /** Las tres especialidades combinadas. */
  especialidades?: string[];
  perfil?: string | null;
  estado_profesional?: string | null;
  tiene_firma?: boolean;
  correo?: string | null;
  estado_firma?: string | null;
  ubicacion?: string | null;
}

export interface ObjetoContrato {
  id: number;
  descripcion: string;
  estado?: boolean;
}

export interface TipoServicio {
  id: number;
  descripcion: string;
  estado?: boolean;
}

export interface ObsItem {
  id: number;
  descripcion: string;
  estado?: boolean;
  tipos_servicio?: TipoServicio[];
}

export interface OpcionSimple {
  value: string;
  label: string;
}

/** Forma de pago (plazo) parametrizable del contrato. */
export interface FormaPago {
  id: number;
  descripcion: string;
  dias?: number | null;
  estado?: boolean;
}

/** Alcance de la ficha. */
export type TipoAlcance = 'nacional' | 'sucursal' | 'sede';

/** Sucursal de una empresa (para el alcance). */
export interface Sucursal {
  id: number;
  nombre: string;
  id_Empresa?: number;
}

/** Sede de una sucursal (para el alcance). */
export interface Sede {
  id: number;
  nombre: string;
  id_Sucursal?: number;
}

export interface OpcionesFormulario {
  agremiaciones: Agremiacion[];
  especialidades: Especialidad[];
  objetos_contrato: ObjetoContrato[];
  tipos_servicio: TipoServicio[];
  formas_pago: FormaPago[];
  sucursales: Sucursal[];
  perfiles: OpcionSimple[];
}

/** Catálogos administrables por el rol Parametrizador. */
export type CatalogoNombre =
  | 'agremiaciones'
  | 'profesionales'
  | 'especialidades'
  | 'tipos-servicio'
  | 'objetos-contrato'
  | 'obs-items'
  | 'homologos'
  | 'formas-pago';

// ─────────────────────────────────────────────────────────────────────────
// Tarifarios
// ─────────────────────────────────────────────────────────────────────────

export type TipoManual = 'ISS 2001' | 'SOAT' | 'INSTITUCIONAL';

export interface Cups {
  id: number;
  resolucion: '2077' | '2336' | '2641';
  subcategoria: string;
  desc_subcat: string;
  grupo: string | null;
  desc_grup: string | null;
  subgrupo: string | null;
  desc_subg: string | null;
  desc_cap?: string | null;
  tipo_serv?: string | null;
  pbs?: string | null;
}

export interface CupsGrupo {
  grupo: string;
  desc_grup: string;
}

export interface CupsSubgrupo {
  subgrupo: string;
  desc_subg: string;
  grupo: string;
}

export interface Homologo {
  id: number;
  code_cups: string;
  desc_cups: string;
  tipo_manual: TipoManual;
  code_manual: string;
  desc_manual: string;
  id_tipo_servicio?: number | null;
  uvr_grupo?: string | null;
  vlr_cirujano?: string | null;
  vlr_aneste?: string | null;
  valor: string | null;
  pbs?: boolean;
  tipo_servicio?: TipoServicio | null;
}

export interface TarifaSoat {
  id: number;
  vigencia: number;
  cod: string;
  descripcion: string;
  grupo: number | null;
  vlr_cirujano: string;
  vlr_anestesia: string;
  valor: string;
}

/** Trazabilidad: fichas vigentes que contratan un CUPS. */
export interface FichaPorCups {
  id: number;
  consecutivo: string | null;
  sucursal_nombre: string | null;
  sucursal_legacy: string | null;
  empresa_nombre: string | null;
  agremiacion_nombre: string;
  especialidad_descripcion: string;
  fecha_ini: string;
  fecha_fin: string;
  dias_restantes: number;
  vigencia_estado: VigenciaEstado;
  cups: string;
  cups_descripcion: string | null;
  tipo_liquidacion: string | null;
  forma_pago: string | null;
  variacion: string | null;
  valor: string;
}

// ─────────────────────────────────────────────────────────────────────────
// Ficha técnica
// ─────────────────────────────────────────────────────────────────────────

export interface DetalleFicha {
  id: number;
  id_ficha: number;
  tipo_liquidacion: string | null;
  tipo_servicio: string | null;
  id_tipo_servicio: number | null;
  tipo_servicio_descripcion?: string | null;
  cups: string | null;
  cups_descripcion?: string | null;
  cups_resolucion?: string | null;
  grupo: string | null;
  grupo_descripcion?: string | null;
  subgrupo: string | null;
  subgrupo_descripcion?: string | null;
  forma_pago: string | null;
  homologo: string | null;
  homologo_tipo_manual?: TipoManual | null;
  homologo_descripcion?: string | null;
  variacion: string | null;
  valor: string;
  id_obs_item: number | null;
  obs_item_descripcion?: string | null;
  novedad: string | null;
}

export interface ObservacionFicha {
  id: number;
  id_ficha: number;
  desc_obs: string;
  created_at?: string;
}

export interface ComentarioFicha {
  id: number;
  id_ficha: number;
  id_usuario: number;
  id_estado: number | null;
  descripcion: string;
  created_at: string;
  usuario?: { id: number; name: string; email: string } | null;
}

export interface HistorialEstado {
  id: number;
  id_ficha: number;
  id_estado_anterior: number | null;
  id_estado_nuevo: number;
  id_usuario: number | null;
  observacion: string | null;
  created_at: string;
  estado_anterior?: { id: number; codigo: string; descripcion: string } | null;
  estado_nuevo?: { id: number; codigo: string; descripcion: string } | null;
  usuario?: { id: number; name: string; email: string } | null;
}

export interface Ficha {
  id: number;
  consecutivo: string | null;
  id_padre: number | null;
  version: number;
  id_empresa: number | null;
  id_sucursal: number | null;
  sucursal_legacy: string | null;
  id_agremiacion: number;
  id_objeto_contrato: number;
  id_forma_pago: number | null;
  id_especialidad: number;
  tipo_alcance?: TipoAlcance;
  vlr_contrato: string;
  fecha_ini: string;
  fecha_fin: string;
  id_estado: number;
  id_user_reg: number;
  fecha_reg: string | null;
  user_autoriza_id: number | null;
  fecha_autoriza: string | null;
  obs_autoriza: string | null;
  user_aprueba_id: number | null;
  fecha_aprueba: string | null;
  obs_aprueba: string | null;
  obs_os: string | null;
  novedad: string | null;
  total_detalles: number;
  valor_total_detalles: string;
  total_profesionales: number;
  dias_restantes: number | null;
  vigencia_estado: VigenciaEstado | null;

  estado?: FichEstado;
  agremiacion?: Agremiacion;
  especialidad?: Especialidad;
  objetoContrato?: ObjetoContrato;
  formaPago?: FormaPago | null;
  sucursales?: Sucursal[];
  sedes?: Sede[];
  empresa?: { id: number; nombre: string; prefijo: string } | null;
  sucursal?: { id: number; nombre: string } | null;
  generador?: { id: number; name: string; email: string } | null;
  autorizador?: { id: number; name: string; email: string } | null;
  aprobador?: { id: number; name: string; email: string } | null;
  profesionales?: Profesional[];
  detalles?: DetalleFicha[];
  observaciones?: ObservacionFicha[];
  comentarios?: ComentarioFicha[];
  padre?: Pick<Ficha, 'id' | 'consecutivo' | 'fecha_ini' | 'fecha_fin' | 'vlr_contrato'> | null;
  versiones?: Pick<Ficha, 'id' | 'id_padre' | 'consecutivo' | 'version' | 'id_estado'>[];
}

// ─────────────────────────────────────────────────────────────────────────
// Payloads de escritura
// ─────────────────────────────────────────────────────────────────────────

export interface CrearFichaPayload {
  id_agremiacion: number;
  id_objeto_contrato: number;
  id_especialidad: number;
  id_forma_pago?: number | null;
  vlr_contrato: number;
  fecha_ini: string;
  fecha_fin: string;
  /** Alcance de la ficha: nacional (todo), sucursal(es) o sede(s). */
  tipo_alcance?: TipoAlcance;
  /** IDs de sucursales del alcance (si tipo_alcance = 'sucursal'). */
  sucursales?: number[];
  /** IDs de sedes del alcance (si tipo_alcance = 'sede'). */
  sedes?: number[];
  /** Códigos de documento de los profesionales (desde Fabric). */
  profesionales: string[];
  /** Mapa opcional código→nombre para guardar el nombre real del profesional. */
  profesionales_info?: Record<string, string>;
  id_empresa?: number | null;
  id_sucursal?: number | null;
  sucursal_legacy?: string | null;
  id_padre?: number | null;
  obs_os?: string | null;
}

export type ActualizarFichaPayload = Partial<CrearFichaPayload> & {
  novedad?: string | null;
};

export interface DetallePayload {
  tipo_liquidacion?: string | null;
  tipo_servicio?: string | null;
  id_tipo_servicio?: number | null;
  cups?: string | null;
  cups_descripcion?: string | null;
  grupo?: string | null;
  grupo_descripcion?: string | null;
  subgrupo?: string | null;
  subgrupo_descripcion?: string | null;
  forma_pago?: string | null;
  homologo?: string | null;
  variacion?: string | null;
  valor: number;
  id_obs_item?: number | null;
  novedad?: string | null;
}

export interface CrearActualizacionPayload {
  obs_os: string;
  fecha_ini?: string;
  fecha_fin?: string;
  vlr_contrato?: number;
  /** Códigos de documento (Fabric) */
  profesionales?: string[];
  detalles?: DetallePayload[];
}

// ─────────────────────────────────────────────────────────────────────────
// Conflictos de profesionales (regla crítica de negocio)
// ─────────────────────────────────────────────────────────────────────────

export interface ConflictoProfesional {
  id_profesional: number;
  nombre_profesional: string;
  documento: string;
  id_ficha: number;
  consecutivo: string;
  fecha_ini: string;
  fecha_fin: string;
  sucursal: string | null;
}

export interface RespuestaConflictos {
  success: boolean;
  tiene_conflictos: boolean;
  conflictos: ConflictoProfesional[];
}

/** Cuerpo de un 409 devuelto por el backend al guardar con conflictos. */
export interface ErrorConflicto {
  success: false;
  message: string;
  conflictos: ConflictoProfesional[];
}

// ─────────────────────────────────────────────────────────────────────────
// Dashboard
// ─────────────────────────────────────────────────────────────────────────

export interface IndicadoresFichas {
  total: number;
  borradores: number;
  en_proceso: number;
  por_aprobar: number;
  /** Aprobadas por Vicepresidencia Financiera, esperando a la agremiación (incluidas en en_proceso). */
  pendientes_agremiacion?: number;
  pendientes_autorizacion?: number;
  pendientes_financiera?: number;
  rechazadas: number;
  finalizadas: number;
  canceladas: number;
  vigentes: number;
  vencidas: number;
  proximas_vencer: number;
  valor_contratado: number;
}

export interface FichaProximaVencer {
  id: number;
  consecutivo: string | null;
  id_empresa: number | null;
  id_sucursal: number | null;
  sucursal_legacy: string | null;
  fecha_fin: string;
  vlr_contrato: string;
  agremiacion_nombre: string;
  especialidad_descripcion: string;
  dias_restantes: number;
  color_alerta: string;
}

export interface ResumenPorSucursal {
  id_empresa: number | null;
  id_sucursal: number | null;
  sucursal_legacy: string | null;
  total: number;
  borradores: number;
  por_aprobar: number;
  en_proceso: number;
  rechazadas: number;
  finalizadas: number;
  canceladas: number;
  vigentes: number;
  vencidas: number;
  proximas_vencer: number;
  valor_contratado: string;
}

export interface AgrupacionValor {
  especialidad_descripcion?: string;
  agremiacion_nombre?: string;
  total: number;
  valor: string;
}

/** KPIs compactos para las tarjetas de la bandeja. */
export interface ResumenBandeja {
  total: number;
  en_proceso: number;
  /** Aprobadas por VP Financiera esperando la agremiación (incluidas en en_proceso). */
  pendientes_agremiacion?: number;
  aprobadas: number;
  rechazadas: number;
  proximas_vencer: number;
  valor_contratado: number;
}

export interface DashboardFichas {
  indicadores: IndicadoresFichas;
  proximas_vencer: FichaProximaVencer[];
  por_especialidad: AgrupacionValor[];
  por_agremiacion: AgrupacionValor[];
}

// ─────────────────────────────────────────────────────────────────────────
// Filtros de listado
// ─────────────────────────────────────────────────────────────────────────

export interface FiltrosFichas {
  bandeja?: BandejaFichas;
  buscar?: string;
  id_agremiacion?: number;
  id_especialidad?: number;
  id_estado?: number[];
  desde?: string;
  hasta?: string;
  id_empresa?: number;
  id_sucursal?: number;
  page?: number;
  per_page?: number;
}

// ─────────────────────────────────────────────────────────────────────────
// Validación (doble validación + agremiación)
// ─────────────────────────────────────────────────────────────────────────

export type AccionValidacion = 'enviar' | 'autorizar' | 'aprobar' | 'rechazar' | 'reenviar';

export interface VentanaEnvio {
  abierta: boolean;
  [clave: string]: unknown;
}

/** Flags de `GET /fichas/{id}/acciones` → `data.acciones` (FichValidacionService::accionesDisponibles). */
export interface AccionesFicha {
  editar: boolean;
  enviar: boolean;
  autorizar: boolean;
  aprobar: boolean;
  rechazar: boolean;
  pendiente_agremiacion: boolean;
  reenviar_agremiacion: boolean;
  solicitar_modificacion: boolean;
  cancelar: boolean;
  descargar_pdf: boolean;
  ventana_envio: VentanaEnvio;
}

export interface AccionesFichaRespuesta {
  estado: string;
  estado_label: string;
  acciones: AccionesFicha;
  workflow?: unknown;
}

export type EstadoEnlaceAgremiacion = 'sin_enviar' | 'pendiente' | 'usado' | 'expirado';

/** `GET /fichas/{id}/agremiacion` → `data` (FichAgremiacionService::estadoParaUi). */
export interface EstadoValidacionAgremiacion {
  pendiente: boolean;
  estado: EstadoEnlaceAgremiacion;
  correo_destino: string | null;
  enviado_en: string | null;
  expira_en: string | null;
  usado_en: string | null;
  decision: 'aceptada' | 'rechazada' | null;
  nombre_validador: string | null;
  documento_validador: string | null;
  observacion: string | null;
  reenvios: number;
}

export interface RespuestaReenvioAgremiacion {
  mensaje: string;
  agremiacion: EstadoValidacionAgremiacion;
}

export interface ValidacionPayload {
  observacion?: string | null;
  consecutivo?: string | null;
}

// ─────────────────────────────────────────────────────────────────────────
// Validación pública de la agremiación (enlace del correo, sin sesión)
// ─────────────────────────────────────────────────────────────────────────

export interface ResumenPublicoServicio {
  cups: string | null;
  descripcion: string | null;
  tipo_servicio: string | null;
  forma_pago: string | null;
  variacion: string | null;
  valor: number;
}

export interface ResumenPublicoFicha {
  consecutivo: string | null;
  version: number;
  es_actualizacion: boolean;
  empresa: string | null;
  agremiacion: { nombre: string | null; nit: string | null; rep_legal: string | null };
  especialidad: string | null;
  objeto_contrato: string | null;
  forma_pago: string | null;
  fecha_ini: string | null;
  fecha_fin: string | null;
  valor: number;
  alcance: { tipo: TipoAlcance | string | null; sucursales: string[]; sedes: string[] };
  profesionales: { nombre: string; identificacion: string | null }[];
  servicios: ResumenPublicoServicio[];
  observaciones: string[];
  enlace: { expira_en: string };
}

export interface DecisionAgremiacionPayload {
  decision: 'aceptar' | 'rechazar';
  nombre: string;
  documento?: string | null;
  observacion?: string | null;
}

export interface DecisionAgremiacionRespuesta {
  decision: 'aceptada' | 'rechazada';
  consecutivo: string | null;
  estado_ficha: string;
}
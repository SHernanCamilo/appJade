/** Modelos del Administrador (base de control). Ningún modelo contiene secretos. */

export interface RespuestaApi<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface Paginacion {
  pagina: number;
  ultima_pagina: number;
  por_pagina: number;
  total: number;
}

export interface RespuestaPaginada<T> extends RespuestaApi<T[]> {
  meta: Paginacion;
}

export type EstadoConexion = 'activa' | 'mantenimiento' | 'inactiva';

export type PropositoAzure = 'login' | 'tenant_sync' | 'correo' | 'almacenamiento';

export interface ResumenPlataforma {
  empresas: number;
  empresas_activas: number;
  usuarios: number;
  superadmins: number;
  usuarios_multiempresa: number;
  conexiones: Record<EstadoConexion, number>;
  empresas_sin_conexion: number;
}

export interface ConexionEmpresa {
  motor: string;
  host: string;
  puerto: number;
  base_datos: string;
  usuario: string;
  tiene_password: boolean;
  estado: EstadoConexion;
  version_esquema: string | null;
  ultima_verificacion_at: string | null;
}

export interface EmpresaControl {
  id: number;
  nombre: string;
  prefijo: string;
  nit: string | null;
  estado: boolean;
}

export interface EmpresaListado extends EmpresaControl {
  usuarios: number;
  apps_azure: number;
  conexion: ConexionEmpresa | null;
}

export interface AzureApp {
  proposito: PropositoAzure;
  tenant_id: string | null;
  client_id: string | null;
  tiene_secreto: boolean;
  redirect_uri: string | null;
  activo: boolean;
}

export interface ConfiguracionItem {
  grupo: string;
  clave: string;
  cifrado: boolean;
  valor: string | null;
  tiene_valor: boolean;
}

export interface EmpresaDetalle {
  empresa: EmpresaControl;
  conexion: ConexionEmpresa | null;
  azure_apps: AzureApp[];
  configuraciones: ConfiguracionItem[];
}

export interface NuevaEmpresa {
  nombre: string;
  prefijo: string;
  nit: string;
  rep_legal: string;
  cc_rep_legal: number;
  direccion: string;
  telefono: string;
}

export interface GuardarConexion {
  host: string;
  puerto: number;
  base_datos: string;
  usuario: string;
  password?: string;
  estado: EstadoConexion;
}

export interface GuardarAzure {
  tenant_id: string | null;
  client_id: string | null;
  client_secret?: string;
  redirect_uri: string | null;
  activo: boolean;
}

export interface GuardarConfiguracion {
  empresa_id: number | null;
  grupo: string;
  clave: string;
  valor: string | null;
  cifrado: boolean;
}

export interface ResultadoPrueba {
  ok: boolean;
  tablas?: number;
  codigo?: string;
  milisegundos: number;
}

/** Dominio de correo de una empresa (base de control). */
export interface DominioEmpresa {
  id: number;
  dominio: string;
  empresa_id: number | null;
  tenant_id: string | null;
  tenant_nombre: string | null;
  activo: boolean;
  permite_login: boolean;
  permite_odata: boolean;
  descripcion: string | null;
  actualizado?: string | null;
}

export interface GuardarDominio {
  dominio: string;
  tenant_id: string | null;
  tenant_nombre: string | null;
  descripcion: string | null;
  activo: boolean;
  permite_login: boolean;
  permite_odata: boolean;
}

export type EstadoTrabajoEstructura = 'en_cola' | 'ejecutando' | 'ok' | 'error';

export interface TrabajoEstructura {
  estado: EstadoTrabajoEstructura;
  solicitado_por?: number;
  solicitado_at?: string;
  inicio_at?: string;
  fin_at?: string;
  salida?: string;
}

/** Estado de la base propia de una empresa (tablas, vistas centrales y migraciones). */
export interface EstructuraBase {
  empresa_id: number;
  base_datos: string;
  estado_conexion: EstadoConexion;
  es_principal: boolean;
  mismo_servidor: boolean;
  conecta: boolean;
  lista: boolean;
  error?: string;
  superadmins?: number;
  superadmins_con_rol?: number;
  tablas?: number;
  vistas?: number;
  tablas_principal?: number;
  faltan_tablas?: number;
  faltan_vistas?: string[];
  migraciones_registradas?: number;
  migraciones_pendientes?: number;
  trabajo: TrabajoEstructura | null;
}

export interface AccesoEmpresa {
  empresa_id: number;
  nombre: string | null;
  prefijo: string | null;
  activo: boolean;
  predeterminada: boolean;
}

export interface EstadoMfaAcceso {
  requerido: boolean;
  configurado: boolean;
  verificado: boolean;
}

export interface AccesoAdmin {
  es_superadmin: boolean;
  permisos: string[];
  /** null si el usuario no tiene acceso al panel */
  mfa: EstadoMfaAcceso | null;
}

export interface EstadoMfa {
  requerido: boolean;
  configurado: boolean;
  verificado: boolean;
  bloqueado_hasta: string | null;
  codigos_respaldo: number;
}

export interface InicioMfa {
  secreto: string;
  uri: string;
  cuenta: string;
  emisor: string;
}

export interface PruebaMfa {
  prueba: string;
  vence: string;
}

export interface ConfirmacionMfa extends PruebaMfa {
  codigos_respaldo: string[];
}

export interface VerificacionMfa extends PruebaMfa {
  respaldo_usado: boolean;
  codigos_restantes: number;
}

export interface PermisoCatalogo {
  codigo: string;
  nombre: string;
  grupo: string;
  descripcion: string | null;
}

export interface RolAdmin {
  id: number;
  nombre: string;
  descripcion: string | null;
  sistema: boolean;
  activo: boolean;
  usuarios: number;
  permisos: string[];
}

export interface GuardarRol {
  nombre: string;
  descripcion: string | null;
  activo?: boolean;
  permisos: string[];
}

export interface RolResumen {
  id: number;
  nombre: string;
}

export interface UsuarioAcceso {
  id: number;
  nombre: string;
  email: string;
  cargo: string | null;
  estado: boolean;
  es_superadmin: boolean;
  mfa_configurado: boolean;
  roles: RolResumen[];
  empresas: AccesoEmpresa[];
}

export interface FiltroUsuarios {
  q?: string;
  empresa_id?: number | null;
  solo_multiempresa?: boolean;
  solo_superadmin?: boolean;
  page?: number;
}

export interface RegistroAuditoria {
  id: number;
  fecha: string | null;
  usuario: string;
  accion: string;
  entidad: string;
  empresa_id: number | null;
  detalle: Record<string, string | number | boolean | null> | null;
  ip: string | null;
}

export interface FiltroAuditoria {
  accion?: string;
  empresa_id?: number | null;
  desde?: string;
  hasta?: string;
  page?: number;
}
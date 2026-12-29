import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
import {
  AccesoAdmin, ConfirmacionMfa, EstadoMfa, InicioMfa, VerificacionMfa, ConfiguracionItem, GuardarRol, PermisoCatalogo, RolAdmin, EmpresaDetalle, EmpresaListado, FiltroAuditoria, FiltroUsuarios,
  GuardarAzure, GuardarConexion, GuardarConfiguracion, NuevaEmpresa, PropositoAzure, RegistroAuditoria,
  RespuestaApi, RespuestaPaginada, ResultadoPrueba, ResumenPlataforma, UsuarioAcceso, EstructuraBase, TrabajoEstructura, DominioEmpresa, GuardarDominio,
} from './administrador.models';

@Injectable({ providedIn: 'root' })
export class AdministradorService {
  private readonly http = inject(HttpClient);
  private readonly base = '/control';

  private readonly _acceso = signal<AccesoAdmin | null>(null);
  private consultaAcceso$: Observable<AccesoAdmin> | null = null;

  /** Permisos del usuario en el Administrador (vacío mientras no se haya consultado). */
  readonly acceso = this._acceso.asReadonly();
  readonly esSuperadmin = computed(() => this._acceso()?.es_superadmin === true);

  /**
   * Vista previa para super administradores: muestra la interfaz tal como la vería quien tenga ese rol.
   * Solo cambia lo que se ve; la API sigue aplicando los permisos reales de la sesión.
   */
  private readonly _vistaComo = signal<RolAdmin | null>(null);
  readonly vistaComo = this._vistaComo.asReadonly();

  /** Permisos con los que se dibuja la interfaz (los reales, o los del rol en vista previa). */
  readonly permisos = computed(() => {
    const rol = this._vistaComo();
    return new Set(rol !== null && this.esSuperadmin() ? rol.permisos : (this._acceso()?.permisos ?? []));
  });

  /** ¿Se actúa como super administrador? Falso mientras se previsualiza otro rol. */
  readonly actuaComoSuper = computed(() => this.esSuperadmin() && this._vistaComo() === null);

  establecerVistaComo(rol: RolAdmin | null): void {
    if (this.esSuperadmin()) {
      this._vistaComo.set(rol);
    }
  }

  puede(codigo: string): boolean {
    return this.permisos().has(codigo);
  }

  /** Consulta una vez qué puede hacer el usuario. Si el servidor falla, se asume que no puede nada. */
  cargarAcceso(forzar = false): Observable<AccesoAdmin> {
    if (forzar || this.consultaAcceso$ === null) {
      this.consultaAcceso$ = this.http.get<RespuestaApi<AccesoAdmin>>(`${this.base}/yo`).pipe(
        map(r => ({ es_superadmin: r.data.es_superadmin === true, permisos: r.data.permisos ?? [], mfa: r.data.mfa ?? null })),
        catchError(() => of<AccesoAdmin>({ es_superadmin: false, permisos: [], mfa: null })),
        tap(a => this._acceso.set(a)),
        shareReplay(1),
      );
    }
    return this.consultaAcceso$;
  }

  // Verificación en dos pasos
  estadoMfa(): Observable<EstadoMfa> {
    return this.http.get<RespuestaApi<EstadoMfa>>(`${this.base}/mfa/estado`).pipe(map(r => r.data));
  }

  iniciarMfa(): Observable<InicioMfa> {
    return this.http.post<RespuestaApi<InicioMfa>>(`${this.base}/mfa/iniciar`, {}).pipe(map(r => r.data));
  }

  /** `secreto` solo al cambiar un secreto ya configurado. */
  confirmarMfa(codigo: string, secreto?: string): Observable<ConfirmacionMfa> {
    return this.http.post<RespuestaApi<ConfirmacionMfa>>(`${this.base}/mfa/confirmar`, secreto ? { codigo, secreto } : { codigo }).pipe(map(r => r.data));
  }

  verificarMfa(codigo: string): Observable<VerificacionMfa> {
    return this.http.post<RespuestaApi<VerificacionMfa>>(`${this.base}/mfa/verificar`, { codigo }).pipe(map(r => r.data));
  }

  restablecerMfa(usuarioId: number): Observable<void> {
    return this.http.delete<RespuestaApi<{ restablecido: boolean }>>(`${this.base}/accesos/usuarios/${usuarioId}/mfa`).pipe(map(() => undefined));
  }

  permisosCatalogo(): Observable<PermisoCatalogo[]> {
    return this.http.get<RespuestaApi<PermisoCatalogo[]>>(`${this.base}/permisos`).pipe(map(r => r.data));
  }

  roles(): Observable<RolAdmin[]> {
    return this.http.get<RespuestaApi<RolAdmin[]>>(`${this.base}/roles`).pipe(map(r => r.data));
  }

  crearRol(datos: GuardarRol): Observable<RolAdmin> {
    return this.http.post<RespuestaApi<RolAdmin>>(`${this.base}/roles`, datos).pipe(map(r => r.data));
  }

  actualizarRol(id: number, datos: GuardarRol): Observable<RolAdmin> {
    return this.http.put<RespuestaApi<RolAdmin>>(`${this.base}/roles/${id}`, datos).pipe(map(r => r.data));
  }

  eliminarRol(id: number): Observable<void> {
    return this.http.delete<RespuestaApi<null>>(`${this.base}/roles/${id}`).pipe(map(() => undefined));
  }

  asignarRoles(usuarioId: number, roles: number[]): Observable<UsuarioAcceso> {
    return this.http.put<RespuestaApi<UsuarioAcceso>>(`${this.base}/accesos/usuarios/${usuarioId}/roles`, { roles }).pipe(map(r => r.data));
  }
  resumen(): Observable<ResumenPlataforma> {
    return this.http.get<RespuestaApi<ResumenPlataforma>>(`${this.base}/resumen`).pipe(map(r => r.data));
  }

  empresas(): Observable<EmpresaListado[]> {
    return this.http.get<RespuestaApi<EmpresaListado[]>>(`${this.base}/empresas`).pipe(map(r => r.data));
  }

  empresa(id: number): Observable<EmpresaDetalle> {
    return this.http.get<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas/${id}`).pipe(map(r => r.data));
  }

  crearEmpresa(datos: NuevaEmpresa): Observable<EmpresaDetalle> {
    return this.http.post<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas`, datos).pipe(map(r => r.data));
  }

  actualizarEmpresa(id: number, datos: Partial<{ nombre: string; prefijo: string; nit: string; estado: boolean }>): Observable<EmpresaDetalle> {
    return this.http.put<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas/${id}`, datos).pipe(map(r => r.data));
  }

  guardarConexion(id: number, datos: GuardarConexion): Observable<EmpresaDetalle> {
    return this.http.put<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas/${id}/conexion`, datos).pipe(map(r => r.data));
  }

  probarConexion(id: number): Observable<ResultadoPrueba> {
    return this.http.post<RespuestaApi<ResultadoPrueba>>(`${this.base}/empresas/${id}/conexion/probar`, {}).pipe(map(r => r.data));
  }

  // Dominios de correo de la empresa
  dominiosEmpresa(id: number): Observable<DominioEmpresa[]> {
    return this.http.get<RespuestaApi<DominioEmpresa[]>>(`${this.base}/empresas/${id}/dominios`).pipe(map(r => r.data));
  }

  guardarDominio(empresaId: number, id: number | null, d: GuardarDominio): Observable<DominioEmpresa> {
    const url = `${this.base}/empresas/${empresaId}/dominios${id === null ? '' : '/' + id}`;
    const pick: GuardarDominio = {
      dominio: d.dominio, tenant_id: d.tenant_id, tenant_nombre: d.tenant_nombre, descripcion: d.descripcion,
      activo: d.activo, permite_login: d.permite_login, permite_odata: d.permite_odata,
    };
    const req = id === null ? this.http.post<RespuestaApi<DominioEmpresa>>(url, pick) : this.http.put<RespuestaApi<DominioEmpresa>>(url, pick);
    return req.pipe(map(r => r.data));
  }

  eliminarDominio(empresaId: number, id: number): Observable<void> {
    return this.http.delete<RespuestaApi<null>>(`${this.base}/empresas/${empresaId}/dominios/${id}`).pipe(map(() => undefined));
  }

  // Copiar la aplicación de Azure de otra empresa
  origenesAzure(id: number, proposito: PropositoAzure): Observable<{ id: number; nombre: string }[]> {
    return this.http.get<RespuestaApi<{ id: number; nombre: string }[]>>(`${this.base}/empresas/${id}/azure/${proposito}/origenes`).pipe(map(r => r.data));
  }

  copiarAzure(id: number, proposito: PropositoAzure, desde: number): Observable<EmpresaDetalle> {
    return this.http.post<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas/${id}/azure/${proposito}/copiar`, { desde }).pipe(map(r => r.data));
  }

  // Estructura de la base propia de la empresa (solo super administradores)
  estructura(id: number): Observable<EstructuraBase> {
    return this.http.get<RespuestaApi<EstructuraBase>>(`${this.base}/empresas/${id}/estructura`).pipe(map(r => r.data));
  }

  prepararEstructura(id: number): Observable<TrabajoEstructura> {
    return this.http.post<RespuestaApi<TrabajoEstructura>>(`${this.base}/empresas/${id}/estructura/preparar`, {}).pipe(map(r => r.data));
  }

  guardarAzure(id: number, proposito: PropositoAzure, datos: GuardarAzure): Observable<EmpresaDetalle> {
    return this.http.put<RespuestaApi<EmpresaDetalle>>(`${this.base}/empresas/${id}/azure/${proposito}`, datos).pipe(map(r => r.data));
  }

  configuracionGlobal(): Observable<ConfiguracionItem[]> {
    return this.http.get<RespuestaApi<ConfiguracionItem[]>>(`${this.base}/configuraciones`).pipe(map(r => r.data));
  }

  guardarConfiguracion(datos: GuardarConfiguracion): Observable<ConfiguracionItem[]> {
    return this.http.put<RespuestaApi<ConfiguracionItem[]>>(`${this.base}/configuraciones`, datos).pipe(map(r => r.data));
  }

  usuarios(filtro: FiltroUsuarios): Observable<RespuestaPaginada<UsuarioAcceso>> {
    return this.http.get<RespuestaPaginada<UsuarioAcceso>>(`${this.base}/accesos/usuarios`, { params: this.params(filtro) });
  }

  usuario(id: number): Observable<UsuarioAcceso> {
    return this.http.get<RespuestaApi<UsuarioAcceso>>(`${this.base}/accesos/usuarios/${id}`).pipe(map(r => r.data));
  }

  otorgarAcceso(usuarioId: number, empresaId: number, activo: boolean, predeterminada: boolean): Observable<UsuarioAcceso> {
    return this.http.put<RespuestaApi<UsuarioAcceso>>(
      `${this.base}/accesos/usuarios/${usuarioId}/empresas/${empresaId}`, { activo, predeterminada },
    ).pipe(map(r => r.data));
  }

  revocarAcceso(usuarioId: number, empresaId: number): Observable<UsuarioAcceso> {
    return this.http.delete<RespuestaApi<UsuarioAcceso>>(
      `${this.base}/accesos/usuarios/${usuarioId}/empresas/${empresaId}`,
    ).pipe(map(r => r.data));
  }

  definirSuperadmin(usuarioId: number, valor: boolean): Observable<UsuarioAcceso> {
    return this.http.put<RespuestaApi<UsuarioAcceso>>(`${this.base}/accesos/usuarios/${usuarioId}/superadmin`, { valor }).pipe(map(r => r.data));
  }

  auditoria(filtro: FiltroAuditoria): Observable<RespuestaPaginada<RegistroAuditoria>> {
    return this.http.get<RespuestaPaginada<RegistroAuditoria>>(`${this.base}/auditoria`, { params: this.params(filtro) });
  }

  private params(filtro: object): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(filtro)) {
      if (v !== undefined && v !== null && v !== '' && v !== false) {
        p = p.set(k, String(v === true ? 1 : v));
      }
    }
    return p;
  }
}

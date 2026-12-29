import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { esRutaInterna, urlApp } from '../utils/url-app';

/** Empresa a la que el usuario puede entrar (base de control). */
export interface EmpresaSesion {
  id: number;
  nombre: string;
  prefijo: string;
  predeterminada: boolean;
  /** Falso si la base de datos de la empresa está en mantenimiento o inactiva. */
  disponible: boolean;
}

/** Campos de empresa que el backend agrega al login, a /auth/me y al cambio de empresa. */
export interface DatosEmpresaSesion {
  empresa_actual: EmpresaSesion | null;
  empresas_disponibles: EmpresaSesion[];
  requiere_seleccion?: boolean;
}

/** Respuesta del cambio de empresa: una sesión nueva completa. */
interface RespuestaCambio extends DatosEmpresaSesion {
  access_token: string;
  user?: object;
  sidebar?: object[];
}

const CLAVE_SESION = 'empresa_sesion';
const CLAVE_PENDIENTE = 'empresa_pendiente';
const RUTA_SELECCION = '/seleccionar-empresa';

/**
 * Empresa activa de la sesión. El backend decide la base de datos con el claim `emp` del token;
 * aquí solo se guarda qué empresa es y se pide el cambio.
 *
 * Al cambiar de empresa se recarga la aplicación: así ninguna pantalla, caché o permiso
 * de la empresa anterior queda en memoria.
 */
@Injectable({ providedIn: 'root' })
export class EmpresaSesionService {
  private readonly http = inject(HttpClient);

  private readonly _datos = signal<DatosEmpresaSesion>(this.leer());
  readonly actual = computed(() => this._datos().empresa_actual);
  readonly empresas = computed(() => this._datos().empresas_disponibles);
  /** Solo se ofrece el cambio si hay más de una empresa con la base disponible. */
  readonly puedeCambiar = computed(() => this.empresas().filter(e => e.disponible).length > 1);

  /** Guarda los datos de empresa que vienen en una respuesta de login o de /auth/me. */
  guardarDesdeRespuesta(r: Partial<DatosEmpresaSesion> | null | undefined, desdeLogin = false): void {
    if (!r || r.empresas_disponibles === undefined) {
      return;
    }
    const datos: DatosEmpresaSesion = {
      empresa_actual: r.empresa_actual ?? null,
      empresas_disponibles: r.empresas_disponibles ?? [],
    };
    localStorage.setItem(CLAVE_SESION, JSON.stringify(datos));
    this._datos.set(datos);
    if (desdeLogin) {
      r.requiere_seleccion ? localStorage.setItem(CLAVE_PENDIENTE, '1') : localStorage.removeItem(CLAVE_PENDIENTE);
    }
  }

  /** Ruta a la que ir después de iniciar sesión: el selector si el usuario tiene varias empresas. */
  destinoTrasLogin(returnUrl: string): string {
    if (localStorage.getItem(CLAVE_PENDIENTE) !== '1') {
      return returnUrl;
    }
    const seguro = returnUrl.startsWith('/') && !returnUrl.startsWith(RUTA_SELECCION) ? returnUrl : '/dashboard';
    return `${RUTA_SELECCION}?returnUrl=${encodeURIComponent(seguro)}`;
  }

  /** Vuelve a consultar al servidor qué empresas tiene el usuario. */
  refrescar(): Observable<DatosEmpresaSesion> {
    return this.http.get<{ success: boolean; data: DatosEmpresaSesion }>('/auth/empresas').pipe(
      map(r => r.data),
      tap(d => this.guardarDesdeRespuesta(d)),
    );
  }

  /**
   * Cambia de empresa. El servidor valida el acceso, emite un token nuevo y devuelve roles,
   * permisos y menú de esa empresa. Luego se recarga la aplicación en `destino`.
   */
  cambiar(empresaId: number, destino = '/dashboard'): Observable<void> {
    return this.http.post<RespuestaCambio>('/auth/empresa/cambiar', { empresa_id: empresaId }).pipe(
      tap(r => {
        localStorage.setItem('token', r.access_token);
        localStorage.setItem('session_start', Date.now().toString());
        if (r.user) {
          localStorage.setItem('user', JSON.stringify(r.user));
        }
        // El menú se vuelve a pedir con el token nuevo
        localStorage.removeItem('sidebar_modules');
        localStorage.removeItem(CLAVE_PENDIENTE);
        this.guardarDesdeRespuesta(r);
        // Recarga completa respetando /plataform (la raíz del dominio es otra aplicación)
        window.location.assign(urlApp(esRutaInterna(destino) ? destino : '/dashboard'));
      }),
      map(() => undefined),
    );
  }

  /** Se llama al cerrar sesión. */
  limpiar(): void {
    localStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_PENDIENTE);
    this._datos.set({ empresa_actual: null, empresas_disponibles: [] });
  }

  private leer(): DatosEmpresaSesion {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null') as DatosEmpresaSesion | null;
      if (v && Array.isArray(v.empresas_disponibles)) {
        return v;
      }
    } catch {
      // dato dañado: se ignora
    }
    return { empresa_actual: null, empresas_disponibles: [] };
  }
}

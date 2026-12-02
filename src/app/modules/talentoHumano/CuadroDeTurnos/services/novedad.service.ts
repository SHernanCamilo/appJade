import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TipoNovedad {
  id: number;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  afecta_turno: boolean;
  requiere_reemplazo: boolean;
  requiere_aprobacion: boolean;
  color_hex: string;
  estado: boolean;
}

export interface Novedad {
  id?: number;
  id_cuadro: number;
  id_asignacion?: number | null;
  id_empleado: number;
  id_novedad_tipo: number;
  id_empleado_reemplaza?: number | null;
  fecha_inicio: string;
  fecha_fin: string;
  estado?: 'pendiente' | 'aprobado' | 'rechazado';
  motivo?: string | null;
  observacion?: string | null;
  solicitado_por?: number;
  aprobado_por?: number | null;
  fecha_aprobacion?: string | null;
  comentario_aprobacion?: string | null;
  novedad_tipo?: TipoNovedad;
  empleado?: { id: number; nombre: string };
}

export interface NovEdadPayload {
  id_cuadro: number;
  id_asignacion?: number | null;
  id_empleado: number;
  id_novedad_tipo: number;
  id_empleado_reemplaza?: number | null;
  fecha_inicio: string;
  fecha_fin: string;
  motivo?: string | null;
  observacion?: string | null;
}

@Injectable({ providedIn: 'root' })
export class NovedadService {
  private readonly api = `${environment.URL_SERVICIOS}/turnos`;

  constructor(private http: HttpClient) {}

  getTipos(): Observable<TipoNovedad[]> {
    return this.http.get<any>(`${this.api}/novedad-tipos`).pipe(
      map(r => (Array.isArray(r?.data) ? r.data : r) as TipoNovedad[])
    );
  }

  crearTipo(payload: Partial<TipoNovedad>): Observable<TipoNovedad> {
    return this.http.post<any>(`${this.api}/novedad-tipos`, payload).pipe(
      map(r => (r?.data ?? r) as TipoNovedad)
    );
  }

  actualizarTipo(id: number, payload: Partial<TipoNovedad>): Observable<TipoNovedad> {
    return this.http.put<any>(`${this.api}/novedad-tipos/${id}`, payload).pipe(
      map(r => (r?.data ?? r) as TipoNovedad)
    );
  }

  listar(params: { id_cuadro?: number; id_empleado?: number }): Observable<Novedad[]> {
    let p = new HttpParams();
    if (params.id_cuadro)   p = p.set('id_cuadro',   String(params.id_cuadro));
    if (params.id_empleado) p = p.set('id_empleado', String(params.id_empleado));
    return this.http.get<any>(`${this.api}/novedades`, { params: p }).pipe(
      map(r => (Array.isArray(r?.data) ? r.data : []) as Novedad[])
    );
  }

  crear(payload: NovEdadPayload): Observable<Novedad> {
    return this.http.post<any>(`${this.api}/novedades`, payload).pipe(
      map(r => (r?.data ?? r) as Novedad)
    );
  }

  actualizar(id: number, payload: Partial<NovEdadPayload>): Observable<Novedad> {
    return this.http.put<any>(`${this.api}/novedades/${id}`, payload).pipe(
      map(r => (r?.data ?? r) as Novedad)
    );
  }

  aprobar(id: number, comentario?: string): Observable<Novedad> {
    return this.http.post<any>(`${this.api}/novedades/${id}/aprobar`, { comentario }).pipe(
      map(r => (r?.data ?? r) as Novedad)
    );
  }

  rechazar(id: number, comentario?: string): Observable<Novedad> {
    return this.http.post<any>(`${this.api}/novedades/${id}/rechazar`, { comentario }).pipe(
      map(r => (r?.data ?? r) as Novedad)
    );
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/novedades/${id}`);
  }
}

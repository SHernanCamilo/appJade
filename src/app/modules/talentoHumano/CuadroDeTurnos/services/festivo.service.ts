import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface FestivoItem {
  id: number;
  fecha: string;
  nombre: string;
  descripcion?: string | null;
  tipo?: string | null;
  origen?: 'regla' | 'manual' | string | null;
  estado: boolean;
}

export type BaseRegla = 'fecha' | 'pascua';

export interface FestivoRegla {
  id?: number;
  pais?: string;
  nombre: string;
  base: BaseRegla;
  mes: number | null;
  dia: number | null;
  dias_desde_pascua: number | null;
  traslada_lunes: boolean;
  vigente_desde_anio: number;
  vigente_hasta_anio: number | null;
  activo: boolean;
}

export interface ResultadoGeneracion {
  anio: number;
  creados: number;
  actualizados: number;
  omitidos: number;
}

@Injectable({ providedIn: 'root' })
export class FestivoService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.URL_SERVICIOS}/turnos/festivos`;

  listar(anio: number, incluirInactivos = true): Observable<FestivoItem[]> {
    let params = new HttpParams().set('anio', anio);
    if (incluirInactivos) params = params.set('incluir_inactivos', 1);
    return this.http.get<{ data: FestivoItem[] }>(this.base, { params }).pipe(map(r => r.data ?? []));
  }

  crear(f: Pick<FestivoItem, 'fecha' | 'nombre'> & { descripcion?: string | null }): Observable<FestivoItem> {
    return this.http.post<{ data: FestivoItem }>(this.base, { ...f, estado: true }).pipe(map(r => r.data));
  }

  actualizar(id: number, cambios: Partial<Pick<FestivoItem, 'fecha' | 'nombre' | 'descripcion' | 'estado'>>): Observable<FestivoItem> {
    return this.http.put<{ data: FestivoItem }>(`${this.base}/${id}`, cambios).pipe(map(r => r.data));
  }

  generar(anio: number): Observable<{ message: string; data: ResultadoGeneracion }> {
    return this.http.post<{ message: string; data: ResultadoGeneracion }>(`${this.base}/generar`, { anio });
  }

  listarReglas(): Observable<FestivoRegla[]> {
    return this.http.get<{ data: FestivoRegla[] }>(`${this.base}/reglas`).pipe(map(r => r.data ?? []));
  }

  guardarRegla(regla: FestivoRegla): Observable<FestivoRegla> {
    const req = regla.id
      ? this.http.put<{ data: FestivoRegla }>(`${this.base}/reglas/${regla.id}`, regla)
      : this.http.post<{ data: FestivoRegla }>(`${this.base}/reglas`, regla);
    return req.pipe(map(r => r.data));
  }

  desactivarRegla(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/reglas/${id}`);
  }
}
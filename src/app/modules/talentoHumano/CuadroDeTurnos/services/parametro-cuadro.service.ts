import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

export interface ParametroCuadro {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string | null;
  grupo: string;
  activo: boolean;
  valor: string | null;
  norma_referencia: string | null;
  norma_url: string | null;
  aprobado_por_normativa: boolean;
  modificado_por: number | null;
}

@Injectable({ providedIn: 'root' })
export class ParametroCuadroService {
  private readonly http = inject(HttpClient);
  private readonly api  = `${environment.URL_SERVICIOS}/turnos/parametros-cuadro`;

  getAll(grupo?: string): Observable<ParametroCuadro[]> {
    const params = grupo ? { grupo } : undefined;
    return this.http.get<{ data: ParametroCuadro[] }>(this.api, { params }).pipe(
      map(r => r.data ?? r as unknown as ParametroCuadro[])
    );
  }

  update(clave: string, activo: boolean, valor?: string | null): Observable<ParametroCuadro> {
    return this.http.put<{ data: ParametroCuadro }>(`${this.api}/${clave}`, { activo, valor }).pipe(
      map(r => r.data ?? r as unknown as ParametroCuadro)
    );
  }
}

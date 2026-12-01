import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type TipoCambioTurno = 'intercambio' | 'cobertura';

export interface CambioTurnoPayload {
  tipo: TipoCambioTurno;
  id_cuadro: number;
  fecha: string;
  id_person_origen: number;
  id_person_destino: number;
  motivo: string;
}

export interface CambioTurnoRegistro {
  id: number;
  tipo: TipoCambioTurno;
  fecha: string;
  persona_origen: string;
  persona_destino: string;
  motivo: string;
  registrado_por: string | null;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class CambioTurnoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.URL_SERVICIOS}/turnos/cambios-turno`;

  registrar(payload: CambioTurnoPayload): Observable<{ success: boolean; message: string; advertencias: string[] }> {
    return this.http.post<{ success: boolean; message: string; advertencias: string[] }>(this.url, payload);
  }

  historial(filtros: { id_cuadro?: number; id_person?: number }): Observable<{ data: CambioTurnoRegistro[] }> {
    let params = new HttpParams();
    if (filtros.id_cuadro) params = params.set('id_cuadro', filtros.id_cuadro);
    if (filtros.id_person) params = params.set('id_person', filtros.id_person);
    return this.http.get<{ data: CambioTurnoRegistro[] }>(this.url, { params });
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { RosterData, RosterPersona } from '../models/cuadro-turnos.models';

/** Vista de equipo: toda la unidad funcional en un mes (personas x dias). */
@Injectable({ providedIn: 'root' })
export class RosterService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.URL_SERVICIOS}/turnos/cuadros`;

  obtener(idCuadro: number): Observable<RosterData> {
    return this.http
      .get<{ data: RosterData }>(`${this.base}/${idCuadro}/roster`)
      .pipe(map(r => this.normalizar(r.data)));
  }

  /** PHP serializa un arreglo vacio como [] en lugar de {}: se normaliza para indexar por fecha. */
  private normalizar(data: RosterData): RosterData {
    return {
      ...data,
      personas: (data.personas ?? []).map((p: RosterPersona) => ({
        ...p,
        turnos: Array.isArray(p.turnos) ? {} : (p.turnos ?? {})
      })),
      cobertura: Array.isArray(data.cobertura) ? {} : (data.cobertura ?? {})
    };
  }
}

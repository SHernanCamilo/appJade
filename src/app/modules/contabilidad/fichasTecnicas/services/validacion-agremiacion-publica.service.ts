import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  ApiResponse,
  DecisionAgremiacionPayload,
  DecisionAgremiacionRespuesta,
  ResumenPublicoFicha,
} from '../models/ficha.model';

/**
 * Llamadas PÚBLICAS (sin sesión) de la validación de la ficha por la agremiación.
 *
 * Mismo enfoque que el consentimiento de cambio de turno: URL absoluta con
 * `environment.URL_SERVICIOS` y la empresa del enlace (`?e=`) reenviada como
 * parámetro de consulta. El acceso lo da el token del enlace.
 */
@Injectable({ providedIn: 'root' })
export class ValidacionAgremiacionPublicaService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.URL_SERVICIOS}/fichas-tecnicas/publico/validacion-agremiacion`;

  resumen(token: string, empresa: string | null = null): Observable<ResumenPublicoFicha> {
    return this.http
      .get<ApiResponse<ResumenPublicoFicha>>(`${this.base}/${encodeURIComponent(token)}`, {
        params: this.params(empresa),
      })
      .pipe(map((r) => r.data));
  }

  decidir(
    token: string,
    payload: DecisionAgremiacionPayload,
    empresa: string | null = null,
  ): Observable<{ mensaje: string; datos: DecisionAgremiacionRespuesta }> {
    return this.http
      .post<ApiResponse<DecisionAgremiacionRespuesta>>(`${this.base}/${encodeURIComponent(token)}`, payload, {
        params: this.params(empresa),
      })
      .pipe(map((r) => ({ mensaje: r.message ?? '', datos: r.data })));
  }

  /** URL del PDF en línea (se abre en otra pestaña con un enlace normal). */
  urlPdf(token: string, empresa: string | null = null): string {
    const url = `${this.base}/${encodeURIComponent(token)}/pdf`;
    return empresa && /^\d+$/.test(empresa) ? `${url}?e=${empresa}` : url;
  }

  private params(empresa: string | null): HttpParams {
    return empresa && /^\d+$/.test(empresa) ? new HttpParams().set('e', empresa) : new HttpParams();
  }
}

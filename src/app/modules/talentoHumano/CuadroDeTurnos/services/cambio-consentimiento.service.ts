import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface SolicitudConsentimiento {
  id: number;
  tipo: 'intercambio' | 'cobertura';
  fecha: string;
  motivo: string | null;
  estado: string;
  expira_at: string | null;
  persona_origen: string;
  persona_destino: string;
}

export interface VerRespuestaResponse {
  success: boolean;
  ya_respondio: boolean;
  parte?: 'origen' | 'destino';
  respuesta?: string;
  solicitud?: SolicitudConsentimiento;
  message?: string;
}

export interface ResponderPayload {
  respuesta: 'aceptado' | 'rechazado';
  motivo_rechazo?: string;
}

@Injectable({ providedIn: 'root' })
export class CambioConsentimientoService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.URL_SERVICIOS}/turnos/cambios-solicitudes/responder`;

  ver(token: string): Observable<VerRespuestaResponse> {
    return this.http.get<VerRespuestaResponse>(`${this.base}/${token}`);
  }

  responder(
    token: string,
    payload: ResponderPayload
  ): Observable<{ success: boolean; message: string; respuesta: string; estado: string }> {
    return this.http.post<{ success: boolean; message: string; respuesta: string; estado: string }>(
      `${this.base}/${token}`,
      payload
    );
  }
}

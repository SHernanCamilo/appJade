import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type RespuestaParte = 'pendiente' | 'aceptado' | 'rechazado';
export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada' | 'expirada';

export interface SolicitudConsentimiento {
  id: number;
  tipo: 'intercambio' | 'cobertura';
  /** Siempre YYYY-MM-DD. */
  fecha: string;
  motivo: string | null;
  estado: EstadoSolicitud;
  expira_at: string | null;
  persona_origen: string;
  persona_destino: string;
  respuesta_contraparte: RespuestaParte;
}

export interface VerRespuestaResponse {
  success: boolean;
  ya_respondio?: boolean;
  /** La solicitud ya no admite respuestas (rechazada, aprobada o cancelada). */
  cerrada?: boolean;
  estado?: EstadoSolicitud;
  parte?: 'origen' | 'destino';
  respuesta?: RespuestaParte;
  solicitud?: SolicitudConsentimiento;
  message?: string;
}

export interface ResponderPayload {
  respuesta: 'aceptado' | 'rechazado';
  motivo_rechazo?: string;
}

export interface ResponderResponse {
  success: boolean;
  message: string;
  respuesta: 'aceptado' | 'rechazado';
  estado: EstadoSolicitud;
  /** true cuando ambas partes aceptaron y el cambio ya quedó en el cuadro. */
  aplicado: boolean;
}

@Injectable({ providedIn: 'root' })
export class CambioConsentimientoService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.URL_SERVICIOS}/turnos/cambios-solicitudes/responder`;

  ver(token: string): Observable<VerRespuestaResponse> {
    return this.http.get<VerRespuestaResponse>(`${this.base}/${token}`);
  }

  responder(token: string, payload: ResponderPayload): Observable<ResponderResponse> {
    return this.http.post<ResponderResponse>(`${this.base}/${token}`, payload);
  }
}

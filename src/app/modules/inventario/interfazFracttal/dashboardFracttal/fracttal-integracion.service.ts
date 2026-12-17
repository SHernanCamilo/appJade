import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface SolicitudFracttal {
  id: number;
  ticket_id: number | null;
  titulo: string | null;
  placa: string | null;
  tecnico: string | null;
  solicitante: string | null;
  observacion: string | null;
  estado: number | null;
  estado_label: string;
  solicitud_f_id: string | null;
  id_status: number | null;
  status_label: string;
  fecha: string | null;
  enviado_fracttal: boolean;
}

export interface EstadoFracttal {
  estado: number;
  label: string;
  total: number;
}

export interface DashboardFracttal {
  success: boolean;
  data: {
    resumen: {
      total: number;
      por_enviar: number;
      creadas: number;
      cerradas: number;
      rechazadas: number;
    };
    estados: EstadoFracttal[];
    solicitudes: SolicitudFracttal[];
  };
}

@Injectable({ providedIn: 'root' })
export class FracttalIntegracionService {
  constructor(private http: HttpClient) {}

  dashboard(filtros: { estado?: number | null; fecha?: string | null; q?: string; integracion?: string }): Observable<DashboardFracttal> {
    let params = new HttpParams();
    if (filtros.integracion) {
      params = params.set('integracion', filtros.integracion);
    }
    if (filtros.estado !== null && filtros.estado !== undefined) {
      params = params.set('estado', String(filtros.estado));
    }
    if (filtros.fecha) {
      params = params.set('fecha', filtros.fecha);
    }
    if (filtros.q) {
      params = params.set('q', filtros.q);
    }

    return this.http.get<DashboardFracttal>('/inventario/fracttal/dashboard', { params });
  }

  ejecutar(): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>('/inventario/fracttal/ejecutar', {});
  }

  ejecutarPlugin(integracion: 'fracttal' | 'qsystem'): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>('/inventario/fracttal/middleware', { integracion });
  }
}

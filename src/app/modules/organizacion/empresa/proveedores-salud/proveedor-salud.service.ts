import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ProveedorSalud {
  id: number;
  codigo_reps: string;
  nombre: string;
  departamento: string;
  municipio: string;
  created_at?: string;
  updated_at?: string;
}

export interface ProveedorSaludRequest {
  codigo_reps: string;
  nombre: string;
  departamento: string;
  municipio: string;
}

@Injectable({ providedIn: 'root' })
export class ProveedorSaludService {
  private apiUrl = '/proveedores-salud';

  constructor(private http: HttpClient) {}

  listar(filtros?: { q?: string; departamento?: string; municipio?: string }): Observable<ProveedorSalud[]> {
    let params = new HttpParams();
    if (filtros?.q) params = params.set('q', filtros.q);
    if (filtros?.departamento) params = params.set('departamento', filtros.departamento);
    if (filtros?.municipio) params = params.set('municipio', filtros.municipio);
    return this.http.get<ProveedorSalud[]>(this.apiUrl, { params });
  }

  crear(datos: ProveedorSaludRequest): Observable<ProveedorSalud> {
    return this.http.post<ProveedorSalud>(this.apiUrl, datos);
  }

  actualizar(id: number, datos: ProveedorSaludRequest): Observable<ProveedorSalud> {
    return this.http.put<ProveedorSalud>(`${this.apiUrl}/${id}`, datos);
  }

  eliminar(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
  }
}

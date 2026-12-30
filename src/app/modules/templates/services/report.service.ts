import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponse } from '../interfaces/template.interface';
import {
  ReportCatalogColumn,
  ReportCatalogObject,
  ReportCatalogSource,
  ReportDefinition,
  ReportLayout,
  ReportPageSetup,
  ReportParameter,
  ReportQuery
} from '../interfaces/report.interface';

export interface ReportPayload {
  name: string;
  category: string;
  page_setup?: ReportPageSetup;
  layout_json?: ReportLayout;
  parameters_json?: ReportParameter[];
  queries_json?: ReportQuery[];
}

@Injectable({
  providedIn: 'root'
})
export class ReportService {
  private apiUrl = '/reports';

  constructor(private http: HttpClient) {}

  getAll(): Observable<ReportDefinition[]> {
    return this.http.get<ApiResponse<ReportDefinition[]>>(this.apiUrl).pipe(
      map(response => response.data || [])
    );
  }

  getById(id: number): Observable<ReportDefinition> {
    return this.http.get<ApiResponse<ReportDefinition>>(`${this.apiUrl}/${id}`).pipe(
      map(response => {
        if (!response.data) {
          throw new Error('Reporte no encontrado');
        }
        return response.data;
      })
    );
  }

  create(payload: ReportPayload): Observable<ReportDefinition> {
    return this.http.post<ApiResponse<ReportDefinition>>(this.apiUrl, payload).pipe(
      map(response => {
        if (!response.data) {
          throw new Error('No se pudo crear el reporte');
        }
        return response.data;
      })
    );
  }

  update(id: number, payload: Partial<ReportPayload>): Observable<ReportDefinition> {
    return this.http.put<ApiResponse<ReportDefinition>>(`${this.apiUrl}/${id}`, payload).pipe(
      map(response => {
        if (!response.data) {
          throw new Error('No se pudo actualizar el reporte');
        }
        return response.data;
      })
    );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.apiUrl}/${id}`).pipe(
      map(() => undefined)
    );
  }

  getSources(): Observable<ReportCatalogSource[]> {
    return this.http.get<ApiResponse<ReportCatalogSource[]>>(`${this.apiUrl}/catalog/sources`).pipe(
      map(response => response.data || [])
    );
  }

  getObjects(source: string): Observable<ReportCatalogObject[]> {
    const params = new HttpParams().set('source', source);
    return this.http.get<ApiResponse<ReportCatalogObject[]>>(`${this.apiUrl}/catalog/objects`, { params }).pipe(
      map(response => response.data || [])
    );
  }

  getColumns(source: string, object: string, schema?: string | null): Observable<ReportCatalogColumn[]> {
    let params = new HttpParams().set('source', source).set('object', object);
    if (schema) {
      params = params.set('schema', schema);
    }
    return this.http.get<ApiResponse<ReportCatalogColumn[]>>(`${this.apiUrl}/catalog/columns`, { params }).pipe(
      map(response => response.data || [])
    );
  }

  preview(id: number, parameters: Record<string, string>): Observable<string> {
    return this.http.post<ApiResponse<{ html: string }>>(`${this.apiUrl}/${id}/preview`, { parameters }).pipe(
      map(response => response.data?.html || '')
    );
  }

  previewDraft(payload: ReportPayload & { parameters?: Record<string, string> }): Observable<string> {
    return this.http.post<ApiResponse<{ html: string }>>(`${this.apiUrl}/preview`, payload).pipe(
      map(response => response.data?.html || '')
    );
  }

  downloadPdf(id: number, parameters: Record<string, string>): Observable<Blob> {
    return this.http.post(`${this.apiUrl}/${id}/pdf`, { parameters }, { responseType: 'blob' });
  }

  downloadPdfDraft(payload: ReportPayload & { parameters?: Record<string, string> }): Observable<Blob> {
    return this.http.post(`${this.apiUrl}/pdf`, payload, { responseType: 'blob' });
  }
}

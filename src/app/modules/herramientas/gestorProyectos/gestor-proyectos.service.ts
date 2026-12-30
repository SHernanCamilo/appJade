import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ActividadGp,
  CarguePlanGp,
  CatalogosGp,
  DashboardGp,
  DetalleTareaGp,
  ListaTareasGp,
  PeriodoGp,
  ProyectoGp,
  ReportesGp,
  ResultadoCargueGp,
  SeguimientoGp,
  TareaGp,
  VistasGp
} from './gestor-proyectos.models';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

type Filtros = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class GestorProyectosService {
  private readonly base = `${environment.URL_SERVICIOS}/herramientas/gestor-proyectos`;

  constructor(private readonly http: HttpClient) {}

  catalogos(): Observable<CatalogosGp> {
    return this.get('/catalogos');
  }

  vistas(): Observable<VistasGp> {
    return this.get('/vistas');
  }

  dashboard(periodo: PeriodoGp): Observable<DashboardGp> {
    return this.get('/dashboard', { periodo });
  }

  reportes(periodo: PeriodoGp): Observable<ReportesGp> {
    return this.get('/reportes', { periodo });
  }

  proyectos(): Observable<ProyectoGp[]> {
    return this.get('/proyectos');
  }

  guardarProyecto(payload: Record<string, unknown>, id?: number): Observable<ProyectoGp> {
    const respuesta = id
      ? this.http.put<ApiResponse<ProyectoGp>>(`${this.base}/proyectos/${id}`, payload)
      : this.http.post<ApiResponse<ProyectoGp>>(`${this.base}/proyectos`, payload);
    return respuesta.pipe(map(r => r.data));
  }

  eliminarProyecto(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/proyectos/${id}`);
  }

  tareas(filtros: Filtros = {}): Observable<TareaGp[]> {
    const limitePedido = filtros['limite'];
    const unaPagina = limitePedido !== null && limitePedido !== undefined && limitePedido !== '';
    const limite = unaPagina ? Number(limitePedido) : 100;
    const cargar = (page: number) => this.get<ListaTareasGp>('/tareas', { ...filtros, limite, page });

    if (unaPagina) {
      return cargar(1).pipe(map(r => r.items));
    }

    return cargar(1).pipe(
      expand(r => (r.pagina < r.ultima ? cargar(r.pagina + 1) : EMPTY)),
      reduce((todas, r) => todas.concat(r.items), [] as TareaGp[])
    );
  }

  detalle(id: number): Observable<DetalleTareaGp> {
    return this.get(`/tareas/${id}`);
  }

  crearTarea(payload: Record<string, unknown>): Observable<TareaGp> {
    return this.http.post<ApiResponse<TareaGp>>(`${this.base}/tareas`, payload).pipe(map(r => r.data));
  }

  previsualizarCargue(archivo: File, hoja?: string): Observable<CarguePlanGp> {
    return this.http.post<ApiResponse<CarguePlanGp>>(`${this.base}/tareas/cargue/previsualizar`, this.formularioCargue(archivo, hoja))
      .pipe(map(r => r.data));
  }

  cargarPlan(archivo: File, hoja?: string): Observable<ResultadoCargueGp> {
    return this.http.post<ApiResponse<ResultadoCargueGp>>(`${this.base}/tareas/cargue`, this.formularioCargue(archivo, hoja))
      .pipe(map(r => r.data));
  }

  private formularioCargue(archivo: File, hoja?: string): FormData {
    const datos = new FormData();
    datos.append('archivo', archivo);
    if (hoja) {
      datos.append('hoja', hoja);
    }
    return datos;
  }

  /** Envía solo los campos que cambian. */
  actualizarTarea(id: number, cambios: Partial<TareaGp>): Observable<TareaGp> {
    return this.http.patch<ApiResponse<TareaGp>>(`${this.base}/tareas/${id}`, cambios).pipe(map(r => r.data));
  }

  eliminarTarea(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/tareas/${id}`);
  }

  crearSeguimiento(idTarea: number, datos: Pick<SeguimientoGp, 'tipo' | 'detalle' | 'proximo_en'>): Observable<SeguimientoGp> {
    return this.http.post<ApiResponse<SeguimientoGp>>(`${this.base}/tareas/${idTarea}/seguimientos`, datos).pipe(map(r => r.data));
  }

  actualizarSeguimiento(id: number, datos: Pick<SeguimientoGp, 'tipo' | 'detalle' | 'proximo_en'>): Observable<SeguimientoGp> {
    return this.http.patch<ApiResponse<SeguimientoGp>>(`${this.base}/seguimientos/${id}`, datos).pipe(map(r => r.data));
  }

  eliminarSeguimiento(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/seguimientos/${id}`);
  }

  actividades(filtros: Filtros): Observable<{ items: ActividadGp[]; total: number; pagina: number; ultima: number }> {
    return this.get('/actividades', filtros);
  }

  registrarActividad(payload: Record<string, unknown>): Observable<ActividadGp> {
    return this.http.post<ApiResponse<ActividadGp>>(`${this.base}/actividades`, payload).pipe(map(r => r.data));
  }

  private get<T>(ruta: string, filtros: Filtros = {}): Observable<T> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params = params.set(clave, String(valor));
      }
    });
    return this.http.get<ApiResponse<T>>(`${this.base}${ruta}`, { params }).pipe(map(r => r.data));
  }
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ColDef } from 'ag-grid-community';
import { environment } from '../../../environments/environment';
import { getColumnType } from '../helpers/column-type.helper';

export interface EsquemaCatalogo {
  schema: string;
  codigo: string;
  nombre: string;
  es_delegado?: boolean;
  empresa_id?: number;
  empresa_nombre?: string;
}

export interface FabricViewerContext {
  success: boolean;
  user: string;
  grupos: string[];
  esquemas: string[];
  esquemas_catalogo?: EsquemaCatalogo[];
  departamento: string | null;
  catalogo?: Array<{ codigo: string; tipo: number; descripcion: string }>;
  /** true si el usuario tiene al menos un esquema solo por delegación */
  tiene_vistas_delegadas?: boolean;
}

export interface FabricView {
  schema: string;
  schemaDisplay: string;
  view_name: string;
  qualified_name: string;
  column_count: number;
  visible_for_site: boolean;
}

export type BiEstado = 'activo' | 'mantenimiento' | 'inactivo';

export interface VistaBi {
  schema: string;
  schemaDisplay: string;
  view_name: string;
  nombre: string;
  codigo: string;
  descripcion?: string;
  fuente?: string;
  /** visible_for_site de Fabric */
  estado: boolean;
  /** Estado administrativo en bi_vistas */
  bi_estado?: BiEstado;
  column_count: number;
}

/** Estado de la generacion pedida con "Actualizar" (proxy de GET /api/r2/warm). */
export interface ForceStatus {
  status?: string;
  /** true mientras Graph-Fabric sigue consultando Fabric */
  generating?: boolean;
  estimated_s?: number;
  row_count?: number | null;
  message?: string;
  /** Hora en que termino la ultima generacion (si Graph-Fabric la envia) */
  generated_at?: string | null;
  /** Resultado de la ultima generacion a demanda: ok | unchanged | skipped | error */
  last_result?: string | null;
  /** Motivo cuando last_result es error o skipped */
  last_error?: string | null;
}

export interface FabricColumn {
  name: string;
  type: string;
  nullable: boolean;
}

export interface ViewRowCountsResponse {
  success: boolean;
  /** Filas desde las que la vista se abre en JadeOne Desktop en vez del navegador. */
  threshold: number;
  /** ["schema.view" en minúsculas] => filas */
  counts: Record<string, number>;
  /** Vistas sin parquet por exceso de volumen: nunca deben abrirse en el navegador. */
  desktop_only: string[];
}

export interface DesktopLaunchResponse {
  success: boolean;
  ticket?: string;
  protocol_url?: string;
  download_url?: string;
  message?: string;
  expires_in?: number;
}

export interface FabricDataMeta {
  total: number;
  limit: number;
  offset: number;
  has_next: boolean;
  sort_col?: string;
  sort_dir?: string;
  elapsed_ms?: number;
  /** true cuando la vista supera el umbral de filas pesadas */
  heavy_view?: boolean;
}

export interface FabricDataQueryOptions {
  columns?: string[];
  filters?: Record<string, string>;
  limit?: number;
  offset?: number;
  sort_col?: string;
  sort_dir?: 'asc' | 'desc';
  /** Evita COUNT(*) en vistas grandes (ahorra hasta ~150s) */
  skip_count?: boolean;
}

export interface FabricDataResponse {
  success: boolean;
  data: Record<string, unknown>[];
  meta: FabricDataMeta;
  message?: string;
}

export interface VistaDatosResponse {
  success: boolean;
  columnDefs: ColDef[];
  rowData: Record<string, unknown>[];
  meta: FabricDataMeta;
  /** true mientras aún llegan más lotes desde Fabric */
  partial?: boolean;
}

interface FabricViewsApiResponse {
  success: boolean;
  grupos?: string[];
  esquemas?: string[];
  esquemas_catalogo?: EsquemaCatalogo[];
  departamento?: string | null;
  data?: {
    database?: string;
    site_label?: string;
    schemas_allowed?: string[];
    schemas?: Array<{
      schema: string;
      display: string;
      view_count: number;
      views: Array<{
        view_name: string;
        qualified_name: string;
        column_count: number;
        visible_for_site: boolean;
        bi_estado?: BiEstado;
      }>;
    }>;
  };
  message?: string;
}

interface FabricColumnsApiResponse {
  success: boolean;
  data?: {
    schema: string;
    view_name: string;
    qualified: string;
    column_count: number;
    columns: FabricColumn[];
  };
  message?: string;
}

function mapColumnType(type: string): string {
  const normalized = type.toLowerCase();
  if (['int', 'bigint', 'smallint', 'tinyint', 'decimal', 'numeric', 'float', 'real', 'money'].some(t => normalized.includes(t))) {
    return 'agNumberColumnFilter';
  }
  if (['date', 'time', 'datetime'].some(t => normalized.includes(t))) {
    return 'agDateColumnFilter';
  }
  return 'agTextColumnFilter';
}

/**
 * Detecta si un valor string es realmente una fecha (formato ISO: YYYY-MM-DD o YYYY-MM-DDTHH:mm:ss).
 */
function looksLikeDate(value: unknown): boolean {
  if (typeof value !== 'string' || value.length < 10) return false;
  return /^\d{4}-\d{2}-\d{2}/.test(value);
}

/**
 * Detecta si una columna debería tratarse como texto (preservar ceros iniciales).
 * Columnas como Placa, Codigo, NIT, Documento, etc.
 */
function shouldBeText(colName: string, sampleValues: unknown[]): boolean {
  const nameLC = colName.toLowerCase();
  // Columnas que típicamente tienen ceros al inicio
  const textPatterns = ['placa', 'codigo', 'cod', 'nit', 'documento', 'cedula', 'identificacion', 'id_', 'num_', 'nro_', 'cuenta', 'telefono', 'celular', 'consecutivo', 'referencia', 'poliza', 'contrato'];
  if (textPatterns.some(p => nameLC.includes(p))) return true;

  // Si algún valor empieza con "0" y tiene solo dígitos → es texto (código, no número)
  for (const val of sampleValues) {
    if (typeof val === 'string' && /^0\d+$/.test(val)) return true;
  }
  return false;
}

@Injectable({
  providedIn: 'root'
})
export class VistasService {
  /** Tamaño de lote al traer todos los registros desde Fabric (máx. backend). */
  static readonly CARGA_CHUNK = 5000;
  /** Mostrar la grilla al alcanzar este número de filas mientras sigue la carga. */
  static readonly CARGA_PREVIEW = 20000;

  private readonly baseUrl = `${environment.URL_SERVICIOS}/fabric/viewer`;

  constructor(private http: HttpClient) {}

  launchDesktop(schema: string, viewName: string, viewLabel?: string): Observable<DesktopLaunchResponse> {
    return this.http.post<DesktopLaunchResponse>(`${this.baseUrl}/desktop/launch`, {
      schema_name: schema,
      view: viewName,
      view_label: viewLabel ?? viewName
    });
  }

  /**
   * Espera a que el SO/navegador pregunte “¿Abrir JadeOne Desktop?”.
   * Si hay blur (la app o el diálogo tomaron el foco), no descarga.
   * Si a los 5 s la pestaña sigue enfocada, se asume que no está instalada.
   */
  static readonly DESKTOP_LAUNCH_WAIT_MS = 5000;

  openDesktopProtocol(protocolUrl: string, onNotInstalled: () => void): void {
    let opened = false;
    const markOpened = (): void => { opened = true; };
    const onHidden = (): void => {
      if (document.hidden) {
        markOpened();
      }
    };

    window.addEventListener('blur', markOpened, { once: true });
    document.addEventListener('visibilitychange', onHidden);

    const anchor = document.createElement('a');
    anchor.href = protocolUrl;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    window.setTimeout(() => {
      window.removeEventListener('blur', markOpened);
      document.removeEventListener('visibilitychange', onHidden);
      if (!opened && document.hasFocus()) {
        onNotInstalled();
      }
    }, VistasService.DESKTOP_LAUNCH_WAIT_MS);
  }

  getDesktopDownloadUrl(): string {
    return `${this.baseUrl}/desktop/download`;
  }

  /**
   * Filas conocidas por vista (clave "schema.view" en minúsculas) y umbral a
   * partir del cual la vista debe abrirse en JadeOne Desktop y no en el navegador.
   * Las vistas sin parquet no vienen en el mapa: su tamaño es desconocido.
   */
  /**
   * Hora (ISO) en que Graph-Fabric TERMINÓ de generar el parquet de la vista.
   * null si todavía no existe o no se pudo consultar (nunca rompe la pantalla).
   */
  getParquetStamp(schema: string, view: string, fresh = false): Observable<string | null> {
    // fresh=1: el backend salta su cache de unos segundos. Se usa justo despues de
    // generar, para no mostrar la hora de la generacion anterior.
    const params: Record<string, string> = fresh ? { schema, view, fresh: '1' } : { schema, view };

    return this.http
      .get<{ generated_at?: string | null }>(`${this.baseUrl}/r2/status`, { params })
      .pipe(
        map(res => res.generated_at ?? null),
        catchError(() => of(null)),
      );
  }

  /** Formato único de la hora de actualización (zona horaria del navegador). */
  static formatStamp(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('es-CO', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  /**
   * Pide a Graph-Fabric que GENERE el parquet de la vista consultando Fabric
   * (botón "Actualizar"). Responde enseguida; la generación sigue en segundo
   * plano y se consulta con forceStatus().
   *
   * Estados: generating | ready | ready_stale | too_big
   */
  forceGenerate(schema: string, view: string): Observable<{
    success: boolean; status?: string; poll_interval_s?: number; estimated_s?: number; message?: string;
  }> {
    return this.http.post<{
      success: boolean; status?: string; poll_interval_s?: number; estimated_s?: number; message?: string;
    }>(`${this.baseUrl}/parquet-monitor/force`, { schema_name: schema, view });
  }

  /**
   * ¿Ya terminó de generarse? `generating` es true mientras Graph-Fabric sigue
   * consultando Fabric. null si no se pudo consultar (un corte puntual de red no
   * debe abortar la espera).
   */
  forceStatus(schema: string, view: string): Observable<ForceStatus | null> {
    return this.http
      .get<ForceStatus>(
        `${this.baseUrl}/parquet-monitor/force/status`, { params: { schema, view } })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Guarda y avisa a TI que "Actualizar" no se completó, con el motivo:
   *   - 'timeout': superó el tope de espera (5 min). La generación NO se cancela,
   *     sigue en Graph-Fabric.
   *   - 'error':   la generación falló; `detail` lleva lo que devolvió el servidor
   *     (por ejemplo el error de la consulta a Fabric).
   *
   * Fire-and-forget: un fallo al reportar nunca debe afectar al usuario.
   */
  reportRefreshFailure(
    schema: string,
    view: string,
    elapsedS: number,
    reason: 'timeout' | 'error',
    detail?: string,
  ): Observable<unknown> {
    return this.http
      .post(`${this.baseUrl}/parquet-monitor/refresh-failure`, {
        schema_name: schema,
        view,
        elapsed_s: Math.max(0, Math.round(elapsedS)),
        reason,
        detail: detail ? detail.slice(0, 500) : null,
      })
      .pipe(catchError(() => of(null)));
  }

  getRowCounts(): Observable<ViewRowCountsResponse> {
    return this.http.get<ViewRowCountsResponse>(`${this.baseUrl}/views/row-counts`);
  }

  getContext(grupoTipo?: number): Observable<FabricViewerContext> {
    const params = grupoTipo != null ? { tipo: grupoTipo } : undefined;
    return this.http.get<FabricViewerContext>(`${this.baseUrl}/context`, { params });
  }

  getVistasPorEsquema(
    schema: string,
    refresh = false,
    grupoTipo?: number
  ): Observable<{ success: boolean; data: VistaBi[]; message?: string }> {
    const body: Record<string, unknown> = {
      schema_name: schema,
      refresh
    };
    if (grupoTipo != null) {
      body['tipo'] = grupoTipo;
    }

    return this.http.post<FabricViewsApiResponse>(`${this.baseUrl}/views`, body).pipe(
      map(response => ({
        success: response.success,
        message: response.message,
        esquemas_catalogo: response.esquemas_catalogo,
        data: this.flattenViews(response)
      }))
    );
  }

  getVistas(): Observable<{ success: boolean; data: VistaBi[]; message?: string; esquemas_catalogo?: EsquemaCatalogo[] }> {
    return this.http.post<FabricViewsApiResponse>(`${this.baseUrl}/views`, {}).pipe(
      map(response => ({
        success: response.success,
        message: response.message,
        esquemas_catalogo: response.esquemas_catalogo,
        data: this.flattenViews(response)
      }))
    );
  }

  getVista(schema: string, viewName: string): Observable<{ success: boolean; data: VistaBi | null }> {
    return this.getVistasPorEsquema(schema).pipe(
      map(response => ({
        success: response.success,
        data: response.data.find(v =>
          v.schema.toLowerCase() === schema.toLowerCase()
          && v.view_name.toLowerCase() === viewName.toLowerCase()
        ) ?? null
      }))
    );
  }

  getColumnas(schema: string, viewName: string): Observable<FabricColumnsApiResponse> {
    return this.http.post<FabricColumnsApiResponse>(`${this.baseUrl}/columns`, {
      schema_name: schema,
      view_name: viewName
    });
  }

  getVistaDatos(
    schema: string,
    viewName: string,
    options: FabricDataQueryOptions = {}
  ): Observable<VistaDatosResponse> {
    const payload = this.buildDataPayload(schema, viewName, options);
    const url = `${this.baseUrl}/data`;

    console.log('[VistasService] getVistaDatos llamado:', {
      url,
      schema,
      viewName,
      payload
    });

    return this.http.post<FabricDataResponse>(url, payload).pipe(
      map(response => {
        console.log('[VistasService] getVistaDatos respuesta:', {
          success: response.success,
          dataLength: response.data?.length ?? 0,
          meta: response.meta,
          firstRow: response.data?.[0],
          keys: response.data?.[0] ? Object.keys(response.data[0]) : []
        });

        const columnDefs = this.buildColumnDefsFromRows(response.data);
        console.log('[VistasService] columnDefs generadas:', {
          count: columnDefs.length,
          columns: columnDefs.map(c => c.field)
        });

        const result = {
          success: response.success,
          columnDefs,
          rowData: response.data ?? [],
          meta: response.meta ?? { total: 0, limit: 50, offset: 0, has_next: false }
        };

        console.log('[VistasService] Retornando:', {
          success: result.success,
          columnDefs: result.columnDefs.length,
          rowData: result.rowData.length,
          meta: result.meta
        });

        return result;
      })
    );
  }

  getVistaDatosCompleto(
    schema: string,
    viewName: string,
    options: FabricDataQueryOptions = {}
  ): Observable<VistaDatosResponse> {
    return new Observable(observer => {
      this.getColumnas(schema, viewName).subscribe({
        next: columnsResponse => {
          const columns = columnsResponse.data?.columns ?? [];
          const columnNames = columns.map(c => c.name);

          this.http.post<FabricDataResponse>(
            `${this.baseUrl}/data`,
            this.buildDataPayload(schema, viewName, { ...options, columns: columnNames })
          ).subscribe({
            next: dataResponse => {
              observer.next({
                success: dataResponse.success,
                columnDefs: this.buildColumnDefs(columns, dataResponse.data ?? []),
                rowData: dataResponse.data ?? [],
                meta: dataResponse.meta ?? { total: 0, limit: 50, offset: 0, has_next: false }
              });
              observer.complete();
            },
            error: err => observer.error(err)
          });
        },
        error: err => observer.error(err)
      });
    });
  }

  /**
   * Carga TODOS los registros de la vista en lotes y los concatena en memoria.
   * Emite una vista previa al llegar a CARGA_PREVIEW filas y sigue actualizando.
   */
  getVistaDatosTodos(
    schema: string,
    viewName: string,
    options: {
      filters?: Record<string, string>;
      sort_col?: string;
      sort_dir?: 'asc' | 'desc';
      onProgress?: (loaded: number, total: number) => void;
    } = {}
  ): Observable<VistaDatosResponse> {
    return new Observable(observer => {
      this.getColumnas(schema, viewName).subscribe({
        next: columnsResponse => {
          const columns = columnsResponse.data?.columns ?? [];
          const columnNames = columns.map(c => c.name);
          let previewStarted = false;

          const emitSnapshot = (
            merged: Record<string, unknown>[],
            meta: FabricDataMeta,
            partial: boolean
          ): void => {
            observer.next({
              success: true,
              columnDefs: this.buildColumnDefs(columns, merged),
              rowData: merged,
              meta: {
                ...meta,
                total: Math.max(meta.total, merged.length),
                limit: merged.length,
                offset: 0,
                has_next: partial
              },
              partial
            });
          };

          const fetchChunk = (
            offset: number,
            accumulated: Record<string, unknown>[]
          ): void => {
            this.http.post<FabricDataResponse>(`${this.baseUrl}/data`, this.buildDataPayload(schema, viewName, {
              columns: columnNames,
              filters: options.filters ?? {},
              limit: VistasService.CARGA_CHUNK,
              offset,
              sort_col: options.sort_col ?? '',
              sort_dir: options.sort_dir ?? 'asc',
              skip_count: true
            })).subscribe({
              next: dataResponse => {
                const chunk = dataResponse.data ?? [];
                const merged = accumulated.concat(chunk);
                const meta = dataResponse.meta ?? {
                  total: merged.length,
                  limit: VistasService.CARGA_CHUNK,
                  offset,
                  has_next: false
                };
                const total = meta.total;
                const stillLoading = meta.has_next && merged.length < total;

                options.onProgress?.(merged.length, total);

                const readyToPreview =
                  !previewStarted &&
                  (merged.length >= VistasService.CARGA_PREVIEW || !stillLoading);

                if (readyToPreview) {
                  previewStarted = true;
                  emitSnapshot(merged, meta, stillLoading);
                } else if (previewStarted && stillLoading) {
                  emitSnapshot(merged, meta, true);
                }

                if (stillLoading) {
                  fetchChunk(offset + VistasService.CARGA_CHUNK, merged);
                  return;
                }

                emitSnapshot(merged, meta, false);
                observer.complete();
              },
              error: err => observer.error(err)
            });
          };

          fetchChunk(0, []);
        },
        error: err => observer.error(err)
      });
    });
  }

  exportExcel(
    schema: string,
    viewName: string,
    options: {
      columns?: string[];
      filters?: Record<string, string>;
      sort_col?: string;
      sort_dir?: 'asc' | 'desc';
      max_rows?: number;
      format?: 'gzip' | 'excel';
    } = {}
  ): Observable<Blob> {
    return this.http.post(`${this.baseUrl}/export`, {
      schema_name: schema,
      view: viewName,
      columns: options.columns ?? [],
      filters: options.filters ?? {},
      sort_col: options.sort_col ?? '',
      sort_dir: options.sort_dir ?? 'asc',
      max_rows: options.max_rows ?? 20000,
      format: options.format ?? 'gzip'
    }, { responseType: 'blob' });
  }

  /**
   * Ejecutar agregación server-side (GROUP BY) para tablas dinámicas.
   * Fabric SQL hace el cálculo y devuelve datos resumidos (~50-500 filas).
   */
  aggregate(
    schema: string,
    viewName: string,
    options: {
      rows: string[];
      columns?: string[];
      values: { field: string; aggregation: 'sum' | 'count' | 'avg' | 'min' | 'max' | 'count_distinct' }[];
      filters?: Record<string, string>;
      limit?: number;
    }
  ): Observable<{
    success: boolean;
    data: Record<string, unknown>[];
    aggregation: { rows: string[]; columns: string[]; values: { field: string; aggregation: string; alias: string }[] };
    meta: { total_groups: number; elapsed_ms?: number };
    message?: string;
  }> {
    return this.http.post<any>(`${this.baseUrl}/aggregate`, {
      schema_name: schema,
      view: viewName,
      rows: options.rows,
      columns: options.columns ?? [],
      values: options.values,
      filters: options.filters ?? {},
      limit: options.limit ?? 10000,
    });
  }

  private buildDataPayload(
    schema: string,
    viewName: string,
    options: FabricDataQueryOptions
  ): Record<string, unknown> {
    const limit = options.limit ?? 50;
    const skipCount = options.skip_count ?? limit > 1000;

    return {
      schema_name: schema,
      view: viewName,
      columns: options.columns ?? [],
      filters: options.filters ?? {},
      limit,
      offset: options.offset ?? 0,
      sort_col: options.sort_col ?? '',
      sort_dir: options.sort_dir ?? 'asc',
      skip_count: skipCount
    };
  }

  private flattenViews(response: FabricViewsApiResponse): VistaBi[] {
    if (!response.success || !response.data?.schemas) {
      return [];
    }

    const allowedSchemas = new Set(
      (response.esquemas ?? response.data.schemas_allowed ?? []).map(s => s.toLowerCase())
    );

    const database = response.data.database ?? 'Fabric Lakehouse';
    const siteLabel = response.data.site_label ?? '';

    const nombresPorSchema = new Map(
      (response.esquemas_catalogo ?? []).map(item => [item.schema.toLowerCase(), item.nombre])
    );

    return response.data.schemas
      .filter(block => {
        if (allowedSchemas.size === 0) {
          return true;
        }
        return allowedSchemas.has((block.schema ?? '').toLowerCase());
      })
      .flatMap(schemaBlock =>
      (schemaBlock.views ?? []).map(view => ({
        schema: schemaBlock.schema,
        schemaDisplay: nombresPorSchema.get(schemaBlock.schema.toLowerCase()) ?? schemaBlock.display,
        view_name: view.view_name,
        nombre: view.view_name,
        codigo: view.qualified_name,
        descripcion: schemaBlock.display,
        fuente: siteLabel ? `${database} · ${siteLabel}` : database,
        estado: view.visible_for_site,
        bi_estado: view.bi_estado ?? 'activo',
        column_count: view.column_count
      }))
    );
  }

  private buildColumnDefs(columns: FabricColumn[], rows: Record<string, unknown>[]): ColDef[] {
    if (columns.length > 0) {
      return columns.map(col => {
        const colType = getColumnType(col.type);
        const sampleValues = rows.slice(0, 20).map(r => r[col.name]);

        // Si la API dice que es número pero los datos tienen ceros al inicio → tratar como texto
        const forceText = colType === 'number' && shouldBeText(col.name, sampleValues);

        // Si la API dice texto pero los valores parecen fechas → tratar como fecha
        const inferDate = colType === 'text' && sampleValues.some(v => looksLikeDate(v));

        let valueFormatter: ((params: any) => string) | undefined;
        let cellDataType: string | undefined;

        if (forceText) {
          cellDataType = 'text';
        } else if (colType === 'date' || inferDate) {
          // Formatear fechas según el tipo:
          // - datetime/datetime2 con T → "YYYY-MM-DD HH:mm"
          // - date sin hora → "YYYY-MM-DD 00:00"
          const isDatetime = col.type.toLowerCase().includes('datetime');
          valueFormatter = (params: any) => {
            if (!params.value) return '';
            const val = String(params.value);

            if (val.includes('T')) {
              // Formato ISO: 2026-07-16T10:21:22.000 → 2026-07-16 10:21
              const [datePart, timePart] = val.split('T');
              const time = timePart ? timePart.substring(0, 5) : '00:00';
              return `${datePart} ${time}`;
            }

            // Solo fecha: 2026-07-16 → mostrar con 00:00 si es datetime
            const datePart = val.substring(0, 10);
            return isDatetime ? `${datePart} 00:00` : datePart;
          };
        }

        const colDef: ColDef = {
          field: col.name,
          headerName: col.name.replace(/_/g, ' '),
          minWidth: 120,
        };

        if (valueFormatter) colDef.valueFormatter = valueFormatter;
        if (cellDataType) colDef.cellDataType = cellDataType;

        // Marcar el tipo de columna para que los componentes de grid
        // puedan asignar el filtro correcto (ExcelDateFilter vs ExcelColumnFilter)
        (colDef as any).__colType = forceText ? 'text' : (colType === 'date' || inferDate) ? 'date' : colType;

        return colDef;
      });
    }

    return this.buildColumnDefsFromRows(rows);
  }

  /**
   * Genera la URL completa para abrir un PDF de lectura de imagenología.
   * El backend sirve el PDF como proxy desde Azure File Share.
   */
  getLecturaPdfUrl(rutaArchivo: string): string {
    const baseApiUrl = environment.URL_SERVICIOS;
    return `${baseApiUrl}/fabric/lecturas/pdf?path=${encodeURIComponent(rutaArchivo)}`;
  }

  private buildColumnDefsFromRows(rows: Record<string, unknown>[]): ColDef[] {
    console.log('[VistasService] buildColumnDefsFromRows llamado con:', {
      rowsLength: rows?.length ?? 0,
      firstRow: rows?.[0]
    });

    const sample = rows[0];
    if (!sample) {
      console.warn('[VistasService] buildColumnDefsFromRows: No hay filas para inferir columnas');
      return [];
    }

    const keys = Object.keys(sample);
    console.log('[VistasService] Generando columnDefs para keys:', keys);

    return keys.map(key => {
      const sampleValues = rows.slice(0, 20).map(r => r[key]);
      const firstNonNull = sampleValues.find(v => v !== null && v !== undefined && v !== '');

      let valueFormatter: ((params: any) => string) | undefined;
      let colType = 'text';

      // Detectar fechas para formatearlas
      if (looksLikeDate(firstNonNull)) {
        colType = 'date';
        valueFormatter = (params: any) => {
          if (!params.value) return '';
          const val = String(params.value);
          if (val.includes('T')) {
            const [datePart, timePart] = val.split('T');
            const time = timePart ? timePart.substring(0, 5) : '00:00';
            return `${datePart} ${time}`;
          }
          return val.substring(0, 10);
        };
      } else {
        // Detectar numérico
        const isNumeric = sampleValues.filter(v => v != null).every(v => typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)));
        if (isNumeric && sampleValues.some(v => v != null)) colType = 'number';
      }

      const colDef: ColDef = {
        field: key,
        headerName: key.replace(/_/g, ' '),
        minWidth: 120
      };

      if (valueFormatter) colDef.valueFormatter = valueFormatter;

      // Marcar tipo para que assignDateFiltersToColumns asigne el filtro correcto
      (colDef as any).__colType = colType;

      return colDef;
    });
  }
}

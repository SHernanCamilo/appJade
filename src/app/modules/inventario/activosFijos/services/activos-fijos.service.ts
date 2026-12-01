import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** Campo por el que se busca un activo en el maestro de Indigo. */
export type CampoBusqueda = 'placa' | 'serie' | 'responsable' | 'articulo';

/** Periodicidades soportadas por los tipos de inventario. */
export type Periodicidad = 'anual' | 'mensual' | 'semestral' | 'trimestral' | 'semanal' | 'ninguna';

/**
 * Tipo de inventario parametrizable.
 * Controla con qué frecuencia se puede registrar un activo.
 */
/**
 * Regla de validación configurable (Req. 5).
 * Permite comportamiento futuro sin quemar periodicidades en código.
 */
export interface ReglaValidacion {
  tipo: 'campana' | 'personalizada';
  desde?: string;
  hasta?: string;
  meses?: number;
  dias?: number;
}

export interface TipoInventario {
  id: number;
  nombre: string;
  periodicidad: Periodicidad;
  periodicidad_nombre: string;
  regla_validacion?: ReglaValidacion | null;
  descripcion_restriccion: string;
  activo: boolean;
  descripcion: string | null;
  created_at: string | null;
  updated_at: string | null;
  registros_count?: number;
}

/** Payload para crear o actualizar un tipo de inventario. */
export interface TipoInventarioPayload {
  nombre: string;
  periodicidad: Periodicidad;
  regla_validacion?: ReglaValidacion | null;
  descripcion?: string | null;
  activo?: boolean;
}

/**
 * Activo tal como lo entrega el backend, ya normalizado.
 * Los nombres son estables aunque la vista de Indigo cambie el casing.
 */
export interface ActivoFijo {
  placa: string | null;
  estado: string | null;
  articulo: string | null;
  articulo_codigo: string | null;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  responsable: string | null;
  localizacion: string | null;
  tipo_inventario: string | null;
  sucursal: string | null;
  estado_fisico: string | null;
  observacion: string | null;
  _raw?: Record<string, unknown>;
}

/** Un cambio puntual dentro de una novedad. */
export interface CambioTrazabilidad {
  campo: string;
  etiqueta: string;
  anterior: string | null;
  nuevo: string;
}

/** Resultado consolidado de una toma de inventario. */
export type ResultadoInventario = 'externo' | 'con_novedades' | 'sin_novedades';

/** Opción de catálogo desde DetalleActivos. */
export interface CatalogoValor {
  valor: string;
}

/** Registro de trazabilidad (una toma de inventario). */
export interface TrazabilidadActivo {
  id: number;
  placa: string;
  serie: string | null;
  articulo_codigo: string | null;
  articulo_nombre: string | null;
  observacion: string | null;
  sucursal_origen: string | null;
  estado_fisico: string | null;
  tipo_inventario: Pick<TipoInventario, 'id' | 'nombre'> | null;
  tipo_inventario_id: number | null;
  cambios: CambioTrazabilidad[];
  total_cambios: number;
  resultado?: string;
  es_externo?: boolean;
  registrado_por: {
    id: number | null;
    nombre: string;
    email: string | null;
  };
  created_at: string | null;
  created_at_human: string | null;
}

export interface ValidacionPeriodicidad {
  puede_registrar: boolean;
  mensaje?: string;
  ultimo_registro?: {
    id: number;
    fecha: string;
    registrado_por: string;
  };
}

/**
 * Payload para registrar una novedad.
 * - tipo_inventario_id: REQUERIDO para validar periodicidad.
 * - estado: NUNCA se envía (campo solo lectura).
 * Solo se envían los campos con valor.
 */
export interface NovedadActivoPayload {
  placa: string;
  tipo_inventario_id: number;
  novedad_placa?: string | null;
  /** Estado NO es editable; el campo solo lectura viene de Fabric. */
  novedad_articulo?: string | null;
  novedad_marca?: string | null;
  novedad_modelo?: string | null;
  novedad_serie?: string | null;
  novedad_responsable?: string | null;
  novedad_localizacion?: string | null;
  novedad_sucursal?: string | null;
  novedad_estado_fisico?: string | null;
  observacion?: string | null;
  id_empresa?: number | null;
  id_sucursal?: number | null;
}

export interface OpcionesActivo {
  estados: string[];
  estados_fisicos: string[];
  tipos_inventario: TipoInventario[];
}

export interface ResumenTrazabilidad {
  total_tomas: number;
  activos_distintos: number;
  para_baja: number;
  para_reparacion: number;
  en_buen_estado: number;
  tomas_hoy: number;
  externos: number;
}

export interface DetalleActivoResponse {
  activo: ActivoFijo;
  historial: TrazabilidadActivo[];
}

/**
 * Payload para registrar un activo que no existe en el maestro.
 * - tipo_inventario_id: REQUERIDO.
 */
export interface NovedadExternaPayload {
  placa: string;
  tipo_inventario_id: number;
  serie?: string | null;
  articulo_nombre?: string | null;
  marca?: string | null;
  modelo?: string | null;
  responsable?: string | null;
  localizacion?: string | null;
  sucursal?: string | null;
  estado_fisico?: string | null;
  observacion?: string | null;
}

/** Localidad del maestro con su conteo de activos. */
export interface Localidad {
  localizacion: string;
  total_activos: number;
}

/** Un activo de una localidad con su estado de inventario. */
export interface ActivoLocalidad {
  placa: string;
  articulo: string;
  serie: string;
  responsable: string;
  localizacion: string;
  sucursal: string;
  estado: string;
  inventariado: boolean;
  tomas: number;
  ultima_toma: string | null;
}

/** Cobertura de inventario de una localidad. */
export interface CoberturaLocalidad {
  localizacion: string;
  items: ActivoLocalidad[];
  resumen: {
    total: number;
    inventariados: number;
    faltantes: number;
    cobertura: number;
  };
}

/** Recuadro de encuadre de la placa, en fracción 0..1 del frame. */
export interface OcrRoi {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Respuesta del OCR de placas (endpoint /api/placa/frame del servicio Python).
 *
 * - `estable` es el código a usar; `confirmado=true` significa que ya se repitió
 *   en varios frames y es fiable (hay que dejar de mandar frames).
 * - `frame_code` es solo lo leído en ESE frame puntual (para depurar).
 */
export interface OcrPlacaResultado {
  frame_code?: string | null;
  estable?: string | null;
  votos?: number;
  ventana?: number;
  confirmado?: boolean;
  texto?: string[];
  ms?: number;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
  total?: number;
  message?: string;
}

interface ApiPaginated<T> {
  success: boolean;
  data: T[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
}

/**
 * Activos fijos: consulta al maestro de Indigo (solo lectura) y registro de
 * novedades de toma de inventario en la base local.
 */
@Injectable({ providedIn: 'root' })
export class ActivosFijosService {
  private readonly baseUrl = `${environment.URL_SERVICIOS}/inventario/activos-fijos`;
  private readonly tiposUrl = `${environment.URL_SERVICIOS}/inventario/tipos-inventario`;

  constructor(private readonly http: HttpClient) {}

  // ── Consulta al maestro (Fabric) ────────────────────────────────────────

  buscar(campo: CampoBusqueda, valor: string, limit = 50): Observable<ApiResponse<ActivoFijo[]>> {
    return this.http.get<ApiResponse<ActivoFijo[]>>(`${this.baseUrl}/buscar`, {
      params: { campo, valor, limit }
    });
  }

  detalle(placa: string): Observable<ApiResponse<DetalleActivoResponse>> {
    return this.http.get<ApiResponse<DetalleActivoResponse>>(
      `${this.baseUrl}/${encodeURIComponent(placa)}`
    );
  }

  columnas(): Observable<ApiResponse<Array<{ name: string; type: string }>>> {
    return this.http.get<ApiResponse<Array<{ name: string; type: string }>>>(`${this.baseUrl}/columnas`);
  }

  opciones(): Observable<ApiResponse<OpcionesActivo>> {
    return this.http.get<ApiResponse<OpcionesActivo>>(`${this.baseUrl}/opciones`);
  }

  // ── Trazabilidad (base local) ───────────────────────────────────────────

  registrarNovedad(payload: NovedadActivoPayload): Observable<ApiResponse<TrazabilidadActivo>> {
    return this.http.post<ApiResponse<TrazabilidadActivo>>(`${this.baseUrl}/novedad`, payload);
  }

  historial(placa: string): Observable<ApiResponse<TrazabilidadActivo[]>> {
    return this.http.get<ApiResponse<TrazabilidadActivo[]>>(
      `${this.baseUrl}/${encodeURIComponent(placa)}/historial`
    );
  }

  /** Descarga en Excel la línea de tiempo (historial) de UN activo por placa. */
  exportarHistorialActivo(
    placa: string,
    filtros: { tipo_inventario_id?: number; desde?: string; hasta?: string } = {}
  ): Observable<Blob> {
    const params: Record<string, string> = {};
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params[clave] = String(valor);
      }
    });

    return this.http.get(`${this.baseUrl}/${encodeURIComponent(placa)}/exportar`, {
      params,
      responseType: 'blob'
    });
  }

  trazabilidad(filtros: {
    placa?: string;
    estado_fisico?: string;
    usuario_id?: number;
    desde?: string;
    hasta?: string;
    tipo_inventario_id?: number;
    responsable?: string;
    localizacion?: string;
    resultado?: ResultadoInventario;
    es_externo?: boolean;
    per_page?: number;
    page?: number;
  } = {}): Observable<ApiPaginated<TrazabilidadActivo>> {
    const params: Record<string, string> = {};
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params[clave] = String(valor);
      }
    });

    return this.http.get<ApiPaginated<TrazabilidadActivo>>(`${this.baseUrl}/trazabilidad`, { params });
  }

  resumen(): Observable<ApiResponse<ResumenTrazabilidad>> {
    return this.http.get<ApiResponse<ResumenTrazabilidad>>(`${this.baseUrl}/trazabilidad/resumen`);
  }

  // ── Exportar Excel ──────────────────────────────────────────────────────

  exportarExcel(filtros: {
    tipo_inventario_id?: number;
    placa?: string;
    estado_fisico?: string;
    desde?: string;
    hasta?: string;
    responsable?: string;
    localizacion?: string;
    resultado?: ResultadoInventario;
    es_externo?: boolean;
  }): Observable<Blob> {
    const params: Record<string, string> = {};
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params[clave] = String(valor);
      }
    });

    return this.http.get(`${this.baseUrl}/exportar`, {
      params,
      responseType: 'blob'
    });
  }

  /** Exporta el reporte consolidado en el formato indicado (Req. 7). */
  exportar(
    formato: 'excel' | 'csv' | 'pdf',
    filtros: {
      tipo_inventario_id?: number;
      placa?: string;
      estado_fisico?: string;
      desde?: string;
      hasta?: string;
      responsable?: string;
      localizacion?: string;
      resultado?: ResultadoInventario;
      es_externo?: boolean;
    }
  ): Observable<Blob> {
    const params: Record<string, string> = {};
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params[clave] = String(valor);
      }
    });

    const ruta = formato === 'csv' ? 'exportar-csv'
      : formato === 'pdf' ? 'exportar-pdf'
      : 'exportar';

    return this.http.get(`${this.baseUrl}/${ruta}`, {
      params,
      responseType: 'blob'
    });
  }

  // ── Novedad externa (activo no encontrado en el maestro) ────────────────

  registrarNovedadExterna(payload: NovedadExternaPayload): Observable<ApiResponse<TrazabilidadActivo>> {
    return this.http.post<ApiResponse<TrazabilidadActivo>>(`${this.baseUrl}/novedad-externa`, payload);
  }

  // ── Catálogos desde DetalleActivos (Indigo) ─────────────────────────────

  localizaciones(busqueda = '', limit = 200): Observable<ApiResponse<CatalogoValor[]>> {
    const params: Record<string, string> = { limit: String(limit) };
    if (busqueda.trim()) {
      params['busqueda'] = busqueda.trim();
    }
    return this.http.get<ApiResponse<CatalogoValor[]>>(`${this.baseUrl}/localizaciones`, { params });
  }

  responsables(busqueda = '', limit = 50): Observable<ApiResponse<CatalogoValor[]>> {
    const params: Record<string, string> = { limit: String(limit) };
    if (busqueda.trim()) {
      params['busqueda'] = busqueda.trim();
    }
    return this.http.get<ApiResponse<CatalogoValor[]>>(`${this.baseUrl}/responsables`, { params });
  }

  validarPeriodicidad(placa: string, tipoInventarioId: number): Observable<ApiResponse<ValidacionPeriodicidad>> {
    return this.http.get<ApiResponse<ValidacionPeriodicidad>>(`${this.baseUrl}/validar-periodicidad`, {
      params: {
        placa,
        tipo_inventario_id: String(tipoInventarioId)
      }
    });
  }

  /** @deprecated Usar responsables() desde DetalleActivos. */
  empleados(busqueda: string = '', limit = 50): Observable<ApiResponse<{ documento: string; nombre: string }[]>> {
    const params: Record<string, string> = { limit: String(limit) };
    if (busqueda.trim()) {
      params['busqueda'] = busqueda.trim();
    }
    return this.http.get<ApiResponse<{ documento: string; nombre: string }[]>>(`${this.baseUrl}/empleados`, { params });
  }

  /** @deprecated Usar localizaciones() desde DetalleActivos. */
  centrosCosto(): Observable<ApiResponse<{ code: string; unidad_funcional: string }[]>> {
    return this.http.get<ApiResponse<{ code: string; unidad_funcional: string }[]>>(`${this.baseUrl}/centros-costo`);
  }

  // ── Localidades / Ubicaciones (cobertura de inventario) ──────────────────

  /** Lista de localidades del maestro con su conteo de activos. */
  localidadesLista(): Observable<ApiResponse<Localidad[]>> {
    return this.http.get<ApiResponse<Localidad[]>>(`${this.baseUrl}/localidades`);
  }

  /** Activos de una localidad marcando inventariados vs faltantes. */
  activosPorLocalidad(filtros: {
    localizacion: string;
    tipo_inventario_id?: number;
    desde?: string;
    hasta?: string;
  }): Observable<ApiResponse<CoberturaLocalidad>> {
    const params: Record<string, string> = { localizacion: filtros.localizacion };
    if (filtros.tipo_inventario_id) params['tipo_inventario_id'] = String(filtros.tipo_inventario_id);
    if (filtros.desde) params['desde'] = filtros.desde;
    if (filtros.hasta) params['hasta'] = filtros.hasta;

    return this.http.get<ApiResponse<CoberturaLocalidad>>(`${this.baseUrl}/localidades/activos`, { params });
  }

  /** Exporta a Excel la cobertura por localidad (una localidad o todas). */
  exportarLocalidades(filtros: {
    localizacion?: string;
    tipo_inventario_id?: number;
    desde?: string;
    hasta?: string;
  } = {}): Observable<Blob> {
    const params: Record<string, string> = {};
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params[clave] = String(valor);
      }
    });

    return this.http.get(`${this.baseUrl}/localidades/exportar`, { params, responseType: 'blob' });
  }

  // ── Tipos de Inventario (CRUD) ───────────────────────────────────────────

  /** Lista todos los tipos (opcionalmente solo activos). */
  listarTiposInventario(soloActivos = false): Observable<ApiResponse<TipoInventario[]>> {
    const params: Record<string, string> = {};
    if (soloActivos) {
      params['activo'] = 'true';
    }
    return this.http.get<ApiResponse<TipoInventario[]>>(this.tiposUrl, { params });
  }

  crearTipoInventario(payload: TipoInventarioPayload): Observable<ApiResponse<TipoInventario>> {
    return this.http.post<ApiResponse<TipoInventario>>(this.tiposUrl, payload);
  }

  actualizarTipoInventario(id: number, payload: TipoInventarioPayload): Observable<ApiResponse<TipoInventario>> {
    return this.http.put<ApiResponse<TipoInventario>>(`${this.tiposUrl}/${id}`, payload);
  }

  eliminarTipoInventario(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.tiposUrl}/${id}`);
  }

  toggleEstadoTipoInventario(id: number, activo?: boolean): Observable<ApiResponse<TipoInventario>> {
    const body = activo !== undefined ? { activo } : {};
    return this.http.patch<ApiResponse<TipoInventario>>(`${this.tiposUrl}/${id}/estado`, body);
  }

  // ── OCR de placas (proxy al servicio Python con EasyOCR) ─────────────────

  /**
   * Envía un frame de la cámara al OCR. El backend reenvía al servicio Python,
   * que vota entre los frames de la misma sesión (`sid`). Mientras `confirmado`
   * sea false hay que seguir mandando frames; cuando sea true se toma `estable`.
   *
   * @param image Frame en base64 (data URL).
   * @param sid   Id de sesión de captura (el mismo durante toda la captura).
   * @param roi   Recuadro de encuadre opcional (reduce falsos positivos).
   */
  ocrPlacaFrame(image: string, sid: string, roi?: OcrRoi): Observable<ApiResponse<OcrPlacaResultado>> {
    const body: { image: string; sid: string; roi?: OcrRoi } = { image, sid };
    if (roi) {
      body.roi = roi;
    }
    return this.http.post<ApiResponse<OcrPlacaResultado>>(`${this.baseUrl}/ocr-placa`, body);
  }

  /** Reinicia la votación acumulada del OCR para una sesión de captura. */
  ocrPlacaReset(sid: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(`${this.baseUrl}/ocr-placa/reset`, { sid });
  }
}

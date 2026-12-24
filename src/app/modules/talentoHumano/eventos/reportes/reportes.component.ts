import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClient, HttpParams } from '@angular/common/http';
import { CalendarModule } from 'primeng/calendar';
import { DropdownModule } from 'primeng/dropdown';
import { ToastModule } from 'primeng/toast';
import { TableModule } from 'primeng/table';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { environment } from '../../../../environments/environment';

interface Conteo {
  total: number;
  horas: number;
  registrados: number;
  aprobados: number;
  autorizados: number;
  rechazados: number;
  digitalizados: number;
  anulados: number;
}

interface MesReporte extends Conteo {
  mes: string;
  etiqueta: string;
}

interface UbicacionReporte extends Conteo {
  sucursal: string;
  sede: string;
}

interface Opcion {
  id: number;
  nombre: string;
}

interface FilaReporte {
  id: number;
  sucursal: string;
  sede: string;
  empresa: string;
  fecha_solicitud: string;
  consecutivo: string;
  solicita: string;
  estado_codigo: number;
  estado: string;
  unidad_funcional: string;
  empleado: string;
  cedula: string;
  cargo: string;
  inicio: string;
  fin: string;
  total_horas: number;
  tipo_novedad: string;
  empleado_cubre: string;
  justificacion: string;
  aprobador: string;
  fecha_aprobacion: string;
  autorizador: string;
  fecha_autorizacion: string;
  observacion: string;
  fecha_digitacion: string;
  digitalizo: string;
  motivo_rechazo: string;
}

interface ReporteData {
  alcance: { tipo: string; etiqueta: string };
  resumen: Conteo;
  mensual: MesReporte[];
  por_ubicacion: UbicacionReporte[];
  opciones: { empresas: Opcion[]; sucursales: Opcion[]; sedes: Opcion[] };
  detalle: FilaReporte[];
}

@Component({
  selector: 'app-reportes-eventos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, CalendarModule, DropdownModule, ToastModule, TableModule, InputTextModule],
  providers: [MessageService],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.css'
})
export class ReportesEventosComponent implements OnInit {
  private readonly url = `${environment.URL_SERVICIOS}/talento-humano/eventos/reportes`;

  fechaDesde: Date = new Date(new Date().getFullYear(), 0, 1);
  fechaHasta: Date = new Date(new Date().getFullYear(), 11, 31);
  empresaId: number | null = null;
  sucursalId: number | null = null;
  sedeId: number | null = null;
  estado: number | null = null;

  estados = [
    { label: 'Registrado', value: 1 },
    { label: 'Aprobado', value: 2 },
    { label: 'Autorizado', value: 3 },
    { label: 'Rechazado', value: 4 },
    { label: 'Digitalizado', value: 5 },
    { label: 'Anulado', value: 6 }
  ];

  cargando = false;
  exportando = false;
  private consultaSeq = 0;
  private ultimaConsulta = '';
  data: ReporteData | null = null;
  empresas: Opcion[] = [];
  sucursales: Opcion[] = [];
  sedes: Opcion[] = [];

  readonly columnasExcel: { header: string; key: keyof FilaReporte; width: number }[] = [
    { header: 'Sucursal', key: 'sucursal', width: 22 },
    { header: 'Fecha Solicitud', key: 'fecha_solicitud', width: 18 },
    { header: 'Consecutivo', key: 'consecutivo', width: 14 },
    { header: 'Solicita', key: 'solicita', width: 30 },
    { header: 'Estado', key: 'estado', width: 14 },
    { header: 'Unidad Funcional', key: 'unidad_funcional', width: 34 },
    { header: 'Empleado Novedad', key: 'empleado', width: 34 },
    { header: 'Cédula', key: 'cedula', width: 15 },
    { header: 'Cargo', key: 'cargo', width: 30 },
    { header: 'Inicio', key: 'inicio', width: 18 },
    { header: 'Fin', key: 'fin', width: 18 },
    { header: 'Total Horas', key: 'total_horas', width: 12 },
    { header: 'Tipo Novedad', key: 'tipo_novedad', width: 28 },
    { header: 'Empleado al que Cubre', key: 'empleado_cubre', width: 32 },
    { header: 'Justificación', key: 'justificacion', width: 30 },
    { header: 'Aprobador', key: 'aprobador', width: 30 },
    { header: 'Fecha Aprobación', key: 'fecha_aprobacion', width: 18 },
    { header: 'Autorizador', key: 'autorizador', width: 30 },
    { header: 'Fecha Autorización', key: 'fecha_autorizacion', width: 18 },
    { header: 'Observación', key: 'observacion', width: 30 },
    { header: 'Fecha Digitación', key: 'fecha_digitacion', width: 18 },
    { header: 'Motivo Rechazo', key: 'motivo_rechazo', width: 30 }
  ];

  constructor(private http: HttpClient, private messageService: MessageService) {}

  ngOnInit(): void {
    this.consultar();
  }

  busqueda = '';

  readonly estadosVisuales: { codigo: number; clave: keyof Conteo; nombre: string; color: string }[] = [
    { codigo: 1, clave: 'registrados', nombre: 'Registrados', color: '#f59e0b' },
    { codigo: 2, clave: 'aprobados', nombre: 'Aprobados', color: '#3b82f6' },
    { codigo: 3, clave: 'autorizados', nombre: 'Autorizados', color: '#6366f1' },
    { codigo: 5, clave: 'digitalizados', nombre: 'Digitalizados', color: '#10b981' },
    { codigo: 4, clave: 'rechazados', nombre: 'Rechazados', color: '#ef4444' },
    { codigo: 6, clave: 'anulados', nombre: 'Anulados', color: '#94a3b8' }
  ];

  get maximoMensual(): number {
    return Math.max(1, ...(this.data?.mensual ?? []).map(m => m.total));
  }

  porcentaje(valor: number, total = this.data?.resumen.total ?? 0): number {
    if (!total) return 0;
    return Math.round((valor / total) * 1000) / 10;
  }

  get porcentajeDigitalizados(): number {
    return this.porcentaje(this.data?.resumen.digitalizados ?? 0);
  }

  get enProceso(): number {
    const r = this.data?.resumen;
    return r ? r.registrados + r.aprobados + r.autorizados : 0;
  }

  get requierenAtencion(): FilaReporte[] {
    return (this.data?.detalle ?? [])
      .filter(f => f.estado_codigo === 4 || f.estado_codigo === 1)
      .sort((a, b) => a.estado_codigo === b.estado_codigo ? 0 : a.estado_codigo === 4 ? -1 : 1)
      .slice(0, 6);
  }

  get totalAtencion(): number {
    return (this.data?.detalle ?? []).filter(f => f.estado_codigo === 4 || f.estado_codigo === 1).length;
  }

  get detalleFiltrado(): FilaReporte[] {
    const filas = this.data?.detalle ?? [];
    const termino = this.busqueda.trim().toLowerCase();
    if (!termino) return filas;
    return filas.filter(fila => this.columnasExcel.some(c => String(fila[c.key] ?? '').toLowerCase().includes(termino)));
  }

  get sucursalesActivas(): number {
    return new Set((this.data?.por_ubicacion ?? []).map(u => u.sucursal)).size;
  }

  get maximoHoras(): number {
    return Math.max(1, ...(this.data?.mensual ?? []).map(m => m.horas));
  }

  alturaMes(valor: number): string {
    if (valor <= 0) return '0%';
    return `${Math.max(3, (valor / this.maximoMensual) * 100)}%`;
  }

  etiquetaCorta(etiqueta: string): string {
    const [mes, anio] = etiqueta.split(' ');
    return `${mes.slice(0, 3)}${anio ? ' ' + anio.slice(2) : ''}`;
  }

  detalleMes(m: MesReporte): string {
    return this.estadosVisuales
      .filter(e => Number(m[e.clave]) > 0)
      .map(e => `${e.nombre}: ${m[e.clave]}`)
      .join(' · ') || 'Sin eventos';
  }

  marcasEje(): number[] {
    const max = this.maximoMensual;
    return [max, Math.round(max * 2 / 3), Math.round(max / 3), 0];
  }

  aplicarFiltros(): void {
    this.consultar();
  }

  cambiarEmpresa(): void {
    this.sucursalId = null;
    this.sedeId = null;
    this.consultar();
  }

  cambiarSucursal(): void {
    this.sedeId = null;
    this.consultar();
  }

  consultar(forzar = false): void {
    if (!this.fechaDesde || !this.fechaHasta) {
      this.messageService.add({ severity: 'warn', summary: 'Rango de fechas', detail: 'Indique la fecha desde y la fecha hasta.' });
      return;
    }
    if (this.fechaDesde > this.fechaHasta) {
      this.messageService.add({ severity: 'warn', summary: 'Rango de fechas', detail: 'La fecha desde no puede ser posterior a la fecha hasta.' });
      return;
    }

    let params = new HttpParams()
      .set('fecha_desde', this.formatoFecha(this.fechaDesde))
      .set('fecha_hasta', this.formatoFecha(this.fechaHasta));
    if (this.empresaId) params = params.set('empresa_id', String(this.empresaId));
    if (this.sucursalId) params = params.set('sucursal_id', String(this.sucursalId));
    if (this.sedeId) params = params.set('sede_id', String(this.sedeId));
    if (this.estado) params = params.set('estado', String(this.estado));

    const clave = params.toString();
    if (!forzar && clave === this.ultimaConsulta && this.data) return;

    const seq = ++this.consultaSeq;
    this.cargando = true;
    this.http.get<{ success: boolean; data: ReporteData }>(this.url, { params }).subscribe({
      next: res => {
        if (seq !== this.consultaSeq) return;
        this.ultimaConsulta = clave;
        this.data = res.data;
        this.empresas = this.unirOpciones(this.empresas, res.data.opciones.empresas);
        this.sucursales = this.unirOpciones(this.sucursales, res.data.opciones.sucursales);
        this.sedes = this.unirOpciones(this.sedes, res.data.opciones.sedes);
        this.cargando = false;
      },
      error: err => {
        if (seq !== this.consultaSeq) return;
        this.cargando = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: err.error?.message || 'No fue posible consultar el reporte de eventos.'
        });
      }
    });
  }

  limpiar(): void {
    const anio = new Date().getFullYear();
    this.fechaDesde = new Date(anio, 0, 1);
    this.fechaHasta = new Date(anio, 11, 31);
    this.empresaId = null;
    this.sucursalId = null;
    this.sedeId = null;
    this.estado = null;
    this.consultar(true);
  }

  ancho(valor: number): string {
    return `${Math.round((valor / this.maximoMensual) * 100)}%`;
  }

  claseEstado(codigo: number): string {
    return `estado estado-${codigo}`;
  }

  async exportarExcel(): Promise<void> {
    if (!this.data) return;
    if (!this.data.detalle.length) {
      this.messageService.add({ severity: 'info', summary: 'Sin datos', detail: 'No hay eventos en el rango seleccionado para exportar.' });
      return;
    }

    this.exportando = true;
    try {
      const ExcelJS = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      wb.creator = 'JadeOne';
      const rango = `Del ${this.formatoFechaVista(this.fechaDesde)} al ${this.formatoFechaVista(this.fechaHasta)} · ${this.data.alcance.etiqueta}`;

      const detalle = wb.addWorksheet('Global');
      const filaCabeceraDetalle = this.prepararHoja(
        detalle,
        this.columnasExcel.map(c => ({ header: c.header, width: c.width })),
        'Reportería de Eventos',
        `Detalle global de eventos · ${rango}`
      );
      const columnaCedula = this.columnasExcel.findIndex(c => c.key === 'cedula') + 1;
      for (const fila of this.data.detalle) {
        const row = detalle.addRow(this.columnasExcel.map(c => fila[c.key] ?? ''));
        const cedula = row.getCell(columnaCedula);
        cedula.numFmt = '@';
        cedula.value = String(fila.cedula ?? '');
      }
      this.aplicarBordes(detalle, filaCabeceraDetalle);
      detalle.views = [{ state: 'frozen', ySplit: filaCabeceraDetalle }];
      detalle.autoFilter = {
        from: { row: filaCabeceraDetalle, column: 1 },
        to: { row: filaCabeceraDetalle, column: this.columnasExcel.length }
      };

      const mensual = wb.addWorksheet('Resumen mensual');
      const cabecera = ['Mes', 'Total eventos', 'Horas', 'Registrados', 'Aprobados', 'Autorizados', 'Rechazados', 'Digitalizados', 'Anulados'];
      const filaCabeceraMensual = this.prepararHoja(
        mensual,
        cabecera.map((header, i) => ({ header, width: i === 0 ? 22 : 15 })),
        'Resumen mensual de eventos',
        rango
      );
      for (const m of this.data.mensual) {
        mensual.addRow([m.etiqueta, m.total, m.horas, m.registrados, m.aprobados, m.autorizados, m.rechazados, m.digitalizados, m.anulados]);
      }
      const r = this.data.resumen;
      const total = mensual.addRow(['Total', r.total, r.horas, r.registrados, r.aprobados, r.autorizados, r.rechazados, r.digitalizados, r.anulados]);
      total.font = { bold: true };
      this.aplicarBordes(mensual, filaCabeceraMensual);
      mensual.views = [{ state: 'frozen', ySplit: filaCabeceraMensual }];

      const ubicacion = wb.addWorksheet('Por sucursal y sede');
      const cabUbicacion = ['Sucursal', 'Sede', 'Total eventos', 'Horas', 'Registrados', 'Aprobados', 'Autorizados', 'Rechazados', 'Digitalizados', 'Anulados'];
      const filaCabeceraUbicacion = this.prepararHoja(
        ubicacion,
        cabUbicacion.map((header, i) => ({ header, width: i < 2 ? 26 : 15 })),
        'Eventos por sucursal y sede',
        rango
      );
      for (const u of this.data.por_ubicacion) {
        ubicacion.addRow([u.sucursal, u.sede, u.total, u.horas, u.registrados, u.aprobados, u.autorizados, u.rechazados, u.digitalizados, u.anulados]);
      }
      this.aplicarBordes(ubicacion, filaCabeceraUbicacion);
      ubicacion.views = [{ state: 'frozen', ySplit: filaCabeceraUbicacion }];
      ubicacion.autoFilter = {
        from: { row: filaCabeceraUbicacion, column: 1 },
        to: { row: filaCabeceraUbicacion, column: cabUbicacion.length }
      };

      const buffer = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte_eventos_${this.formatoFecha(this.fechaDesde)}_${this.formatoFecha(this.fechaHasta)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      this.messageService.add({ severity: 'success', summary: 'Excel', detail: 'Archivo generado' });
    } catch {
      this.messageService.add({ severity: 'error', summary: 'Error', detail: 'No fue posible generar el archivo de Excel.' });
    } finally {
      this.exportando = false;
    }
  }

  /** Cabecera de reporte con el mismo formato que usan las exportaciones de JadeOne. Devuelve la fila de encabezados. */
  private prepararHoja(
    ws: any,
    columnas: { header: string; width: number }[],
    titulo: string,
    subtitulo: string
  ): number {
    const PRIMARY = 'FF1E3A5F';
    const SECONDARY = 'FF2D6A9F';
    const GRAY = 'FF7F8C8D';
    const total = columnas.length;

    columnas.forEach((col, i) => {
      ws.getColumn(i + 1).width = col.width;
    });

    const fila1 = ws.getRow(1);
    fila1.height = 28;
    fila1.getCell(1).value = titulo;
    fila1.getCell(1).font = { bold: true, size: 16, color: { argb: PRIMARY } };
    fila1.getCell(1).alignment = { vertical: 'middle' };
    fila1.getCell(total).value = 'JadeOne';
    fila1.getCell(total).font = { bold: true, size: 14, color: { argb: SECONDARY } };
    fila1.getCell(total).alignment = { vertical: 'middle', horizontal: 'right' };

    const fila2 = ws.getRow(2);
    fila2.height = 16;
    fila2.getCell(1).value = subtitulo;
    fila2.getCell(1).font = { size: 9, color: { argb: GRAY } };
    fila2.getCell(total).value = 'Sistema de Gestión';
    fila2.getCell(total).font = { size: 8, color: { argb: GRAY } };
    fila2.getCell(total).alignment = { vertical: 'middle', horizontal: 'right' };

    const fila3 = ws.getRow(3);
    fila3.height = 14;
    const fecha = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
    fila3.getCell(1).value = `Generado: ${fecha}`;
    fila3.getCell(1).font = { size: 8, color: { argb: GRAY }, italic: true };

    const fila4 = ws.getRow(4);
    fila4.height = 3;
    for (let i = 1; i <= total; i++) {
      fila4.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIMARY } };
    }
    ws.getRow(5).height = 4;

    const filaCabecera = 6;
    const cabecera = ws.getRow(filaCabecera);
    columnas.forEach((col, i) => {
      const cell = cabecera.getCell(i + 1);
      cell.value = col.header;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } }
      };
    });
    cabecera.height = 20;
    return filaCabecera;
  }

  private aplicarBordes(ws: any, filaCabecera: number): void {
    const borde = { style: 'thin', color: { argb: 'FFD3D3D3' } };
    ws.eachRow((row: any, numero: number) => {
      if (numero <= filaCabecera) return;
      for (let i = 1; i <= ws.columnCount; i++) {
        const cell = row.getCell(i);
        cell.border = { top: borde, left: borde, bottom: borde, right: borde };
        cell.alignment = { ...(cell.alignment || {}), vertical: 'middle' };
      }
    });
  }

  private unirOpciones(actuales: Opcion[], nuevas: Opcion[]): Opcion[] {
    const mapa = new Map<number, Opcion>();
    [...actuales, ...nuevas].forEach(o => mapa.set(o.id, o));
    return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  private formatoFecha(fecha: Date): string {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }

  private formatoFechaVista(fecha: Date): string {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${dia}/${mes}/${fecha.getFullYear()}`;
  }
}

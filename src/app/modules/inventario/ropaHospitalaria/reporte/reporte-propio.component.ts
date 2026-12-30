import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DropdownModule } from 'primeng/dropdown';
import { ChartModule } from 'primeng/chart';
import { TabViewModule } from 'primeng/tabview';
import { DialogModule } from 'primeng/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { AgGridAngular } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent, ICellRendererParams } from 'ag-grid-community';
import { AG_GRID_LOCALE } from '../../../../core/config/ag-grid.config';
import { PermissionService } from '../../../../core/services/permission.service';
import { AuthService } from '../../../auth/auth.service';
import { ExcelColumn, ExcelExportService, ExcelReportHeader } from '../../../../core/services/excel-export.service';
import type { Workbook, Worksheet } from 'exceljs';
import * as XLSX from 'xlsx';
import {
  FilaInventarioGeneral,
  FilaReportePropio,
  RopaInventarioService,
  RopaMovimientoFila,
  RopaPrendaOpcion,
  RopaUnidadOpcion,
  UbicacionInventario
} from '../services/ropa-inventario.service';

interface Opcion {
  id: number;
  nombre: string;
}

interface ResumenReporte {
  fijo: number;
  encontrado: number;
  faltante: number;
  sobrante: number;
  cobertura: number;
  unidades: number;
  prendas: number;
  mayorFaltante: { nombre: string; valor: number } | null;
  mayorSobrante: { nombre: string; valor: number } | null;
}

interface FilaComparada {
  unidad: string;
  prenda: string;
  fijoA: number;
  fijoB: number;
  encontradoA: number;
  encontradoB: number;
  faltanteA: number;
  faltanteB: number;
}

type TipoMovimiento = 'baja' | 'entrega';

interface FormMovimiento {
  prendaId: number | null;
  unidadId: number | null;
  cantidad: number | null;
  fecha: string;
  nota: string;
  error: string;
}

interface FilaInventarioGeneralGrid extends FilaInventarioGeneral {
  bajas: number;
  entradas: number;
}

@Component({
  selector: 'app-reporte-propio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DropdownModule, ChartModule, TabViewModule, DialogModule, AgGridAngular],
  templateUrl: './reporte-propio.component.html',
  styleUrls: ['./reporte-propio.component.css', '../shared/ropa-page-header.css']
})
export class ReportePropioComponent implements OnInit {
  private readonly service = inject(RopaInventarioService);
  private readonly permisos = inject(PermissionService);
  private readonly auth = inject(AuthService);
  private readonly excelExport = inject(ExcelExportService);
  readonly localeText = AG_GRID_LOCALE;
  readonly paginaOpciones = [5, 10, 25];
  readonly defaultColDef: ColDef = {
    sortable: true,
    resizable: true,
    filter: true,
    floatingFilter: true,
    minWidth: 90,
    suppressHeaderMenuButton: true
  };
  readonly columnasReporte: ColDef<FilaReportePropio>[] = [
    { headerName: 'Periodo', field: 'periodo', width: 110 },
    { headerName: 'Sucursal', field: 'sucursal', minWidth: 140, flex: 1 },
    { headerName: 'Sede', field: 'sede', minWidth: 130, flex: 1 },
    { headerName: 'Unid. funcional', field: 'unidad', minWidth: 160, flex: 1 },
    { headerName: 'Prenda', field: 'prenda', minWidth: 160, flex: 1 },
    { headerName: 'Camas', field: 'camas', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Cama médico', field: 'camas_medico', width: 120, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Personal', field: 'personal', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Constante', field: 'constante', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => Number(params.data?.constante) || 0, valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Fijo', field: 'fijo', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => Number(params.data?.fijo) || 0, valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Cant. encontrada', field: 'cantidad', width: 140, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Faltante', field: 'faltante', width: 110, cellClassRules: { 'rp-sobra': params => String(params.value ?? '').startsWith('+') } }
  ];
  readonly columnasReporteGeneral: ColDef<FilaReportePropio>[] = [
    { headerName: 'Periodo', field: 'periodo', width: 110 },
    { headerName: 'Sucursal', field: 'sucursal', minWidth: 140, flex: 1 },
    { headerName: 'Sede', field: 'sede', minWidth: 130, flex: 1 },
    { headerName: 'Unid. funcional', field: 'unidad', minWidth: 160, flex: 1 },
    { headerName: 'Usuario', field: 'usuario', minWidth: 140, flex: 1, valueFormatter: params => params.value || '—' },
    { headerName: 'Prenda', field: 'prenda', minWidth: 160, flex: 1 },
    { headerName: 'Camas', field: 'camas', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Cama médico', field: 'camas_medico', width: 120, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Personal', field: 'personal', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Constante', field: 'constante', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => Number(params.data?.constante) || 0, valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Fijo', field: 'fijo', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => Number(params.data?.fijo) || 0, valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Cant. encontrada', field: 'cantidad', width: 140, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Faltante', field: 'faltante', width: 110, cellClassRules: { 'rp-sobra': params => String(params.value ?? '').startsWith('+') } }
  ];
  readonly columnasComparacion: ColDef<FilaComparada>[] = [
    { headerName: 'Unidad', field: 'unidad', minWidth: 150, flex: 1 },
    { headerName: 'Prenda', field: 'prenda', minWidth: 150, flex: 1 },
    { headerName: 'Fijo', field: 'fijoA', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Fijo comparado', field: 'fijoB', width: 130, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Encontrado', field: 'encontradoA', width: 120, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.formato(params.value) },
    { headerName: 'Encontrado comparado', field: 'encontradoB', width: 160, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.formato(params.value) },
    { headerName: 'Faltante', field: 'faltanteA', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.textoFaltante(params.value), cellClassRules: { 'rp-sobra': params => Number(params.value) < 0 } },
    { headerName: 'Faltante comparado', field: 'faltanteB', width: 150, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.textoFaltante(params.value), cellClassRules: { 'rp-sobra': params => Number(params.value) < 0 } },
    { headerName: 'Variación faltante', field: 'faltanteA', colId: 'variacion', width: 150, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => (params.data?.faltanteA ?? 0) - (params.data?.faltanteB ?? 0), valueFormatter: params => this.deltaTexto(params.value), cellClassRules: { 'rp-peor': params => Number(params.value) > 0.001, 'rp-mejor': params => Number(params.value) < -0.001, 'rp-igual': params => Math.abs(Number(params.value) || 0) < 0.001 } }
  ];
  readonly columnasGeneral: ColDef<FilaInventarioGeneralGrid>[] = [
    {
      headerName: '',
      colId: 'acciones',
      width: 56,
      maxWidth: 56,
      filter: false,
      floatingFilter: false,
      sortable: false,
      resizable: false,
      cellRenderer: (params: ICellRendererParams<FilaInventarioGeneralGrid>) => {
        const abierta = params.data?.prenda_id === this.genAbiertaId;
        return `<button type="button" class="rp-mas" aria-expanded="${abierta}"><i class="pi ${abierta ? 'pi-minus-circle' : 'pi-plus-circle'}"></i></button>`;
      },
      onCellClicked: params => {
        if (params.data) this.alternarGeneralPorId(params.data.prenda_id);
      }
    },
    { headerName: 'Prenda', field: 'prenda', minWidth: 180, flex: 1 },
    { headerName: 'Cantidad', field: 'cantidad', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn', valueFormatter: params => this.formato(params.value) },
    { headerName: 'Fijo', field: 'fijo', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn', valueGetter: params => Number(params.data?.fijo) || 0, valueFormatter: params => this.dosDecimales(params.value) },
    { headerName: 'Faltante', field: 'faltante', width: 110, cellClassRules: { 'rp-sobra': params => String(params.value ?? '').startsWith('+') } },
    { headerName: 'Bajas', field: 'bajas', width: 100, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Entradas', field: 'entradas', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn' },
    { headerName: 'Unidades', field: 'unidades', width: 110, filter: 'agNumberColumnFilter', type: 'numericColumn' }
  ];
  private filasReporteGridApi?: GridApi<FilaReportePropio>;
  private genGridApi?: GridApi<FilaInventarioGeneralGrid>;

  unidades: RopaUnidadOpcion[] = [];
  ubicaciones: UbicacionInventario[] = [];
  periodos: Array<{ valor: string; etiqueta: string }> = [];
  sucursalId: number | null = null;
  sedeId: number | null = null;
  unidadId: number | null = null;
  periodo = '';
  busqueda = '';
  filas: FilaReportePropio[] = [];
  cargando = false;
  consultado = false;
  consultaGeneral = false;
  error = '';
  graficaFijo: { labels: string[]; datasets: unknown[] } | null = null;
  graficaFaltante: { labels: string[]; datasets: unknown[] } | null = null;
  graficaDona: { labels: string[]; datasets: unknown[] } | null = null;
  resumen: ResumenReporte | null = null;
  panelComparar = false;
  periodoComparar = '';
  comparando = false;
  comparacionActiva = false;
  filasComparadas: FilaReportePropio[] = [];
  resumenComparado: ResumenReporte | null = null;
  filasVs: FilaComparada[] = [];
  graficaVs: { labels: string[]; datasets: unknown[] } | null = null;
  errorComparar = '';
  pestana = 0;
  prendas: RopaPrendaOpcion[] = [];
  genSucursalId: number | null = null;
  genSedeId: number | null = null;
  genUnidadId: number | null = null;
  genPeriodo = '';
  genPeriodos: Array<{ valor: string; etiqueta: string }> = [];
  genUbicaciones: UbicacionInventario[] = [];
  periodosCargando = false;
  genPeriodosCargando = false;
  private periodosToken = 0;
  private ubicacionesToken = 0;
  private genPeriodosToken = 0;
  private genUbicacionesToken = 0;
  genBusqueda = '';
  genFilas: FilaInventarioGeneral[] = [];
  genFilasGrid: FilaInventarioGeneralGrid[] = [];
  genAbiertaId: number | null = null;
  detalleVisible = false;
  detallePrendaId: number | null = null;
  genCargando = false;
  genConsultado = false;
  genError = '';
  exportandoGeneral = false;
  prendasError = '';
  movimientos: RopaMovimientoFila[] = [];
  movCargando = false;
  movError = '';
  guardandoMovimiento: TipoMovimiento | null = null;
  modalVisible = false;
  modalTipo: TipoMovimiento | null = null;
  readonly tiposMovimiento: Array<{ tipo: TipoMovimiento; titulo: string; boton: string; nota: string }> = [
    {
      tipo: 'entrega',
      titulo: 'Entradas',
      boton: 'Entrada',
      nota: 'Indique cuántas unidades entran, la prenda y la unidad funcional afectada. No cambia el conteo.'
    },
    {
      tipo: 'baja',
      titulo: 'Bajas',
      boton: 'Baja',
      nota: 'Indique cuántas unidades se dan de baja, la prenda y la unidad funcional afectada. No cambia el conteo.'
    }
  ];
  movForm: Record<TipoMovimiento, FormMovimiento> = {
    baja: this.formMovimientoVacio(),
    entrega: this.formMovimientoVacio()
  };
  private comparacionToken = 0;
  private readonly meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  readonly opcionesFijo = {
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, color: '#6b7280', font: { size: 11 } } } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#9ca3af', maxRotation: 40, minRotation: 0, font: { size: 10 } } },
      y: { beginAtZero: true, grid: { color: '#f3f4f6' }, ticks: { color: '#9ca3af' } }
    }
  };
  readonly opcionesFaltante = {
    indexAxis: 'y',
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (item: { parsed: { x: number } }) => {
            const valor = Number(item.parsed.x);
            return valor < 0 ? `Sobrante ${Math.abs(valor)}` : `Faltante ${valor}`;
          }
        }
      }
    },
    scales: {
      x: { beginAtZero: true, grid: { color: '#f3f4f6' }, ticks: { color: '#9ca3af' } },
      y: { grid: { display: false }, ticks: { color: '#6b7280', font: { size: 10 } } }
    }
  };
  readonly opcionesDona = {
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, color: '#6b7280', font: { size: 11 } } } }
  };

  ngOnInit(): void {
    this.service.prendas().subscribe({
      next: resp => { this.prendas = resp.data ?? []; },
      error: () => { this.prendasError = 'No se pudieron cargar las prendas.'; }
    });
    this.service.unidades().subscribe({
      next: resp => { this.unidades = resp.data ?? []; },
      error: () => { this.error = 'No se pudieron cargar las sedes.'; }
    });
    this.cargarPeriodosReporte();
  }

  get sucursales(): Opcion[] {
    return this.opcionesSucursalDesde(this.ubicaciones);
  }

  get sedes(): Opcion[] {
    return this.opcionesSedeDesde(this.ubicaciones, this.sucursalId);
  }

  get unidadesSede(): Array<{ id: number; etiqueta: string }> {
    return this.opcionesUnidadDesde(this.ubicaciones, this.sucursalId, this.sedeId, this.sedes.length);
  }

  get filasVisibles(): FilaReportePropio[] {
    if (this.filasReporteGridApi && !this.filasReporteGridApi.isDestroyed()) {
      const filas: FilaReportePropio[] = [];
      this.filasReporteGridApi.forEachNodeAfterFilterAndSort(node => {
        if (node.data) filas.push(node.data);
      });
      return filas;
    }
    const texto = this.busqueda.trim().toLowerCase();
    if (!texto) return this.filas;
    return this.filas.filter(fila => {
      const campos = [fila.periodo, fila.sucursal, fila.sede, fila.unidad, fila.prenda, fila.faltante];
      return campos.some(campo => (campo ?? '').toLowerCase().includes(texto));
    });
  }

  alListarReporte(evento: GridReadyEvent<FilaReportePropio>): void {
    this.filasReporteGridApi = evento.api;
    evento.api.setGridOption('quickFilterText', this.busqueda);
  }

  alBuscarReporte(texto: string): void {
    this.busqueda = texto;
    this.filasReporteGridApi?.setGridOption('quickFilterText', texto);
  }

  alListarGeneral(evento: GridReadyEvent<FilaInventarioGeneralGrid>): void {
    this.genGridApi = evento.api;
    evento.api.setGridOption('quickFilterText', this.genBusqueda);
  }

  alBuscarGeneral(texto: string): void {
    this.genBusqueda = texto;
    this.genGridApi?.setGridOption('quickFilterText', texto);
  }

  alFiltrarGrilla(): void {
    // El botón de exportar lee las filas visibles de la grilla.
  }

  alElegirPeriodo(valor: string | null): void {
    this.periodo = valor ?? '';
    this.sucursalId = null;
    this.sedeId = null;
    this.unidadId = null;
    this.limpiar();
    this.cargarUbicacionesReporte();
  }

  alElegirSucursal(id: number | null): void {
    this.sucursalId = id;
    this.sedeId = null;
    this.unidadId = null;
    this.consultar();
  }

  alElegirSede(id: number | null): void {
    this.sedeId = id;
    this.unidadId = null;
    this.consultar();
  }

  alElegirUnidad(id: number | null): void {
    this.unidadId = id;
    this.consultar();
  }

  consultar(): void {
    if (this.sucursalId === null || !this.periodo || (this.sedes.length > 0 && this.sedeId === null)) {
      this.limpiar();
      return;
    }
    this.cargando = true;
    this.error = '';
    this.service.reportePropio(this.sucursalId, this.sedeId, this.periodo, this.unidadId).subscribe({
      next: resp => {
        this.cargando = false;
        this.consultado = true;
        this.consultaGeneral = !!resp.consulta_general;
        this.filas = resp.data ?? [];
        this.armarGraficas();
        if (this.comparacionActiva) this.ejecutarComparacion();
      },
      error: (err: HttpErrorResponse) => {
        this.cargando = false;
        this.consultado = true;
        this.filas = [];
        this.armarGraficas();
        this.error = err.error?.message || 'No se pudo consultar el reporte.';
        if (this.comparacionActiva) this.ejecutarComparacion();
      }
    });
  }

  abrirComparar(): void {
    if (!this.consultado || this.sucursalId === null) return;
    this.panelComparar = true;
    this.errorComparar = '';
    if (!this.periodoComparar || this.periodoComparar === this.periodo) {
      this.periodoComparar = this.periodos.find(item => item.valor !== this.periodo)?.valor ?? '';
    }
  }

  ejecutarComparacion(): void {
    if (this.sucursalId === null || !this.periodo || !this.periodoComparar || (this.sedes.length > 0 && this.sedeId === null)) {
      return;
    }
    if (this.periodoComparar === this.periodo) {
      this.comparacionActiva = false;
      this.filasComparadas = [];
      this.resumenComparado = null;
      this.filasVs = [];
      this.graficaVs = null;
      this.errorComparar = 'Elija un periodo distinto al consultado.';
      return;
    }
    const token = ++this.comparacionToken;
    const periodo = this.periodoComparar;
    this.comparando = true;
    this.errorComparar = '';
    this.service.reportePropio(this.sucursalId, this.sedeId, periodo, this.unidadId).subscribe({
      next: resp => {
        if (token !== this.comparacionToken || periodo !== this.periodoComparar) return;
        this.comparando = false;
        this.comparacionActiva = true;
        this.filasComparadas = resp.data ?? [];
        this.armarComparacion();
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.comparacionToken) return;
        this.comparando = false;
        this.comparacionActiva = false;
        this.filasComparadas = [];
        this.resumenComparado = null;
        this.filasVs = [];
        this.graficaVs = null;
        this.errorComparar = err.error?.message || 'No se pudo consultar el periodo a comparar.';
      }
    });
  }

  cerrarComparar(): void {
    this.comparacionToken++;
    this.panelComparar = false;
    this.comparando = false;
    this.comparacionActiva = false;
    this.filasComparadas = [];
    this.resumenComparado = null;
    this.filasVs = [];
    this.graficaVs = null;
    this.errorComparar = '';
  }

  nombrePeriodo(periodo: string): string {
    const [anio, mes] = periodo.split('-');
    const indice = Number(mes) - 1;
    if (!anio || indice < 0 || indice > 11) return periodo;
    return `${this.meses[indice]} ${anio}`;
  }

  textoFaltante(valor: number): string {
    if (valor < -0.001) return `+${this.formato(Math.abs(valor))}`;
    return this.formato(valor);
  }

  deltaTexto(valor: number): string {
    const texto = this.formato(Math.abs(valor));
    if (valor > 0.001) return `+${texto}`;
    if (valor < -0.001) return `-${texto}`;
    return '0';
  }

  claseDelta(valor: number, mayorEsPeor: boolean): string {
    if (Math.abs(valor) < 0.001) return 'rp-igual';
    const sube = valor > 0;
    return (mayorEsPeor ? sube : !sube) ? 'rp-peor' : 'rp-mejor';
  }

  dosDecimales(valor: string | number | null): string {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toFixed(2) : '';
  }

  porcentaje(valor: number): string {
    return valor.toFixed(1);
  }

  formato(valor: number): string {
    return Number.isInteger(valor) ? String(valor) : valor.toFixed(2);
  }

  copiar(): void {
    const lineas = [this.encabezados.join('\t'), ...this.filasVisibles.map(fila => this.valores(fila).join('\t'))];
    navigator.clipboard.writeText(lineas.join('\n')).catch(() => {
      this.error = 'No se pudo copiar la tabla.';
    });
  }

  excel(): void {
    this.descargar('xlsx');
  }

  csv(): void {
    this.descargar('csv');
  }

  async excelGeneral(): Promise<void> {
    if (this.genFilasVisibles.length === 0 || this.exportandoGeneral || this.movCargando) {
      return;
    }
    this.exportandoGeneral = true;
    this.genError = '';
    try {
      const header: ExcelReportHeader = {
        title: 'Inventario general de ropa hospitalaria',
        subtitle: `Generado el ${new Date().toLocaleDateString('es-CO')} | ${this.descripcionFiltroGeneral()}`
      };
      const columns: ExcelColumn[] = [
        { header: 'Periodo', key: 'periodo', width: 18 },
        { header: 'Ubicación', key: 'ubicacion', width: 28 },
        { header: 'Prenda', key: 'prenda', width: 32 },
        { header: 'Cantidad', key: 'cantidad', width: 12 },
        { header: 'Fijo', key: 'fijo', width: 12 },
        { header: 'Faltante', key: 'faltante', width: 12 },
        { header: 'Bajas', key: 'bajas', width: 12 },
        { header: 'Entradas', key: 'entradas', width: 12 },
        { header: 'Unidades', key: 'unidades', width: 12 }
      ];
      const rows = this.genFilasVisibles.map(fila => ({
        periodo: this.nombrePeriodo(this.genPeriodo),
        ubicacion: this.genUbicacion || fila.ubicacion,
        prenda: fila.prenda,
        cantidad: fila.cantidad,
        fijo: Number(this.dosDecimales(fila.fijo)),
        faltante: fila.faltante,
        bajas: this.cantidadMovimiento('baja', fila.prenda_id),
        entradas: this.cantidadMovimiento('entrega', fila.prenda_id),
        unidades: fila.unidades
      }));
      await this.excelExport.exportToExcelWithCustomization(
        rows,
        columns,
        'Inventario general',
        'inventario-general',
        undefined,
        worksheet => {
          this.formatearHojaGeneral(worksheet);
          this.agregarHojaMovimientos(worksheet.workbook, header);
        },
        header
      );
    } catch {
      this.genError = 'No se pudo exportar el inventario general.';
    } finally {
      this.exportandoGeneral = false;
    }
  }

  private descargar(formato: 'xlsx' | 'csv'): void {
    const filas = this.filasVisibles.map(fila => this.valores(fila));
    const hoja = XLSX.utils.aoa_to_sheet([this.encabezados, ...filas]);
    if (formato === 'xlsx') {
      hoja['!cols'] = [
        { wch: 22 }, { wch: 18 }, { wch: 34 }, { wch: 28 },
        { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 12 },
        { wch: 12 }, { wch: 18 }, { wch: 14 }
      ];
      const formatos = ['', '', '', '', '0', '0', '0', '0.00', '0.00', '0', ''];
      for (let fila = 1; fila <= filas.length; fila++) {
        formatos.forEach((formatoNumero, columna) => {
          if (!formatoNumero) return;
          const celda = hoja[XLSX.utils.encode_cell({ r: fila, c: columna })];
          if (celda && typeof celda.v === 'number') celda.z = formatoNumero;
        });
      }
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Reporte');
    XLSX.writeFile(libro, `reporte-inventario-${this.periodo}.${formato}`);
  }

  private descripcionFiltroGeneral(): string {
    const partes: string[] = [];
    const sucursal = this.genSucursales.find(item => item.id === this.genSucursalId)?.nombre;
    const sede = this.genSedes.find(item => item.id === this.genSedeId)?.nombre;
    if (sucursal) partes.push(`Sucursal: ${sucursal}`);
    if (sede) partes.push(`Sede: ${sede}`);
    const unidad = this.genUnidades.find(item => item.id === this.genUnidadId)?.etiqueta;
    if (unidad) partes.push(`Unidad: ${unidad}`);
    if (this.genPeriodo) partes.push(`Periodo: ${this.nombrePeriodo(this.genPeriodo)}`);
    if (this.genBusqueda.trim()) partes.push(`Búsqueda: "${this.genBusqueda.trim()}"`);
    return partes.length > 0 ? partes.join(' | ') : 'Sin filtros aplicados';
  }

  private agregarHojaMovimientos(workbook: Workbook, header: ExcelReportHeader): void {
    const prendasVisibles = new Set(this.genFilasVisibles.map(fila => fila.prenda_id));
    const columns: ExcelColumn[] = [
      { header: 'Prenda', key: 'prenda', width: 32 },
      { header: 'Tipo', key: 'tipo', width: 12 },
      { header: 'Fecha', key: 'fecha', width: 14 },
      { header: 'Cantidad', key: 'cantidad', width: 12 },
      { header: 'Unidad funcional', key: 'unidad', width: 28 },
      { header: 'Nota', key: 'nota', width: 36 },
      { header: 'Usuario', key: 'usuario', width: 22 }
    ];
    const rows = this.movimientos
      .filter(mov => prendasVisibles.has(mov.prenda_id))
      .sort((a, b) => {
        const porPrenda = a.prenda.localeCompare(b.prenda, 'es');
        if (porPrenda !== 0) return porPrenda;
        if (a.tipo !== b.tipo) return a.tipo === 'baja' ? -1 : 1;
        return a.fecha.localeCompare(b.fecha);
      })
      .map(mov => ({
        prenda: mov.prenda,
        tipo: mov.tipo === 'baja' ? 'Baja' : 'Entrada',
        fecha: mov.fecha,
        cantidad: mov.cantidad,
        unidad: mov.unidad,
        nota: mov.observacion || '—',
        usuario: mov.usuario || '—'
      }));

    this.excelExport.addStyledSheet(
      workbook,
      rows,
      columns,
      'Bajas y entradas',
      undefined,
      worksheet => {
        worksheet.getColumn(4).numFmt = '0';
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber <= 6) return;
          row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
          const tipo = String(row.getCell(2).value ?? '');
          if (tipo === 'Baja') {
            row.getCell(2).font = { color: { argb: 'FFDC2626' }, bold: true };
          } else if (tipo === 'Entrada') {
            row.getCell(2).font = { color: { argb: 'FF047857' }, bold: true };
          }
        });
      },
      {
        title: 'Detalle de bajas y entradas',
        subtitle: header.subtitle
      }
    );
  }

  private formatearHojaGeneral(worksheet: Worksheet): void {
    [4, 5, 7, 8, 9].forEach(columna => {
      worksheet.getColumn(columna).numFmt = columna === 5 ? '0.00' : '0';
    });
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= 6) return;
      [4, 5, 6, 7, 8, 9].forEach(columna => {
        row.getCell(columna).alignment = { horizontal: 'right', vertical: 'middle' };
      });
      const faltante = String(row.getCell(6).value ?? '');
      if (faltante.startsWith('+')) {
        row.getCell(6).font = { color: { argb: 'FFD97706' }, bold: true };
      } else if (Number(faltante) > 0) {
        row.getCell(6).font = { color: { argb: 'FFDC2626' }, bold: true };
      }
    });
  }

  private get encabezados(): string[] {
    return ['SUCURSAL', 'SEDE', 'UND FUNCIONAL', 'PRENDA', 'CAMAS', 'CAMA MEDICO', 'PERSONAL', 'CONSTANTE', 'FIJO', 'CANT ENCONTRADA', 'FALTANTE'];
  }

  private valores(fila: FilaReportePropio): Array<string | number | null> {
    return [
      fila.sucursal, fila.sede, fila.unidad, fila.prenda,
      fila.camas, fila.camas_medico, fila.personal,
      Number(this.dosDecimales(fila.constante)), Number(this.dosDecimales(fila.fijo)),
      fila.cantidad, fila.faltante
    ];
  }

  private armarGraficas(): void {
    const mapa = new Map<string, { nombre: string; fijo: number; cantidad: number; faltante: number }>();
    for (const fila of this.filas) {
      const nombre = fila.prenda || 'Sin prenda';
      const actual = mapa.get(nombre) ?? { nombre, fijo: 0, cantidad: 0, faltante: 0 };
      actual.fijo += this.aNumero(fila.fijo);
      actual.cantidad += Number(fila.cantidad) || 0;
      actual.faltante += this.aNumero(fila.faltante);
      mapa.set(nombre, actual);
    }
    const todas = [...mapa.values()];
    if (todas.length === 0) {
      this.graficaFijo = null;
      this.graficaFaltante = null;
      this.graficaDona = null;
      this.resumen = null;
      return;
    }
    const fijo = todas.reduce((suma, prenda) => suma + prenda.fijo, 0);
    const encontrado = todas.reduce((suma, prenda) => suma + prenda.cantidad, 0);
    const faltante = todas.reduce((suma, prenda) => suma + Math.max(prenda.faltante, 0), 0);
    const sobrante = todas.reduce((suma, prenda) => suma + Math.max(-prenda.faltante, 0), 0);
    const mayorFaltante = [...todas].sort((a, b) => b.faltante - a.faltante)[0];
    const mayorSobrante = [...todas].sort((a, b) => a.faltante - b.faltante)[0];
    this.resumen = {
      fijo,
      encontrado,
      faltante,
      sobrante,
      cobertura: fijo > 0 ? (encontrado / fijo) * 100 : 0,
      unidades: new Set(this.filas.map(fila => fila.unidad).filter(Boolean)).size,
      prendas: todas.length,
      mayorFaltante: mayorFaltante && mayorFaltante.faltante > 0
        ? { nombre: mayorFaltante.nombre, valor: mayorFaltante.faltante }
        : null,
      mayorSobrante: mayorSobrante && mayorSobrante.faltante < 0
        ? { nombre: mayorSobrante.nombre, valor: Math.abs(mayorSobrante.faltante) }
        : null
    };

    const prendas = [...todas].sort((a, b) => b.faltante - a.faltante).slice(0, 10);
    const mayorBarra = Math.max(...prendas.map(prenda => prenda.faltante));
    const etiquetas = prendas.map(prenda => this.corto(prenda.nombre));
    this.graficaFijo = {
      labels: etiquetas,
      datasets: [
        { label: 'Fijo', data: prendas.map(prenda => prenda.fijo), backgroundColor: '#dbe4ff', borderRadius: 8, maxBarThickness: 28 },
        { label: 'Encontrado', data: prendas.map(prenda => prenda.cantidad), backgroundColor: '#3b82f6', borderRadius: 8, maxBarThickness: 28 }
      ]
    };
    this.graficaFaltante = {
      labels: etiquetas,
      datasets: [{
        data: prendas.map(prenda => prenda.faltante),
        backgroundColor: prendas.map(prenda => prenda.faltante < 0 ? '#f59e0b' : prenda.faltante === mayorBarra ? '#3b82f6' : '#dbe4ff'),
        borderRadius: 8,
        maxBarThickness: 18
      }]
    };

    const conFalta = todas.filter(prenda => prenda.faltante > 0).sort((a, b) => b.faltante - a.faltante);
    const resto = conFalta.slice(1).reduce((suma, prenda) => suma + prenda.faltante, 0);
    this.graficaDona = conFalta.length === 0
      ? { labels: ['Cubierto'], datasets: [{ data: [1], backgroundColor: ['#3b82f6'], borderWidth: 0 }] }
      : {
          labels: resto > 0 ? [this.corto(conFalta[0].nombre), 'Otras prendas'] : [this.corto(conFalta[0].nombre)],
          datasets: [{
            data: resto > 0 ? [conFalta[0].faltante, resto] : [conFalta[0].faltante],
            backgroundColor: resto > 0 ? ['#3b82f6', '#e5e7eb'] : ['#3b82f6'],
            borderWidth: 0
          }]
        };
  }

  private aNumero(valor: string | number | null): number {
    const texto = String(valor ?? '').trim();
    if (texto.startsWith('+')) {
      const sobrante = Number(texto.slice(1));
      return Number.isFinite(sobrante) ? -sobrante : 0;
    }
    const numero = Number(texto);
    return Number.isFinite(numero) ? numero : 0;
  }

  private corto(nombre: string): string {
    return nombre.length > 22 ? `${nombre.slice(0, 20)}…` : nombre;
  }

  private armarComparacion(): void {
    const actual = this.agrupar(this.filas);
    const otro = this.agrupar(this.filasComparadas);
    this.resumenComparado = this.resumir(this.filasComparadas);
    const claves = new Set([...actual.keys(), ...otro.keys()]);
    this.filasVs = [...claves].map(clave => {
      const a = actual.get(clave);
      const b = otro.get(clave);
      return {
        unidad: a?.unidad || b?.unidad || '',
        prenda: a?.prenda || b?.prenda || '',
        fijoA: a?.fijo ?? 0,
        fijoB: b?.fijo ?? 0,
        encontradoA: a?.cantidad ?? 0,
        encontradoB: b?.cantidad ?? 0,
        faltanteA: a?.faltante ?? 0,
        faltanteB: b?.faltante ?? 0
      };
    }).sort((a, b) => Math.abs(b.faltanteA - b.faltanteB) - Math.abs(a.faltanteA - a.faltanteB));

    const porPrenda = new Map<string, { nombre: string; faltanteA: number; faltanteB: number }>();
    for (const fila of this.filasVs) {
      const item = porPrenda.get(fila.prenda) ?? { nombre: fila.prenda, faltanteA: 0, faltanteB: 0 };
      item.faltanteA += fila.faltanteA;
      item.faltanteB += fila.faltanteB;
      porPrenda.set(fila.prenda, item);
    }
    const top = [...porPrenda.values()]
      .sort((a, b) => Math.abs(b.faltanteA - b.faltanteB) - Math.abs(a.faltanteA - a.faltanteB))
      .slice(0, 10);
    this.graficaVs = top.length === 0 ? null : {
      labels: top.map(prenda => this.corto(prenda.nombre)),
      datasets: [
        { label: this.nombrePeriodo(this.periodo), data: top.map(prenda => prenda.faltanteA), backgroundColor: '#3b82f6', borderRadius: 8, maxBarThickness: 22 },
        { label: this.nombrePeriodo(this.periodoComparar), data: top.map(prenda => prenda.faltanteB), backgroundColor: '#dbe4ff', borderRadius: 8, maxBarThickness: 22 }
      ]
    };
  }

  private agrupar(filas: FilaReportePropio[]): Map<string, { unidad: string; prenda: string; fijo: number; cantidad: number; faltante: number }> {
    const mapa = new Map<string, { unidad: string; prenda: string; fijo: number; cantidad: number; faltante: number }>();
    for (const fila of filas) {
      const unidad = fila.unidad || 'Sin unidad';
      const prenda = fila.prenda || 'Sin prenda';
      const clave = `${unidad}\u0000${prenda}`;
      const actual = mapa.get(clave) ?? { unidad, prenda, fijo: 0, cantidad: 0, faltante: 0 };
      actual.fijo += this.aNumero(fila.fijo);
      actual.cantidad += Number(fila.cantidad) || 0;
      actual.faltante += this.aNumero(fila.faltante);
      mapa.set(clave, actual);
    }
    return mapa;
  }

  private resumir(filas: FilaReportePropio[]): ResumenReporte | null {
    const mapa = new Map<string, { nombre: string; fijo: number; cantidad: number; faltante: number }>();
    for (const fila of filas) {
      const nombre = fila.prenda || 'Sin prenda';
      const actual = mapa.get(nombre) ?? { nombre, fijo: 0, cantidad: 0, faltante: 0 };
      actual.fijo += this.aNumero(fila.fijo);
      actual.cantidad += Number(fila.cantidad) || 0;
      actual.faltante += this.aNumero(fila.faltante);
      mapa.set(nombre, actual);
    }
    const todas = [...mapa.values()];
    if (todas.length === 0) return null;
    const fijo = todas.reduce((suma, prenda) => suma + prenda.fijo, 0);
    const encontrado = todas.reduce((suma, prenda) => suma + prenda.cantidad, 0);
    const faltante = todas.reduce((suma, prenda) => suma + Math.max(prenda.faltante, 0), 0);
    const sobrante = todas.reduce((suma, prenda) => suma + Math.max(-prenda.faltante, 0), 0);
    const mayorFaltante = [...todas].sort((a, b) => b.faltante - a.faltante)[0];
    const mayorSobrante = [...todas].sort((a, b) => a.faltante - b.faltante)[0];
    return {
      fijo,
      encontrado,
      faltante,
      sobrante,
      cobertura: fijo > 0 ? (encontrado / fijo) * 100 : 0,
      unidades: new Set(filas.map(fila => fila.unidad).filter(Boolean)).size,
      prendas: todas.length,
      mayorFaltante: mayorFaltante && mayorFaltante.faltante > 0
        ? { nombre: mayorFaltante.nombre, valor: mayorFaltante.faltante }
        : null,
      mayorSobrante: mayorSobrante && mayorSobrante.faltante < 0
        ? { nombre: mayorSobrante.nombre, valor: Math.abs(mayorSobrante.faltante) }
        : null
    };
  }

  get puedeInventarioGeneral(): boolean {
    return this.permisos.hasPermission('inv-ropa-general');
  }

  get puedeMovimientos(): boolean {
    return this.permisos.hasPermission('inv-ropa-movimiento');
  }

  puedeQuitarMovimiento(fila: RopaMovimientoFila): boolean {
    const usuarioId = Number(this.auth.currentUser?.id ?? 0);
    return this.puedeMovimientos && usuarioId > 0 && fila.usuario_id === usuarioId;
  }

  alCambiarPestana(indice: number): void {
    this.pestana = indice;
    if (indice === 1 && this.puedeInventarioGeneral && this.genPeriodos.length === 0) {
      this.cargarPeriodosGeneral();
    }
  }

  get genSucursales(): Opcion[] {
    return this.opcionesSucursalDesde(this.genUbicaciones);
  }

  get genSedes(): Opcion[] {
    return this.opcionesSedeDesde(this.genUbicaciones, this.genSucursalId);
  }

  get genUnidades(): Array<{ id: number; etiqueta: string }> {
    return this.opcionesUnidadDesde(this.genUbicaciones, this.genSucursalId, this.genSedeId, this.genSedes.length);
  }

  get prendasOpcion(): Array<{ id: number; etiqueta: string }> {
    return this.prendas.map(prenda => ({
      id: prenda.id,
      etiqueta: `${prenda.codigo ? prenda.codigo + ' — ' : ''}${prenda.nombre}`
    }));
  }

  get tieneInventario(): boolean {
    return this.genConsultado && !this.genCargando && this.genFilas.length > 0;
  }

  get genListo(): boolean {
    return this.genSucursalId !== null && !!this.genPeriodo && (this.genSedes.length === 0 || this.genSedeId !== null);
  }

  get genFechaMin(): string {
    return this.genPeriodo ? `${this.genPeriodo}-01` : '';
  }

  get genFechaMax(): string {
    if (!this.genPeriodo) return '';
    const [anio, mes] = this.genPeriodo.split('-').map(Number);
    const ultimo = new Date(anio, mes, 0).getDate();
    return `${this.genPeriodo}-${String(ultimo).padStart(2, '0')}`;
  }

  get genFilasVisibles(): FilaInventarioGeneral[] {
    if (this.genGridApi && !this.genGridApi.isDestroyed()) {
      const filas: FilaInventarioGeneral[] = [];
      this.genGridApi.forEachNodeAfterFilterAndSort(node => {
        if (node.data) filas.push(node.data);
      });
      return filas;
    }
    const texto = this.genBusqueda.trim().toLowerCase();
    if (!texto) return this.genFilas;
    return this.genFilas.filter(fila => {
      const campos = [fila.prenda, fila.ubicacion, ...fila.detalle.map(detalle => detalle.unidad)];
      return campos.some(campo => (campo ?? '').toLowerCase().includes(texto));
    });
  }

  get prendaAbierta(): FilaInventarioGeneral | null {
    if (this.genAbiertaId === null) return null;
    return this.genFilas.find(fila => fila.prenda_id === this.genAbiertaId) ?? null;
  }

  get genUbicacion(): string {
    const fila = this.genFilas[0];
    if (!fila) return '';
    return `${fila.ubicacion_tipo === 'sede' ? 'Sede' : 'Sucursal'} ${fila.ubicacion}`;
  }

  alElegirGenPeriodo(valor: string | null): void {
    this.genPeriodo = valor ?? '';
    this.genSucursalId = null;
    this.genSedeId = null;
    this.genUnidadId = null;
    this.limpiarUnidadesMovimiento();
    this.ajustarFechas();
    this.limpiarGeneral();
    this.cargarUbicacionesGeneral();
  }

  alElegirGenSucursal(id: number | null): void {
    this.genSucursalId = id;
    this.genSedeId = null;
    this.genUnidadId = null;
    this.limpiarUnidadesMovimiento();
    this.consultarGeneral();
  }

  alElegirGenSede(id: number | null): void {
    this.genSedeId = id;
    this.genUnidadId = null;
    this.limpiarUnidadesMovimiento();
    this.consultarGeneral();
  }

  alElegirGenUnidad(id: number | null): void {
    this.genUnidadId = id;
    this.consultarGeneral();
  }

  private armarFilasGrid(): void {
    this.genFilasGrid = this.genFilas.map(fila => ({
      ...fila,
      bajas: this.cantidadMovimiento('baja', fila.prenda_id),
      entradas: this.cantidadMovimiento('entrega', fila.prenda_id)
    }));
  }

  alternarGeneralPorId(prendaId: number): void {
    this.genAbiertaId = this.genAbiertaId === prendaId ? null : prendaId;
    this.genGridApi?.refreshCells({ force: true, columns: ['acciones'] });
  }

  listaMovimientos(tipo: TipoMovimiento): RopaMovimientoFila[] {
    return this.movimientos.filter(fila => fila.tipo === tipo && (this.genUnidadId === null || fila.unidad_id === this.genUnidadId));
  }

  get prendaEnDetalle(): FilaInventarioGeneral | null {
    if (this.detallePrendaId === null) return null;
    return this.genFilas.find(fila => fila.prenda_id === this.detallePrendaId) ?? null;
  }

  verDetalle(fila: FilaInventarioGeneral): void {
    this.detallePrendaId = fila.prenda_id;
    this.detalleVisible = true;
  }

  movimientosDe(tipo: TipoMovimiento, prendaId: number): RopaMovimientoFila[] {
    return this.listaMovimientos(tipo).filter(fila => fila.prenda_id === prendaId);
  }

  cantidadMovimiento(tipo: TipoMovimiento, prendaId: number): number {
    return this.listaMovimientos(tipo).reduce((suma, fila) => fila.prenda_id === prendaId ? suma + fila.cantidad : suma, 0);
  }

  notaMovimiento(tipo: TipoMovimiento): string {
    return this.tiposMovimiento.find(item => item.tipo === tipo)?.nota ?? '';
  }

  abrirMovimiento(tipo: TipoMovimiento): void {
    if (!this.puedeMovimientos || !this.tieneInventario) return;
    const form = this.movForm[tipo];
    form.prendaId = null;
    form.unidadId = null;
    form.cantidad = null;
    form.nota = '';
    form.error = '';
    form.fecha = this.fechaDelPeriodo(this.genPeriodo);
    this.modalTipo = tipo;
    this.modalVisible = true;
  }

  alCerrarModal(): void {
    this.modalTipo = null;
  }

  puedeRegistrar(tipo: TipoMovimiento): boolean {
    const form = this.movForm[tipo];
    const cantidad = Number(form.cantidad);
    return this.puedeMovimientos
      && this.tieneInventario
      && this.guardandoMovimiento === null
      && form.prendaId !== null
      && form.unidadId !== null
      && Number.isInteger(cantidad)
      && cantidad >= 1
      && !!form.fecha;
  }

  consultarGeneral(): void {
    if (!this.puedeInventarioGeneral || !this.genListo || this.genSucursalId === null) {
      this.limpiarGeneral();
      return;
    }
    const sucursalId = this.genSucursalId;
    const sedeId = this.genSedes.length > 0 ? this.genSedeId : null;
    const periodo = this.genPeriodo;
    this.genCargando = true;
    this.genError = '';
    this.genAbiertaId = null;
    this.service.inventarioGeneral(sucursalId, sedeId, periodo, this.genUnidadId).subscribe({
      next: resp => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.genCargando = false;
        this.genConsultado = true;
        this.genFilas = resp.data ?? [];
        this.armarFilasGrid();
      },
      error: (err: HttpErrorResponse) => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.genCargando = false;
        this.genConsultado = true;
        this.genFilas = [];
        this.armarFilasGrid();
        this.genError = err.error?.message || 'No se pudo consultar el inventario general.';
      }
    });
    this.cargarMovimientos(sucursalId, sedeId, periodo);
  }

  registrarMovimiento(tipo: TipoMovimiento): void {
    if (!this.puedeRegistrar(tipo) || this.genSucursalId === null) return;
    const form = this.movForm[tipo];
    form.error = '';
    this.movError = '';
    this.guardandoMovimiento = tipo;
    this.service.crearMovimiento({
      tipo,
      id_sucursal: this.genSucursalId,
      id_sede: this.genSedes.length > 0 ? this.genSedeId : null,
      id_unidad: form.unidadId as number,
      id_prenda: form.prendaId as number,
      cantidad: Number(form.cantidad),
      fecha: form.fecha,
      periodo: this.genPeriodo,
      observacion: form.nota.trim() || null
    }).subscribe({
      next: () => {
        this.guardandoMovimiento = null;
        this.modalVisible = false;
        form.prendaId = null;
        form.unidadId = null;
        form.cantidad = null;
        form.nota = '';
        this.cargarMovimientos(this.genSucursalId as number, this.genSedes.length > 0 ? this.genSedeId : null, this.genPeriodo);
      },
      error: (err: HttpErrorResponse) => {
        this.guardandoMovimiento = null;
        form.error = err.error?.message || 'No se pudo guardar el registro.';
      }
    });
  }

  quitarMovimiento(fila: RopaMovimientoFila): void {
    if (!this.puedeQuitarMovimiento(fila)) return;
    const accion = fila.tipo === 'baja' ? 'baja' : 'entrega';
    if (!confirm(`¿Quitar la ${accion} de ${fila.cantidad} ${fila.prenda} en ${fila.unidad}?`)) return;
    this.movError = '';
    this.service.quitarMovimiento(fila.id).subscribe({
      next: () => {
        this.movimientos = this.movimientos.filter(item => item.id !== fila.id);
        this.armarFilasGrid();
      },
      error: (err: HttpErrorResponse) => {
        this.movError = err.error?.message || 'No se pudo quitar el registro.';
      }
    });
  }

  private formMovimientoVacio(): FormMovimiento {
    return { prendaId: null, unidadId: null, cantidad: null, fecha: '', nota: '', error: '' };
  }

  private opcionesSucursalDesde(ubicaciones: UbicacionInventario[]): Opcion[] {
    const mapa = new Map<number, string>();
    for (const fila of ubicaciones) {
      if (fila.sucursal_id && fila.sucursal_nombre) mapa.set(fila.sucursal_id, fila.sucursal_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  private opcionesSedeDesde(ubicaciones: UbicacionInventario[], sucursalId: number | null): Opcion[] {
    const mapa = new Map<number, string>();
    for (const fila of ubicaciones) {
      if (sucursalId && fila.sucursal_id !== sucursalId) continue;
      if (fila.sede_id && fila.sede_nombre) mapa.set(fila.sede_id, fila.sede_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  private opcionesUnidadDesde(
    ubicaciones: UbicacionInventario[],
    sucursalId: number | null,
    sedeId: number | null,
    sedes: number
  ): Array<{ id: number; etiqueta: string }> {
    return ubicaciones
      .filter(fila => {
        if (!fila.unidad_id) return false;
        if (sucursalId && fila.sucursal_id !== sucursalId) return false;
        if (sedes === 0) return true;
        return fila.sede_id === sedeId;
      })
      .sort((a, b) => (a.unidad_nombre ?? '').localeCompare(b.unidad_nombre ?? '', 'es'))
      .map(fila => ({
        id: fila.unidad_id as number,
        etiqueta: `${fila.unidad_codigo ? fila.unidad_codigo + ' — ' : ''}${fila.unidad_nombre ?? ''}`
      }));
  }

  private cargarPeriodosReporte(): void {
    const token = ++this.periodosToken;
    this.periodosCargando = true;
    this.service.periodosInventario('reporte').subscribe({
      next: resp => {
        if (token !== this.periodosToken) return;
        this.periodosCargando = false;
        const lista = [...(resp.data ?? [])].slice(0, 5);
        this.periodos = lista.map(valor => ({ valor, etiqueta: this.nombrePeriodo(valor) }));
        this.periodo = lista[0] ?? '';
        if (!this.periodo) {
          this.ubicaciones = [];
          this.limpiar();
          return;
        }
        this.cargarUbicacionesReporte();
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.periodosToken) return;
        this.periodosCargando = false;
        this.periodos = [];
        this.periodo = '';
        this.ubicaciones = [];
        this.limpiar();
        this.error = err.error?.message || 'No se pudieron cargar los periodos inventariados.';
      }
    });
  }

  private cargarUbicacionesReporte(): void {
    if (!this.periodo) {
      this.ubicacionesToken++;
      this.ubicaciones = [];
      return;
    }
    const token = ++this.ubicacionesToken;
    const periodo = this.periodo;
    this.service.ubicacionesInventario(periodo, 'reporte').subscribe({
      next: resp => {
        if (token !== this.ubicacionesToken || periodo !== this.periodo) return;
        this.ubicaciones = resp.data ?? [];
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.ubicacionesToken || periodo !== this.periodo) return;
        this.ubicaciones = [];
        this.error = err.error?.message || 'No se pudieron cargar las ubicaciones con inventario.';
      }
    });
  }

  private cargarPeriodosGeneral(): void {
    const token = ++this.genPeriodosToken;
    this.genPeriodosCargando = true;
    this.service.periodosInventario('general').subscribe({
      next: resp => {
        if (token !== this.genPeriodosToken) return;
        this.genPeriodosCargando = false;
        const lista = [...(resp.data ?? [])].slice(0, 5);
        this.genPeriodos = lista.map(valor => ({ valor, etiqueta: this.nombrePeriodo(valor) }));
        this.genPeriodo = lista[0] ?? '';
        this.ajustarFechas();
        if (!this.genPeriodo) {
          this.genUbicaciones = [];
          this.limpiarGeneral();
          return;
        }
        this.cargarUbicacionesGeneral();
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.genPeriodosToken) return;
        this.genPeriodosCargando = false;
        this.genPeriodos = [];
        this.genPeriodo = '';
        this.genUbicaciones = [];
        this.limpiarGeneral();
        this.genError = err.error?.message || 'No se pudieron cargar los periodos inventariados.';
        this.genConsultado = true;
      }
    });
  }

  private cargarUbicacionesGeneral(): void {
    if (!this.genPeriodo) {
      this.genUbicacionesToken++;
      this.genUbicaciones = [];
      return;
    }
    const token = ++this.genUbicacionesToken;
    const periodo = this.genPeriodo;
    this.service.ubicacionesInventario(periodo, 'general').subscribe({
      next: resp => {
        if (token !== this.genUbicacionesToken || periodo !== this.genPeriodo) return;
        this.genUbicaciones = resp.data ?? [];
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.genUbicacionesToken || periodo !== this.genPeriodo) return;
        this.genUbicaciones = [];
        this.genError = err.error?.message || 'No se pudieron cargar las ubicaciones con inventario.';
      }
    });
  }

  private ajustarFechas(): void {
    if (!this.genPeriodo) return;
    const fecha = this.fechaDelPeriodo(this.genPeriodo);
    (['baja', 'entrega'] as TipoMovimiento[]).forEach(tipo => {
      if (!this.movForm[tipo].fecha.startsWith(this.genPeriodo)) this.movForm[tipo].fecha = fecha;
    });
  }

  private fechaDelPeriodo(periodo: string): string {
    const hoy = new Date();
    const actual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    return actual.startsWith(periodo) ? actual : `${periodo}-01`;
  }

  private cargarMovimientos(sucursalId: number, sedeId: number | null, periodo: string): void {
    this.movCargando = true;
    this.movError = '';
    this.service.movimientos(sucursalId, sedeId, periodo).subscribe({
      next: resp => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.movCargando = false;
        this.movimientos = resp.data ?? [];
        this.armarFilasGrid();
      },
      error: (err: HttpErrorResponse) => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.movCargando = false;
        this.movimientos = [];
        this.armarFilasGrid();
        this.movError = err.error?.message || 'No se pudo consultar la trazabilidad.';
      }
    });
  }

  private limpiarUnidadesMovimiento(): void {
    this.movForm.baja.unidadId = null;
    this.movForm.entrega.unidadId = null;
  }

  private limpiarGeneral(): void {
    this.genFilas = [];
    this.genFilasGrid = [];
    this.movimientos = [];
    this.genConsultado = false;
    this.genAbiertaId = null;
    this.detalleVisible = false;
    this.detallePrendaId = null;
    this.genError = '';
    this.movError = '';
    this.genCargando = false;
    this.movCargando = false;
    this.modalVisible = false;
  }

  private limpiar(): void {
    this.filas = [];
    this.graficaFijo = null;
    this.graficaFaltante = null;
    this.graficaDona = null;
    this.resumen = null;
    this.consultado = false;
    this.consultaGeneral = false;
    this.error = '';
    this.cerrarComparar();
  }
}

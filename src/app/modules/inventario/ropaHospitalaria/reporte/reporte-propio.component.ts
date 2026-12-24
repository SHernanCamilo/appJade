import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DropdownModule } from 'primeng/dropdown';
import { ChartModule } from 'primeng/chart';
import { TabViewModule } from 'primeng/tabview';
import { DialogModule } from 'primeng/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { PermissionService } from '../../../../core/services/permission.service';
import * as XLSX from 'xlsx';
import {
  FilaInventarioGeneral,
  FilaReportePropio,
  RopaEmpresa,
  RopaInventarioService,
  RopaMovimientoFila,
  RopaPrendaOpcion,
  RopaUnidadOpcion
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

@Component({
  selector: 'app-reporte-propio',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DropdownModule, ChartModule, TabViewModule, DialogModule],
  templateUrl: './reporte-propio.component.html',
  styleUrls: ['./reporte-propio.component.css', '../shared/ropa-page-header.css']
})
export class ReportePropioComponent implements OnInit {
  private readonly service = inject(RopaInventarioService);
  private readonly permisos = inject(PermissionService);

  unidades: RopaUnidadOpcion[] = [];
  empresas: RopaEmpresa[] = [];
  debeElegirEmpresa = true;
  empresaId: number | null = null;
  sucursalId: number | null = null;
  sedeId: number | null = null;
  unidadId: number | null = null;
  periodo = '';
  busqueda = '';
  filas: FilaReportePropio[] = [];
  abierta: number | null = null;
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
  genEmpresaId: number | null = null;
  genSucursalId: number | null = null;
  genSedeId: number | null = null;
  genPeriodo = '';
  genPeriodos: Array<{ valor: string; etiqueta: string }> = [];
  periodosCargando = false;
  private periodosToken = 0;
  genBusqueda = '';
  genFilas: FilaInventarioGeneral[] = [];
  genAbierta: number | null = null;
  detalleVisible = false;
  detallePrendaId: number | null = null;
  genCargando = false;
  genConsultado = false;
  genError = '';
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
    const hoy = new Date();
    this.periodo = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    this.service.empresas().subscribe({
      next: resp => {
        this.empresas = resp.data ?? [];
        this.debeElegirEmpresa = resp.debe_elegir;
        if (!this.debeElegirEmpresa && this.empresas.length === 1) {
          this.empresaId = this.empresas[0].id;
          this.genEmpresaId = this.empresas[0].id;
        }
      },
      error: () => { this.error = 'No se pudieron cargar las empresas.'; }
    });
    this.service.prendas().subscribe({
      next: resp => { this.prendas = resp.data ?? []; },
      error: () => { this.prendasError = 'No se pudieron cargar las prendas.'; }
    });
    this.service.unidades().subscribe({
      next: resp => { this.unidades = resp.data ?? []; },
      error: () => { this.error = 'No se pudieron cargar las sedes.'; }
    });
  }

  get sucursales(): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (this.empresaId !== null && Number(unidad.empresa_id) !== Number(this.empresaId)) continue;
      if (unidad.sucursal_id && unidad.sucursal_nombre) {
        mapa.set(unidad.sucursal_id, unidad.sucursal_nombre);
      }
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  get sedes(): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (this.sucursalId && unidad.sucursal_id !== this.sucursalId) continue;
      if (unidad.sede_id && unidad.sede_nombre) mapa.set(unidad.sede_id, unidad.sede_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  get unidadesSede(): Array<{ id: number; etiqueta: string }> {
    return this.unidades
      .filter(unidad => {
        if (this.sucursalId && unidad.sucursal_id !== this.sucursalId) return false;
        if (this.sedes.length === 0) return true;
        return unidad.sede_id === this.sedeId;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map(unidad => ({ id: unidad.id, etiqueta: `${unidad.codigo} — ${unidad.nombre}` }));
  }

  get filasVisibles(): FilaReportePropio[] {
    const texto = this.busqueda.trim().toLowerCase();
    if (!texto) return this.filas;
    return this.filas.filter(fila => {
      const campos = [fila.periodo, fila.sucursal, fila.sede, fila.unidad, fila.prenda, fila.faltante];
      return campos.some(campo => (campo ?? '').toLowerCase().includes(texto));
    });
  }

  alElegirEmpresa(id: number | null): void {
    this.empresaId = id;
    this.sucursalId = null;
    this.sedeId = null;
    this.unidadId = null;
    this.limpiar();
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
    this.abierta = null;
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
      this.periodoComparar = this.mesAnterior(this.periodo);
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

  alternar(indice: number): void {
    this.abierta = this.abierta === indice ? null : indice;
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

  private mesAnterior(periodo: string): string {
    const [anio, mes] = periodo.split('-').map(Number);
    if (!anio || !mes) return periodo;
    const fecha = new Date(anio, mes - 2, 1);
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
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

  alCambiarPestana(indice: number): void {
    this.pestana = indice;
    if (indice === 1 && this.puedeInventarioGeneral) this.consultarGeneral();
  }

  get genSucursales(): Opcion[] {
    return this.opcionesSucursal(this.genEmpresaId);
  }

  get genSedes(): Opcion[] {
    return this.opcionesSede(this.genSucursalId);
  }

  get genUnidades(): Array<{ id: number; etiqueta: string }> {
    return this.unidades
      .filter(unidad => this.unidadEnUbicacion(unidad, this.genSucursalId, this.genSedeId, this.genSedes.length))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map(unidad => ({ id: unidad.id, etiqueta: `${unidad.codigo} — ${unidad.nombre}` }));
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
    const texto = this.genBusqueda.trim().toLowerCase();
    if (!texto) return this.genFilas;
    return this.genFilas.filter(fila => {
      const campos = [fila.prenda, fila.ubicacion, ...fila.detalle.map(detalle => detalle.unidad)];
      return campos.some(campo => (campo ?? '').toLowerCase().includes(texto));
    });
  }

  get genUbicacion(): string {
    const fila = this.genFilas[0];
    if (!fila) return '';
    return `${fila.ubicacion_tipo === 'sede' ? 'Sede' : 'Sucursal'} ${fila.ubicacion}`;
  }

  alElegirGenEmpresa(id: number | null): void {
    this.genEmpresaId = id;
    this.genSucursalId = null;
    this.genSedeId = null;
    this.limpiarUnidadesMovimiento();
    this.cargarPeriodos();
  }

  alElegirGenSucursal(id: number | null): void {
    this.genSucursalId = id;
    this.genSedeId = null;
    this.limpiarUnidadesMovimiento();
    this.cargarPeriodos();
  }

  alElegirGenSede(id: number | null): void {
    this.genSedeId = id;
    this.limpiarUnidadesMovimiento();
    this.cargarPeriodos();
  }

  alElegirGenPeriodo(valor: string | null): void {
    this.genPeriodo = valor ?? '';
    this.ajustarFechas();
    this.consultarGeneral();
  }

  alternarGeneral(indice: number): void {
    this.genAbierta = this.genAbierta === indice ? null : indice;
  }

  listaMovimientos(tipo: TipoMovimiento): RopaMovimientoFila[] {
    return this.movimientos.filter(fila => fila.tipo === tipo);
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
    this.genAbierta = null;
    this.service.inventarioGeneral(sucursalId, sedeId, periodo).subscribe({
      next: resp => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.genCargando = false;
        this.genConsultado = true;
        this.genFilas = resp.data ?? [];
      },
      error: (err: HttpErrorResponse) => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.genCargando = false;
        this.genConsultado = true;
        this.genFilas = [];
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
    if (!this.puedeMovimientos) return;
    const accion = fila.tipo === 'baja' ? 'baja' : 'entrega';
    if (!confirm(`¿Quitar la ${accion} de ${fila.cantidad} ${fila.prenda} en ${fila.unidad}?`)) return;
    this.movError = '';
    this.service.quitarMovimiento(fila.id).subscribe({
      next: () => {
        this.movimientos = this.movimientos.filter(item => item.id !== fila.id);
      },
      error: (err: HttpErrorResponse) => {
        this.movError = err.error?.message || 'No se pudo quitar el registro.';
      }
    });
  }

  private formMovimientoVacio(): FormMovimiento {
    return { prendaId: null, unidadId: null, cantidad: null, fecha: '', nota: '', error: '' };
  }

  private opcionesSucursal(empresaId: number | null): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (empresaId !== null && Number(unidad.empresa_id) !== Number(empresaId)) continue;
      if (unidad.sucursal_id && unidad.sucursal_nombre) mapa.set(unidad.sucursal_id, unidad.sucursal_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  private opcionesSede(sucursalId: number | null): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (sucursalId && unidad.sucursal_id !== sucursalId) continue;
      if (unidad.sede_id && unidad.sede_nombre) mapa.set(unidad.sede_id, unidad.sede_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  private unidadEnUbicacion(unidad: RopaUnidadOpcion, sucursalId: number | null, sedeId: number | null, sedes: number): boolean {
    if (sucursalId && unidad.sucursal_id !== sucursalId) return false;
    if (sedes === 0) return true;
    return unidad.sede_id === sedeId;
  }

  private cargarPeriodos(): void {
    if (this.genSucursalId === null || (this.genSedes.length > 0 && this.genSedeId === null)) {
      this.periodosToken++;
      this.periodosCargando = false;
      this.genPeriodos = [];
      this.genPeriodo = '';
      this.limpiarGeneral();
      return;
    }
    const token = ++this.periodosToken;
    const sucursalId = this.genSucursalId;
    const sedeId = this.genSedes.length > 0 ? this.genSedeId : null;
    this.periodosCargando = true;
    this.service.periodosInventario(sucursalId, sedeId).subscribe({
      next: resp => {
        if (token !== this.periodosToken) return;
        this.periodosCargando = false;
        const lista = resp.data ?? [];
        this.genPeriodos = lista.map(valor => ({ valor, etiqueta: this.nombrePeriodo(valor) }));
        if (!lista.includes(this.genPeriodo)) {
          this.genPeriodo = resp.primero && lista.includes(resp.primero) ? resp.primero : (lista[0] ?? '');
        }
        this.ajustarFechas();
        if (!this.genPeriodo) {
          this.limpiarGeneral();
          return;
        }
        this.consultarGeneral();
      },
      error: (err: HttpErrorResponse) => {
        if (token !== this.periodosToken) return;
        this.periodosCargando = false;
        this.genPeriodos = [];
        this.genPeriodo = '';
        this.limpiarGeneral();
        this.genError = err.error?.message || 'No se pudieron cargar los periodos inventariados.';
        this.genConsultado = true;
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
      },
      error: (err: HttpErrorResponse) => {
        if (sucursalId !== this.genSucursalId || periodo !== this.genPeriodo) return;
        this.movCargando = false;
        this.movimientos = [];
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
    this.movimientos = [];
    this.genConsultado = false;
    this.genAbierta = null;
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
    this.abierta = null;
    this.error = '';
    this.cerrarComparar();
  }
}

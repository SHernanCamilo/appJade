import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { ChartModule } from 'primeng/chart';

import { environment } from '../../../../../environments/environment';
import { IndicadorKpi } from '../../models/cuadro-turnos.models';
import { CuadroKpisComponent } from '../../cuadro-ui/cuadro-kpis/cuadro-kpis.component';
import { iniciales } from '../../utils/franja-turno.util';

interface PersonaResumen {
  id: number;
  nombre: string;
  documento: string | null;
  cargo: string | null;
  dias_trabajados: number;
  descansos: number;
  normales: number;
  nocturnas: number;
  festivas: number;
  festivas_nocturnas: number;
  total: number;
  horas_recargo: number;
  horas_extra: number;
  excede_mes: boolean;
  semanas_exceso: { semana: string; horas: number }[];
}

interface ResumenHoras {
  cuadro: { id: number; estado: string } | null;
  periodo: { anio: number; mes: number };
  jornada: { horas_max_semana: number; horas_max_mes: number | null } | null;
  tarifas: { nocturno: number; dominical: number; origen: 'configurados' | 'legales' };
  resumen: { personas: number; horas_totales: number; horas_recargo: number; horas_extra: number; dias_sin_cobertura: number; dias_habiles: number; con_exceso: number };
  distribucion: { normales: number; nocturnas: number; festivas: number; festivas_nocturnas: number };
  cobertura: { fecha: string; dia: number; letra: string; personas: number; no_habil: boolean }[];
  personas: PersonaResumen[];
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Resumen de horas de una unidad funcional por mes: totales por categoria,
 * horas con recargo estimadas, posibles horas extra y cobertura diaria.
 */
@Component({
  selector: 'app-resumen-horas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, RouterLink, FormsModule, DropdownModule, TableModule, TooltipModule, ChartModule, CuadroKpisComponent],
  templateUrl: './resumen-horas.component.html',
  styleUrl: './resumen-horas.component.css'
})
export class ResumenHorasComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.URL_SERVICIOS}/turnos`;

  readonly unidades = signal<any[]>([]);
  readonly unidadId = signal<number | null>(null);
  readonly anio = signal(new Date().getFullYear());
  readonly mes = signal(new Date().getMonth() + 1);

  readonly data = signal<ResumenHoras | null>(null);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly cargandoUnidades = signal(true);

  readonly etiquetaMes = computed(() => `${MESES[this.mes() - 1]} ${this.anio()}`);

  /** Unidades agrupadas por sucursal para el desplegable. */
  readonly opcionesUnidad = computed(() => {
    const grupos = new Map<string, { label: string; items: { label: string; value: number }[] }>();
    for (const u of this.unidades()) {
      const suc = u.sucursal?.nombre ?? u.empresa?.nombre ?? 'Sin sucursal';
      const g: { label: string; items: { label: string; value: number }[] } = grupos.get(suc) ?? { label: suc, items: [] };
      g.items.push({ label: u.nombre, value: u.id });
      grupos.set(suc, g);
    }
    return [...grupos.values()].sort((a, b) => a.label.localeCompare(b.label));
  });

  readonly unidadActual = computed(() => this.unidades().find(u => u.id === this.unidadId()) ?? null);
  readonly hayDatos = computed(() => !!this.data()?.cuadro && (this.data()?.personas.length ?? 0) > 0);

  readonly kpis = computed<IndicadorKpi[]>(() => {
    const d = this.data();
    if (!d || !this.hayDatos()) return [];
    const r = d.resumen;
    return [
      { icono: 'bi bi-people', etiqueta: 'Personas', valor: String(r.personas), detalle: this.unidadActual()?.nombre, tono: 'info' },
      { icono: 'bi bi-clock-history', etiqueta: 'Horas programadas', valor: this.h(r.horas_totales), detalle: 'Total del mes', tono: 'neutro' },
      { icono: 'bi bi-percent', etiqueta: 'Horas con recargo', valor: this.h(r.horas_recargo), detalle: 'Estimación equivalente', tono: 'aviso' },
      {
        icono: 'bi bi-plus-circle', etiqueta: 'Posibles extras', valor: this.h(r.horas_extra),
        detalle: r.con_exceso ? `${r.con_exceso} persona(s) sobre la jornada` : 'Sin excesos', tono: r.horas_extra ? 'alerta' : 'ok'
      },
      {
        icono: 'bi bi-calendar-check', etiqueta: 'Días sin cobertura', valor: String(r.dias_sin_cobertura),
        detalle: `de ${r.dias_habiles} días hábiles`, tono: r.dias_sin_cobertura ? 'aviso' : 'ok'
      }
    ];
  });

  // ───── Graficas ─────
  readonly donaDatos = computed(() => {
    const d = this.data()?.distribucion;
    return {
      labels: ['Normales', 'Nocturnas', 'Festivas', 'Festivas nocturnas'],
      datasets: [{
        data: d ? [d.normales, d.nocturnas, d.festivas, d.festivas_nocturnas] : [],
        backgroundColor: ['#6366f1', '#312e81', '#f59e0b', '#dc2626'],
        borderWidth: 2, borderColor: '#fff'
      }]
    };
  });
  readonly donaOpciones = {
    maintainAspectRatio: false, cutout: '62%',
    plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } }
  };

  readonly coberturaDatos = computed(() => {
    const c = this.data()?.cobertura ?? [];
    return {
      labels: c.map(x => x.dia),
      datasets: [{
        label: 'Personas',
        data: c.map(x => x.personas),
        backgroundColor: c.map(x => (x.personas === 0 && !x.no_habil ? '#fca5a5' : x.no_habil ? '#fcd34d' : '#818cf8')),
        borderRadius: 4
      }]
    };
  });
  readonly coberturaOpciones = {
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } }
  };

  ngOnInit(): void {
    this.http.get<any>(`${this.api}/unidades-funcionales/del-usuario`).subscribe({
      next: r => {
        const lista: any[] = r.data ?? [];
        this.unidades.set(lista);
        this.cargandoUnidades.set(false);
        const guardada = Number(localStorage.getItem('cuadro_turnos_unidad'));
        const inicial = lista.find(u => u.id === guardada) ?? lista[0];
        if (inicial) this.cambiarUnidad(inicial.id);
      },
      error: () => { this.cargandoUnidades.set(false); this.error.set('No se pudieron cargar tus unidades funcionales.'); }
    });
  }

  cambiarUnidad(id: number | null): void {
    this.unidadId.set(id);
    if (id) localStorage.setItem('cuadro_turnos_unidad', String(id));
    this.cargar();
  }

  mover(delta: number): void {
    const f = new Date(this.anio(), this.mes() - 1 + delta, 1);
    this.anio.set(f.getFullYear());
    this.mes.set(f.getMonth() + 1);
    this.cargar();
  }

  irHoy(): void {
    const hoy = new Date();
    this.anio.set(hoy.getFullYear());
    this.mes.set(hoy.getMonth() + 1);
    this.cargar();
  }

  cargar(): void {
    const id = this.unidadId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    this.http.get<{ data: ResumenHoras }>(`${this.api}/reportes/resumen-horas`, {
      params: { id_unidad: id, anio: this.anio(), mes: this.mes() }
    }).subscribe({
      next: r => { this.data.set(r.data); this.cargando.set(false); },
      error: err => {
        this.cargando.set(false);
        this.data.set(null);
        this.error.set(err?.error?.message || 'No se pudo cargar el reporte.');
      }
    });
  }

  iniciales(n: string): string { return iniciales(n); }

  alerta(p: PersonaResumen): string {
    const semanas = p.semanas_exceso.map(s => `semana del ${s.semana} (${s.horas} h)`).join(', ');
    return `Supera la jornada semanal en: ${semanas}`;
  }

  /** Totales para el pie de la tabla. */
  readonly totales = computed(() => {
    const p = this.data()?.personas ?? [];
    const suma = (k: keyof PersonaResumen) => p.reduce((a, x) => a + Number(x[k] as number), 0);
    return {
      dias: suma('dias_trabajados'), normales: suma('normales'), nocturnas: suma('nocturnas'),
      festivas: suma('festivas'), festivas_nocturnas: suma('festivas_nocturnas'),
      total: suma('total'), recargo: suma('horas_recargo'), extra: suma('horas_extra')
    };
  });

  private h(n: number): string {
    return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + ' h';
  }

  // ───── Exportacion a Excel ─────
  async exportar(): Promise<void> {
    const d = this.data();
    if (!d || !this.hayDatos()) return;

    const ExcelJS = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Resumen de horas');

    ws.addRow([`Resumen de horas · ${this.unidadActual()?.nombre ?? ''} · ${this.etiquetaMes()}`]).font = { bold: true, size: 14 };
    ws.addRow([`Recargo nocturno ${d.tarifas.nocturno} % · Dominical y festivo ${d.tarifas.dominical} % (${d.tarifas.origen}). Horas con recargo y posibles extras son estimaciones informativas.`]).font = { italic: true, color: { argb: 'FF6B7280' } };
    ws.addRow([]);

    const cab = ws.addRow(['Documento', 'Nombre', 'Cargo', 'Días trabajados', 'Normales', 'Nocturnas', 'Festivas', 'Festivas nocturnas', 'Total horas', 'Horas con recargo', 'Posibles extras']);
    cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cab.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }; c.alignment = { horizontal: 'center' }; });

    for (const p of d.personas) {
      ws.addRow([p.documento, p.nombre, p.cargo, p.dias_trabajados, p.normales, p.nocturnas, p.festivas, p.festivas_nocturnas, p.total, p.horas_recargo, p.horas_extra]);
    }
    const t = this.totales();
    const pie = ws.addRow(['', 'TOTAL', '', t.dias, t.normales, t.nocturnas, t.festivas, t.festivas_nocturnas, t.total, Math.round(t.recargo * 100) / 100, t.extra]);
    pie.font = { bold: true };

    ws.columns = [{ width: 16 }, { width: 36 }, { width: 28 }, ...Array.from({ length: 8 }, () => ({ width: 14 }))];

    const buffer = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Resumen_horas_${(this.unidadActual()?.codigo ?? 'unidad')}_${this.anio()}-${String(this.mes()).padStart(2, '0')}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

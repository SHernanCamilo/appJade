import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { hoyIso } from '../gp-fechas';
import {
  COLOR_ESTADO, ESTADOS, ETIQUETA_ESTADO, ETIQUETA_PRIORIDAD, ETIQUETA_PROYECTO, PRIORIDADES,
  PeriodoGp, ReportesGp, SerieGrafico
} from '../gestor-proyectos.models';
import { GpAvatarComponent } from '../ui/gp-avatar.component';
import { GpGraficoComponent } from '../ui/gp-grafico.component';
import { GpPrioridadComponent } from '../ui/gp-insignias.component';

const PERIMETRO = 2 * Math.PI * 40;

/** Analítica: flujo de trabajo, distribución por estado y desglose por proyecto y persona. */
@Component({
  selector: 'app-reportes-gestor-proyectos',
  standalone: true,
  imports: [GpAvatarComponent, GpGraficoComponent, GpPrioridadComponent],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.css'
})
export class ReportesGestorProyectosComponent {
  private readonly api = inject(GestorProyectosService);
  private readonly estado = inject(GpEstadoService);

  readonly periodos: Array<{ id: PeriodoGp; nombre: string }> = [
    { id: 'semana', nombre: '7 días' },
    { id: 'mes', nombre: '30 días' },
    { id: 'trimestre', nombre: '13 semanas' },
    { id: 'anio', nombre: '12 meses' }
  ];
  readonly indicadores: Array<{ id: keyof ReportesGp['resumen']; nombre: string; masEsMejor: boolean | null }> = [
    { id: 'creadas', nombre: 'Creadas', masEsMejor: null },
    { id: 'completadas', nombre: 'Completadas', masEsMejor: true },
    { id: 'abiertas', nombre: 'Abiertas al cierre', masEsMejor: false },
    { id: 'vencidas', nombre: 'Vencidas al cierre', masEsMejor: false }
  ];
  readonly etiquetaProyecto = ETIQUETA_PROYECTO;
  readonly prioridades = PRIORIDADES;

  readonly periodo = signal<PeriodoGp>('mes');
  readonly data = signal<ReportesGp | null>(null);
  readonly fallo = signal(false);
  readonly tabla = signal<'proyectos' | 'personas'>('proyectos');

  readonly etiquetas = computed(() => this.data()?.serie.map(t => t.etiqueta) ?? []);
  readonly series = computed<SerieGrafico[]>(() => {
    const serie = this.data()?.serie ?? [];
    return [
      { nombre: 'Abiertas', color: '#6366f1', valores: serie.map(t => t.abiertas) },
      { nombre: 'Creadas', color: '#0ea5e9', valores: serie.map(t => t.creadas) },
      { nombre: 'Completadas', color: '#10b981', valores: serie.map(t => t.completadas) },
      { nombre: 'Vencidas', color: '#ef4444', valores: serie.map(t => t.vencidas), punteada: true }
    ];
  });

  readonly total = computed(() => Object.values(this.data()?.por_estado ?? {}).reduce((a, v) => a + v, 0));
  readonly dona = computed(() => {
    const total = this.total() || 1;
    let acumulado = 0;
    return ESTADOS.map(id => {
      const valor = this.data()?.por_estado[id] ?? 0;
      const largo = (valor / total) * PERIMETRO;
      const parte = {
        id, valor, nombre: ETIQUETA_ESTADO[id], color: COLOR_ESTADO[id],
        porcentaje: Math.round((valor / total) * 100),
        trazo: `${Math.max(0, largo - 1.5)} ${PERIMETRO}`,
        desfase: -acumulado
      };
      acumulado += largo;
      return parte;
    }).filter(p => p.valor > 0);
  });
  readonly maximoPrioridad = computed(() => Math.max(1, ...Object.values(this.data()?.por_prioridad ?? {})));

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  cambiarPeriodo(periodo: PeriodoGp): void {
    this.periodo.set(periodo);
    this.cargar();
  }

  cargar(): void {
    const periodo = this.periodo();
    this.api.reportes(periodo).subscribe({
      next: data => {
        if (periodo === this.periodo()) {
          this.data.set(data);
          this.fallo.set(false);
        }
      },
      error: err => {
        this.fallo.set(!this.data());
        this.estado.error(err, 'No se pudo cargar la analítica.');
      }
    });
  }

  salud(vencidas: number, abiertas: number): { nombre: string; color: string } {
    if (!abiertas) {
      return { nombre: 'Sin pendientes', color: '#71717a' };
    }
    const parte = vencidas / abiertas;
    return parte === 0 ? { nombre: 'Al día', color: '#10b981' }
      : parte < 0.25 ? { nombre: 'Atención', color: '#f59e0b' }
        : { nombre: 'En riesgo', color: '#ef4444' };
  }

  exportar(): void {
    const data = this.data();
    if (!data) {
      return;
    }
    const filas: Array<Array<string | number>> = this.tabla() === 'proyectos'
      ? [['Código', 'Proyecto', 'Responsable', 'Estado', 'Tareas', 'Hechas', 'Abiertas', 'Vencidas', 'Avance %'],
        ...data.por_proyecto.map(p => [p.codigo, p.nombre, p.responsable ?? '', ETIQUETA_PROYECTO[p.estado], p.tareas, p.hechas, p.tareas_abiertas, p.vencidas, p.avance])]
      : [['Persona', 'Tareas', 'Hechas', 'Abiertas', 'Vencidas', 'Horas abiertas'],
        ...data.por_asignado.map(p => [p.nombre, p.total, p.hechas, p.total - p.hechas, p.vencidas, p.horas_abiertas])];

    const celda = (v: string | number) => {
      // Evita que Excel interprete como fórmula un texto escrito por un usuario.
      const texto = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
      return `"${texto.replace(/"/g, '""')}"`;
    };
    const csv = '\uFEFF' + filas.map(f => f.map(celda).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `gestor-${this.tabla()}-${hoyIso()}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  nombrePrioridad = ETIQUETA_PRIORIDAD;
}

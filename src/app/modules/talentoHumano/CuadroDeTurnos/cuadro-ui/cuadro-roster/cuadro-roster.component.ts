import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TooltipModule } from 'primeng/tooltip';

import { RosterData, RosterDia, RosterPersona, RosterTurno } from '../../models/cuadro-turnos.models';
import { etiquetaHorario, franjaDeTurno, iniciales, oscurecerHex, rangosDeTurno } from '../../utils/franja-turno.util';

export interface CeldaRoster {
  persona: RosterPersona;
  dia: RosterDia;
  turno: RosterTurno | null;
}

/**
 * Vista de equipo: una fila por persona y una columna por dia del mes.
 * Columnas de persona y de horas fijas a la izquierda; fila de cobertura diaria al pie.
 */
@Component({
  selector: 'app-cuadro-roster',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TooltipModule],
  templateUrl: './cuadro-roster.component.html',
  styleUrl: './cuadro-roster.component.css'
})
export class CuadroRosterComponent {
  readonly data = input<RosterData | null>(null);
  readonly cargando = input(false);
  /** Cuadro bloqueado por cierre: las celdas se muestran pero no se editan. */
  readonly soloLectura = input(false);
  readonly seleccion = input<{ id: number; fecha: string } | null>(null);

  readonly celdaClick = output<CeldaRoster>();
  readonly personaClick = output<RosterPersona>();

  readonly busqueda = signal('');
  readonly soloAlertas = signal(false);
  readonly hoy = this.isoHoy();

  readonly nocturnoInicio = computed(() => this.data()?.jornada.jornada_nocturna_inicio || '19:00');

  readonly personas = computed(() => {
    const todas = this.data()?.personas ?? [];
    const q = this.busqueda().trim().toLowerCase();
    return todas.filter(p =>
      (!q || p.nombre.toLowerCase().includes(q) || (p.documento ?? '').includes(q)) &&
      (!this.soloAlertas() || p.semanas_exceso.length > 0)
    );
  });

  readonly cantidadAlertas = computed(() => (this.data()?.personas ?? []).filter(p => p.semanas_exceso.length > 0).length);

  readonly columnas = computed(() => this.data()?.dias.length ?? 31);

  readonly skeletonFilas = [1, 2, 3, 4, 5];

  // ───── Presentacion de una celda ─────

  turnoDe(p: RosterPersona, d: RosterDia): RosterTurno | null {
    return p.turnos[d.fecha] ?? null;
  }

  esTrabajo(t: RosterTurno | null): boolean {
    return !!t && !t.es_descanso && t.rangos.length > 0;
  }

  franja(t: RosterTurno) {
    return franjaDeTurno(t, this.nocturnoInicio());
  }

  codigo(t: RosterTurno): string {
    return (t.plantilla?.codigo || t.plantilla?.nombre || '·').substring(0, 3).toUpperCase();
  }

  color(t: RosterTurno): string {
    return t.plantilla?.color_hex || '#6366f1';
  }

  colorOscuro(t: RosterTurno): string {
    return oscurecerHex(this.color(t), 0.22);
  }

  tooltip(p: RosterPersona, d: RosterDia, t: RosterTurno | null): string {
    const fecha = `${p.nombre} · ${d.fecha}`;
    const extra = d.nombre_festivo ? ` · Festivo: ${d.nombre_festivo}` : d.es_domingo ? ' · Domingo' : '';
    if (!t) return `${fecha}${extra} · Sin turno`;
    if (t.es_descanso) return `${fecha}${extra} · Descanso`;
    return `${fecha}${extra} · ${t.plantilla?.nombre ?? 'Turno'} · ${this.franja(t).etiqueta} · ${etiquetaHorario(rangosDeTurno(t))}`;
  }

  alertaTooltip(p: RosterPersona): string {
    return 'Supera la jornada semanal en: ' + p.semanas_exceso.map(s => `semana del ${s.semana} (${s.horas} h)`).join(', ');
  }

  esSeleccionada(p: RosterPersona, d: RosterDia): boolean {
    const s = this.seleccion();
    return !!s && s.id === p.id && s.fecha === d.fecha;
  }

  coberturaDe(d: RosterDia): number {
    return this.data()?.cobertura[d.fecha] ?? 0;
  }

  iniciales(nombre: string): string {
    return iniciales(nombre);
  }

  clic(p: RosterPersona, d: RosterDia): void {
    if (this.soloLectura()) return;
    this.celdaClick.emit({ persona: p, dia: d, turno: this.turnoDe(p, d) });
  }

  horas(valor: number): string {
    return Number.isInteger(valor) ? String(valor) : valor.toFixed(1);
  }

  private isoHoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

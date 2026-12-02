import { CommonModule } from '@angular/common';
import { MenuContextualTurnoComponent, AccionContexto } from './menu-contextual-turno/menu-contextual-turno.component';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, input, output } from '@angular/core';
import { TooltipModule } from 'primeng/tooltip';

import { DiaCalendario } from '../../models/cuadro-turnos.models';
import { etiquetaHorario, franjaDeTurno, iniciales, oscurecerHex, rangosDeTurno } from '../../utils/franja-turno.util';

/**
 * Calendario mensual (lunes a domingo) del o los empleados seleccionados.
 * Muestra festivos con su nombre, domingos y cada turno con icono de franja.
 */
@Component({
  selector: 'app-cuadro-calendario',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TooltipModule, MenuContextualTurnoComponent],
  templateUrl: './cuadro-calendario.component.html',
  styleUrl: './cuadro-calendario.component.css'
})
export class CuadroCalendarioComponent {
  readonly dias = input<DiaCalendario[]>([]);
  /** Hay al menos un empleado seleccionado (si no, no hay turnos que mostrar). */
  readonly hayEmpleados = input(false);
  readonly multiple = input(false);
  readonly soloLectura = input(false);
  readonly diaSeleccionado = input<string | null>(null);
  readonly nocturnoInicio = input('19:00');
  readonly cargando = input(false);

  readonly seleccionar = output<DiaCalendario>();
  readonly editar      = output<DiaCalendario>();
  readonly novedad     = output<DiaCalendario>();
  readonly cambio      = output<DiaCalendario>();   // acción cambio de turno desde menú contextual   // clic derecho → registrar novedad

  readonly semana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  // ── Menú contextual ──
  ctxVisible = false;
  ctxX = 0;
  ctxY = 0;
  ctxDia: DiaCalendario | null = null;

  private readonly cdr = inject(ChangeDetectorRef);
  readonly skeleton = Array.from({ length: 35 }, (_, i) => i);

  franja(turno: any) {
    return franjaDeTurno(turno, this.nocturnoInicio());
  }

  horario(turno: any): string {
    return etiquetaHorario(rangosDeTurno(turno));
  }

  color(turno: any): string {
    return turno?.plantilla?.color_hex || '#6366f1';
  }

  colorOscuro(turno: any): string {
    return oscurecerHex(this.color(turno), 0.22);
  }

  codigo(turno: any): string {
    return turno?.plantilla?.codigo || turno?.plantilla?.nombre || 'Turno';
  }

  tooltip(turno: any, nombre?: string): string {
    const base = `${turno?.plantilla?.nombre ?? 'Turno'} · ${this.franja(turno).etiqueta} · ${this.horario(turno)}`;
    return nombre ? `${nombre}: ${base}` : base;
  }

  iniciales(nombre: string): string {
    return iniciales(nombre);
  }

  tituloDia(dia: DiaCalendario): string {
    if (dia.nombreFestivo) return `Festivo: ${dia.nombreFestivo}`;
    return dia.esDomingo && dia.esDelMes ? 'Domingo (recargo dominical)' : '';
  }

  clic(dia: DiaCalendario): void {
    if (dia.esDelMes) this.seleccionar.emit(dia);
  }

  doble(dia: DiaCalendario): void {
    if (dia.esDelMes && this.hayEmpleados() && !this.soloLectura()) this.editar.emit(dia);
  }
  clicDerecho(event: MouseEvent, dia: DiaCalendario): void {
    if (!dia.esDelMes || !this.hayEmpleados() || this.soloLectura()) return;
    if (!dia.turno && !(dia.turnosEmpleados?.length)) return;
    event.preventDefault();
    this.novedad.emit(dia);
  }

  onAccionContexto(accion: AccionContexto): void {
    if (!this.ctxDia) return;
    const dia = this.ctxDia;
    this.ctxVisible = false;
    if (accion === 'editar')  this.editar.emit(dia);
    if (accion === 'novedad') this.novedad.emit(dia);
    if (accion === 'cambio')  this.cambio.emit(dia);
  }
}
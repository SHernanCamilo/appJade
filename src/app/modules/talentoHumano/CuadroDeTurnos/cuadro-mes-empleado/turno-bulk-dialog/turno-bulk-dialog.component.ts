import {
  ChangeDetectionStrategy, Component, EventEmitter,
  Input, OnChanges, Output, SimpleChanges
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { TooltipModule } from 'primeng/tooltip';
import { DialogModule } from 'primeng/dialog';

export interface DiaSeleccion {
  fecha: string;      // YYYY-MM-DD
  numero: number;
  letra: string;      // Lu/Ma/Mi/...
  esFestivo: boolean;
  esDomingo: boolean;
  tieneAsignacion: boolean;
  codigoTurno?: string;
  colorTurno?: string;
}

export interface BulkPayload {
  fechas: string[];
  idPlantilla: number | null;   // null = descanso
  esDescanso: boolean;
}

/**
 * Diálogo de asignación/eliminación masiva de turnos.
 * Permite seleccionar varios días del mes y aplicar
 * una plantilla (o marcarlos como descanso) a todos.
 */
@Component({
  selector: 'app-turno-bulk-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [CommonModule, FormsModule, DropdownModule, TooltipModule, DialogModule],
  templateUrl: './turno-bulk-dialog.component.html',
  styleUrls: ['./turno-bulk-dialog.component.css'],
})
export class TurnoBulkDialogComponent implements OnChanges {
  @Input() visible = false;
  @Input() dias: DiaSeleccion[] = [];
  @Input() plantillaOptions: { label: string; value: number; color?: string; icono?: string }[] = [];
  @Input() nombrePersona = '';
  @Input() mes = '';

  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() aplicar       = new EventEmitter<BulkPayload>();
  @Output() limpiar       = new EventEmitter<void>();

  seleccionados = new Set<string>();
  idPlantilla: number | null = null;
  esDescanso = false;

  // Filtros de selección rápida
  filtro: 'ninguno' | 'todos' | 'laborales' | 'fines' | 'festivos' = 'ninguno';

  readonly DIAS_ES = ['Do','Lu','Ma','Mi','Ju','Vi','Sa'];

  get totalSeleccionados(): number { return this.seleccionados.size; }
  get puedeAplicar(): boolean {
    return this.seleccionados.size > 0 && (this.esDescanso || this.idPlantilla !== null);
  }

  ngOnChanges(c: SimpleChanges): void {
    if (c['visible']?.currentValue === true) {
      this.seleccionados = new Set();
      this.idPlantilla   = null;
      this.esDescanso    = false;
      this.filtro        = 'ninguno';
    }
  }

  toggleDia(fecha: string): void {
    if (this.seleccionados.has(fecha)) this.seleccionados.delete(fecha);
    else                               this.seleccionados.add(fecha);
    this.filtro = 'ninguno';
  }

  aplicarFiltro(f: typeof this.filtro): void {
    this.filtro = f;
    this.seleccionados = new Set();
    for (const d of this.dias) {
      if (f === 'todos')     { this.seleccionados.add(d.fecha); }
      else if (f === 'laborales' && !d.esDomingo && !d.esFestivo && d.letra !== 'Sa') {
        this.seleccionados.add(d.fecha);
      } else if (f === 'fines' && (d.esDomingo || d.letra === 'Sa')) {
        this.seleccionados.add(d.fecha);
      } else if (f === 'festivos' && d.esFestivo) {
        this.seleccionados.add(d.fecha);
      }
    }
  }

  confirmar(): void {
    if (!this.puedeAplicar) return;
    this.aplicar.emit({
      fechas: [...this.seleccionados],
      idPlantilla: this.esDescanso ? null : this.idPlantilla,
      esDescanso: this.esDescanso,
    });
  }

  cerrar(): void {
    this.visibleChange.emit(false);
  }
}

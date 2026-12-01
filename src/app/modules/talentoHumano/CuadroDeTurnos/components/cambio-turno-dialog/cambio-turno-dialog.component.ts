import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextarea } from 'primeng/inputtextarea';
import { SelectButtonModule } from 'primeng/selectbutton';

import { CambioTurnoService, TipoCambioTurno } from '../../services/cambio-turno.service';

export interface PersonaTurno {
  id: number;
  nombre: string;
}

export interface ResultadoCambio {
  mensaje: string;
  advertencias: string[];
}

/**
 * Registra un intercambio o una cobertura de turno entre dos personas de la unidad.
 * El backend valida el estado del cuadro, la pertenencia a la unidad y los limites de jornada,
 * y deja la trazabilidad (quien, cuando, motivo, antes y despues).
 */
@Component({
  selector: 'app-cambio-turno-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DatePipe, ButtonModule, DialogModule, DropdownModule, InputTextarea, SelectButtonModule],
  templateUrl: './cambio-turno-dialog.component.html',
  styleUrl: './cambio-turno-dialog.component.css'
})
export class CambioTurnoDialogComponent {
  private readonly service = inject(CambioTurnoService);

  readonly visible = model(false);
  readonly idCuadro = input.required<number | null>();
  /** Fecha del turno en formato YYYY-MM-DD. */
  readonly fecha = input.required<string | null>();
  readonly origen = input.required<PersonaTurno | null>();
  /** Personas de la unidad entre las que se puede elegir al destino. */
  readonly personas = input.required<PersonaTurno[]>();

  readonly registrado = output<ResultadoCambio>();

  readonly tipos: { label: string; value: TipoCambioTurno; icono: string }[] = [
    { label: 'Intercambio', value: 'intercambio', icono: 'pi pi-arrow-right-arrow-left' },
    { label: 'Cobertura', value: 'cobertura', icono: 'pi pi-user-plus' }
  ];

  readonly tipo = signal<TipoCambioTurno>('intercambio');
  readonly idDestino = signal<number | null>(null);
  readonly motivo = signal('');
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);

  readonly destinos = computed(() =>
    this.personas()
      .filter(p => p.id !== this.origen()?.id)
      .map(p => ({ label: p.nombre, value: p.id }))
  );

  readonly explicacion = computed(() =>
    this.tipo() === 'intercambio'
      ? 'Las dos personas se cambian el turno de este día.'
      : 'La persona elegida cubre el turno y quien lo cede queda en descanso.'
  );

  readonly puedeGuardar = computed(() =>
    !!this.idCuadro() && !!this.fecha() && !!this.origen() && !!this.idDestino() && this.motivo().trim().length >= 5 && !this.guardando()
  );

  abrirCambio(visible: boolean): void {
    this.visible.set(visible);
    if (visible) {
      this.tipo.set('intercambio');
      this.idDestino.set(null);
      this.motivo.set('');
      this.error.set(null);
    }
  }

  guardar(): void {
    if (!this.puedeGuardar()) return;
    this.guardando.set(true);
    this.error.set(null);

    this.service.registrar({
      tipo: this.tipo(),
      id_cuadro: this.idCuadro()!,
      fecha: this.fecha()!,
      id_person_origen: this.origen()!.id,
      id_person_destino: this.idDestino()!,
      motivo: this.motivo().trim()
    }).subscribe({
      next: r => {
        this.guardando.set(false);
        this.visible.set(false);
        this.registrado.emit({ mensaje: r.message, advertencias: r.advertencias ?? [] });
      },
      error: err => {
        this.guardando.set(false);
        this.error.set(err?.error?.message || 'No se pudo registrar el cambio de turno.');
      }
    });
  }
}

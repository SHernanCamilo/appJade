import {
  ChangeDetectionStrategy, Component, computed, inject,
  input, model, output, signal, OnChanges, SimpleChanges
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextarea } from 'primeng/inputtextarea';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { TagModule } from 'primeng/tag';

import { CambioTurnoService, TipoCambioTurno } from '../../services/cambio-turno.service';
import { NovedadService, TipoNovedad, NovEdadPayload } from '../../services/novedad.service';
import { JadeConfirmService } from '../../../../../core/services/jade-confirm.service';

export interface PersonaTurno {
  id: number;
  nombre: string;
}

export interface ResultadoCambio {
  mensaje: string;
  advertencias: string[];
}

type TabActivo = 'cambio' | 'novedad';

/**
 * Diálogo con dos pestañas:
 *  1. Cambio de turno  — intercambio o cobertura entre dos personas
 *  2. Novedad          — registrar una novedad (ausencia, permiso, etc.) sobre el turno
 */
@Component({
  selector: 'app-cambio-turno-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  providers: [MessageService],
  imports: [
    CommonModule, FormsModule, DatePipe,
    ButtonModule, DialogModule, DropdownModule,
    InputTextarea, SelectButtonModule, ToastModule, TagModule
  ],
  templateUrl: './cambio-turno-dialog.component.html',
  styleUrl: './cambio-turno-dialog.component.css'
})
export class CambioTurnoDialogComponent implements OnChanges {
  private readonly cambioSvc = inject(CambioTurnoService);
  private readonly novedadSvc = inject(NovedadService);
  private readonly confirm = inject(JadeConfirmService);
  private readonly msg = inject(MessageService);

  readonly visible  = model(false);
  readonly idCuadro = input.required<number | null>();
  readonly fecha    = input.required<string | null>();
  readonly origen   = input.required<PersonaTurno | null>();
  readonly personas = input.required<PersonaTurno[]>();
  readonly idAsignacion = input<number | null>(null);

  readonly registrado = output<ResultadoCambio>();
  readonly novedadGuardada = output<void>();

  // ── Tab activo ──
  tabActivo: TabActivo = 'cambio';

  // ── Cambio de turno ──
  readonly tipos: { label: string; value: TipoCambioTurno; icono: string }[] = [
    { label: 'Intercambio', value: 'intercambio', icono: 'pi pi-arrow-right-arrow-left' },
    { label: 'Cobertura',   value: 'cobertura',   icono: 'pi pi-user-plus' }
  ];
  readonly tipo      = signal<TipoCambioTurno>('intercambio');
  readonly idDestino = signal<number | null>(null);
  readonly motivo    = signal('');
  readonly guardando = signal(false);
  readonly error     = signal<string | null>(null);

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
    !!this.idCuadro() && !!this.fecha() && !!this.origen() &&
    !!this.idDestino() && this.motivo().trim().length >= 5 && !this.guardando()
  );

  // ── Novedad ──
  tiposNovedad: TipoNovedad[] = [];
  tiposNovedadOpts: { label: string; value: number; color: string; requiereReemplazo: boolean }[] = [];
  novForm = this.emptyNovForm();
  guardandoNov = false;

  get tipoNovSel(): TipoNovedad | undefined {
    return this.tiposNovedad.find(t => t.id === this.novForm.id_novedad_tipo);
  }
  get requiereReemplazo(): boolean { return this.tipoNovSel?.requiere_reemplazo ?? false; }
  get puedeGuardarNov(): boolean {
    return !!(this.novForm.id_novedad_tipo &&
      (!this.requiereReemplazo || this.novForm.id_empleado_reemplaza));
  }

  readonly personasOpts = computed(() =>
    this.personas()
      .filter(p => p.id !== this.origen()?.id)
      .map(p => ({ label: p.nombre, value: p.id }))
  );

  constructor() {
    this.novedadSvc.getTipos().subscribe({
      next: d => {
        this.tiposNovedad = d.filter(t => t.estado);
        this.tiposNovedadOpts = this.tiposNovedad.map(t => ({
          label: t.nombre, value: t.id,
          color: t.color_hex, requiereReemplazo: t.requiere_reemplazo
        }));
      }
    });
  }

  ngOnChanges(c: SimpleChanges): void {
    if (c['visible']?.currentValue === true) this.resetAll();
  }

  private resetAll(): void {
    this.tabActivo = 'cambio';
    this.tipo.set('intercambio');
    this.idDestino.set(null);
    this.motivo.set('');
    this.error.set(null);
    this.novForm = this.emptyNovForm();
    this.guardandoNov = false;
  }

  private emptyNovForm() {
    return {
      id_novedad_tipo:       null as number | null,
      id_empleado_reemplaza: null as number | null,
      motivo:                '',
      observacion:           '',
    };
  }

  abrirCambio(visible: boolean): void {
    this.visible.set(visible);
    if (!visible) this.resetAll();
  }

  // ── Guardar cambio de turno ──
  guardar(): void {
    if (!this.puedeGuardar()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.cambioSvc.registrar({
      tipo: this.tipo(),
      id_cuadro: this.idCuadro()!,
      fecha: this.fecha()!,
      id_person_origen: this.origen()!.id,
      id_person_destino: this.idDestino()!,
      motivo: this.motivo().trim()
    }).subscribe({
      next: (r: any) => {
        this.guardando.set(false);
        if (r.requiere_consentimiento) {
          // Flujo de consentimiento: no se aplicó aún, se enviaron emails
          this.visible.set(false);
          this.registrado.emit({
            mensaje: r.message,
            advertencias: r.emails_notificados?.length
              ? [`Notificación enviada a: ${r.emails_notificados.join(", ")}`]
              : ["Uno o más empleados no tiene correo registrado."],
          });
        } else {
          this.visible.set(false);
          this.registrado.emit({ mensaje: r.message, advertencias: r.advertencias ?? [] });
        }
      },
      error: err => {
        this.guardando.set(false);
        this.error.set(err?.error?.message || 'No se pudo registrar el cambio de turno.');
      }
    });
  }

  // ── Guardar novedad ──
  async guardarNovedad(): Promise<void> {
    if (!this.puedeGuardarNov || !this.origen() || !this.idCuadro() || !this.fecha()) return;
    const tipo = this.tipoNovSel!;
    const ok = await this.confirm.pedir({
      titulo: `Registrar novedad: ${tipo.nombre}`,
      mensaje: `¿Registrar "${tipo.nombre}" para ${this.origen()!.nombre} el ${this.fecha()}?`,
      detalle: tipo.afecta_turno ? 'Esta novedad afectará el turno asignado.' : undefined,
      tono: tipo.afecta_turno ? 'warning' : 'info',
      labelAceptar: 'Registrar',
    });
    if (!ok) return;
    this.guardandoNov = true;
    const payload: NovEdadPayload = {
      id_cuadro:              this.idCuadro()!,
      id_asignacion:          this.idAsignacion() ?? null,
      id_empleado:            this.origen()!.id,
      id_novedad_tipo:        this.novForm.id_novedad_tipo!,
      id_empleado_reemplaza:  this.novForm.id_empleado_reemplaza,
      fecha_inicio:           this.fecha()!,
      fecha_fin:              this.fecha()!,
      motivo:                 this.novForm.motivo || null,
      observacion:            this.novForm.observacion || null,
    };
    this.novedadSvc.crear(payload).subscribe({
      next: () => {
        this.guardandoNov = false;
        this.msg.add({ severity: 'success', summary: 'Novedad registrada', detail: `${tipo.nombre} guardada.`, life: 4000 });
        this.visible.set(false);
        this.novedadGuardada.emit();
      },
      error: err => {
        this.guardandoNov = false;
        this.msg.add({ severity: 'error', summary: 'Error', detail: err?.error?.message || 'No se pudo guardar.' });
      }
    });
  }
}

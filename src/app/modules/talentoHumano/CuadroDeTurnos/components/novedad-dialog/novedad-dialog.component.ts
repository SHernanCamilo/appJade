import {
  ChangeDetectionStrategy, Component, EventEmitter,
  Input, OnChanges, OnInit, Output, SimpleChanges
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { TooltipModule } from 'primeng/tooltip';
import { CalendarModule } from 'primeng/calendar';
import { NovedadService, NovEdadPayload, TipoNovedad } from '../../services/novedad.service';
import { JadeConfirmService } from '../../../../../core/services/jade-confirm.service';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';

export interface NovDiaContext {
  idCuadro: number;
  idAsignacion?: number | null;
  idEmpleado: number;
  nombreEmpleado: string;
  fecha: string;        // YYYY-MM-DD
  tieneAsignacion: boolean;
}

/** Nombres de los meses en español. */
const MESES_ES = ['enero','febrero','marzo','abril','mayo','junio',
                  'julio','agosto','septiembre','octubre','noviembre','diciembre'];

@Component({
  selector: 'app-novedad-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [CommonModule, FormsModule, DatePipe, DialogModule, DropdownModule,
            TooltipModule, CalendarModule, ToastModule],
  providers: [MessageService],
  templateUrl: './novedad-dialog.component.html',
  styleUrls: ['./novedad-dialog.component.css'],
})
export class NovedadDialogComponent implements OnInit, OnChanges {
  @Input() visible = false;
  @Input() ctx: NovDiaContext | null = null;
  @Input() personas: { label: string; value: number }[] = [];

  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() guardado      = new EventEmitter<void>();

  tipos: TipoNovedad[] = [];
  tiposOptions: { label: string; value: number; color: string; requiereReemplazo: boolean }[] = [];

  form = {
    id_novedad_tipo: null as number | null,
    id_empleado_reemplaza: null as number | null,
    fecha_inicio: null as Date | null,
    fecha_fin: null as Date | null,
    motivo: '',
    observacion: '',
  };

  get tipoSel(): TipoNovedad | undefined {
    return this.tipos.find(t => t.id === this.form.id_novedad_tipo);
  }
  get requiereReemplazo(): boolean { return this.tipoSel?.requiere_reemplazo ?? false; }
  get puedeGuardar(): boolean {
    return !!(this.form.id_novedad_tipo && this.form.fecha_inicio && this.form.fecha_fin &&
      (!this.requiereReemplazo || this.form.id_empleado_reemplaza));
  }

  /** Fecha del contexto en formato legible: "miércoles 10 de diciembre de 2026". */
  get fechaFormateada(): string {
    if (!this.ctx?.fecha) return '';
    const d = new Date(this.ctx.fecha + 'T00:00:00');
    const dias = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
    return `${dias[d.getDay()]} ${d.getDate()} de ${MESES_ES[d.getMonth()]} de ${d.getFullYear()}`;
  }

  /** Iniciales del empleado para el avatar circular. */
  get iniciales(): string {
    if (!this.ctx?.nombreEmpleado) return '';
    return this.ctx.nombreEmpleado
      .split(' ')
      .slice(0, 2)
      .map(n => n.charAt(0).toUpperCase())
      .join('');
  }

  /** Fecha inicio en formato YYYY-MM-DD para input[type=date]. */
  get fechaInicioStr(): string {
    return this.form.fecha_inicio ? this.toYmd(this.form.fecha_inicio) : '';
  }

  /** Fecha fin en formato YYYY-MM-DD para input[type=date]. */
  get fechaFinStr(): string {
    return this.form.fecha_fin ? this.toYmd(this.form.fecha_fin) : '';
  }

  /** Fecha mínima permitida (hoy - 6 meses). */
  get fechaMinStr(): string {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    return this.toYmd(d);
  }

  /** Fecha máxima permitida (hoy + 1 año). */
  get fechaMaxStr(): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return this.toYmd(d);
  }

  onFechaInicioChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.form.fecha_inicio = val ? new Date(val + 'T00:00:00') : null;
  }

  onFechaFinChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.form.fecha_fin = val ? new Date(val + 'T00:00:00') : null;
  }

  guardando = false;

  constructor(
    private svc: NovedadService,
    private confirm: JadeConfirmService,
    private msg: MessageService,
  ) {}

  ngOnInit(): void { this.cargarTipos(); }

  ngOnChanges(c: SimpleChanges): void {
    if (c['visible']?.currentValue === true && this.ctx) {
      this.resetForm();
    }
  }

  cargarTipos(): void {
    this.svc.getTipos().subscribe({
      next: (data) => {
        this.tipos = data.filter(t => t.estado);
        this.tiposOptions = data
          .filter(t => t.estado)
          .map(t => ({ label: t.nombre, value: t.id, color: t.color_hex, requiereReemplazo: t.requiere_reemplazo }));
      },
      error: () => {}
    });
  }

  resetForm(): void {
    const fecha = this.ctx?.fecha ? new Date(this.ctx.fecha + 'T00:00:00') : null;
    this.form = {
      id_novedad_tipo: null,
      id_empleado_reemplaza: null,
      fecha_inicio: fecha,
      fecha_fin: fecha,
      motivo: '',
      observacion: '',
    };
  }

  async guardar(): Promise<void> {
    if (!this.ctx || !this.puedeGuardar) return;

    const tipo = this.tipoSel!;
    const ok = await this.confirm.pedir({
      titulo: `Registrar novedad: ${tipo.nombre}`,
      mensaje: `¿Registrar la novedad "${tipo.nombre}" para ${this.ctx.nombreEmpleado} el ${this.ctx.fecha}?`,
      detalle: tipo.afecta_turno ? 'Esta novedad afectará el turno asignado.' : undefined,
      tono: tipo.afecta_turno ? 'warning' : 'info',
      labelAceptar: 'Registrar',
    });
    if (!ok) return;

    this.guardando = true;
    const payload: NovEdadPayload = {
      id_cuadro:              this.ctx.idCuadro,
      id_asignacion:          this.ctx.idAsignacion ?? null,
      id_empleado:            this.ctx.idEmpleado,
      id_novedad_tipo:        this.form.id_novedad_tipo!,
      id_empleado_reemplaza:  this.form.id_empleado_reemplaza,
      fecha_inicio:           this.toYmd(this.form.fecha_inicio),
      fecha_fin:              this.toYmd(this.form.fecha_fin),
      motivo:                 this.form.motivo || null,
      observacion:            this.form.observacion || null,
    };

    this.svc.crear(payload).subscribe({
      next: () => {
        this.guardando = false;
        this.msg.add({ severity: 'success', summary: 'Novedad registrada', detail: `${tipo.nombre} guardada correctamente.`, life: 4000 });
        this.guardado.emit();
        this.cerrar();
      },
      error: (e) => {
        this.guardando = false;
        this.msg.add({ severity: 'error', summary: 'Error', detail: e?.error?.message || 'No se pudo guardar la novedad.' });
      }
    });
  }

  cerrar(): void { this.visibleChange.emit(false); }

  private toYmd(d: Date | null): string {
    if (!d) return '';
    return d.toISOString().substring(0, 10);
  }
}

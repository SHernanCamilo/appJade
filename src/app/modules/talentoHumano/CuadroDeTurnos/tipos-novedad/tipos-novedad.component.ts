import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { InputSwitchModule } from 'primeng/inputswitch';
import { TooltipModule } from 'primeng/tooltip';
import { CheckboxModule } from 'primeng/checkbox';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageService, ConfirmationService } from 'primeng/api';
import { NovedadService, TipoNovedad } from '../services/novedad.service';

@Component({
  selector: 'app-tipos-novedad',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    ButtonModule, DialogModule, InputTextModule,
    InputSwitchModule, TooltipModule, CheckboxModule,
    ToastModule, ConfirmDialogModule,
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './tipos-novedad.component.html',
  styleUrls: ['./tipos-novedad.component.css'],
})
export class TiposNovedadComponent implements OnChanges {
  @Input() idEmpresa: number | null = null;

  tipos: TipoNovedad[] = [];
  loading = false;
  showDialog = false;
  editando: TipoNovedad | null = null;
  isSaving = false;

  form = this.emptyForm();

  readonly COLORES = [
    '#E74C3C','#E67E22','#F39C12','#27AE60',
    '#3498DB','#9B59B6','#1ABC9C','#95A5A6',
  ];

  constructor(
    private svc: NovedadService,
    private msg: MessageService,
    private confirm: ConfirmationService,
  ) {}

  ngOnChanges(c: SimpleChanges): void {
    if (c['idEmpresa']) this.cargar();
  }

  cargar(): void {
    this.loading = true;
    this.svc.getTipos().subscribe({
      next: d => { this.tipos = d; this.loading = false; },
      error: () => this.loading = false,
    });
  }

  abrir(tipo?: TipoNovedad): void {
    this.editando = tipo ?? null;
    this.form = tipo ? { ...tipo } : this.emptyForm();
    this.showDialog = true;
  }

  guardar(): void {
    if (!this.form.codigo?.trim() || !this.form.nombre?.trim()) {
      this.msg.add({ severity: 'warn', summary: 'Datos incompletos', detail: 'Código y nombre son obligatorios.' });
      return;
    }
    this.isSaving = true;
    const payload: Partial<TipoNovedad> = {
      codigo:              this.form.codigo!.toUpperCase().trim(),
      nombre:              this.form.nombre!.trim(),
      descripcion:         this.form.descripcion?.trim() || null,
      afecta_turno:        this.form.afecta_turno ?? true,
      requiere_reemplazo:  this.form.requiere_reemplazo ?? false,
      requiere_aprobacion: this.form.requiere_aprobacion ?? true,
      color_hex:           this.form.color_hex ?? '#3498DB',
      estado:              this.form.estado ?? true,
    };

    const obs = this.editando
      ? this.svc.actualizarTipo(this.editando.id, payload)
      : this.svc.crearTipo(payload);

    obs.subscribe({
      next: () => {
        this.isSaving = false;
        this.showDialog = false;
        this.msg.add({
          severity: 'success',
          summary: this.editando ? 'Tipo actualizado' : 'Tipo creado',
          detail: `"${payload.nombre}" guardado correctamente.`,
          life: 4000,
        });
        this.cargar();
      },
      error: err => {
        this.isSaving = false;
        this.msg.add({
          severity: 'error',
          summary: 'Error',
          detail: err?.error?.message || 'No se pudo guardar el tipo de novedad.',
        });
      },
    });
  }

  get tiposActivos(): TipoNovedad[]   { return this.tipos.filter(t =>  t.estado); }
  get tiposInactivos(): TipoNovedad[] { return this.tipos.filter(t => !t.estado); }

  private emptyForm(): Partial<TipoNovedad> {
    return {
      codigo: '',
      nombre: '',
      descripcion: '',
      afecta_turno: true,
      requiere_reemplazo: false,
      requiere_aprobacion: true,
      color_hex: '#3498DB',
      estado: true,
    };
  }
}

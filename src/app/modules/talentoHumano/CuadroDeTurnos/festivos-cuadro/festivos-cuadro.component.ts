import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { DropdownModule } from 'primeng/dropdown';
import { CheckboxModule } from 'primeng/checkbox';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { TagModule } from 'primeng/tag';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService, MessageService } from 'primeng/api';

import { BaseRegla, FestivoItem, FestivoRegla, FestivoService } from '../services/festivo.service';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

@Component({
  selector: 'app-festivos-cuadro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, DatePipe,
    ButtonModule, DialogModule, InputTextModule, InputNumberModule, DropdownModule, CheckboxModule,
    ToastModule, TooltipModule, TagModule, ConfirmDialogModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './festivos-cuadro.component.html',
  styleUrl: './festivos-cuadro.component.css'
})
export class FestivosCuadroComponent implements OnInit {
  private readonly service = inject(FestivoService);
  private readonly message = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly meses = MESES.map((label, i) => ({ label, value: i + 1 }));
  readonly bases: { label: string; value: BaseRegla }[] = [
    { label: 'Fecha fija (mes y día)', value: 'fecha' },
    { label: 'Relativa a Semana Santa', value: 'pascua' }
  ];

  readonly anio = signal(new Date().getFullYear());
  readonly festivos = signal<FestivoItem[]>([]);
  readonly reglas = signal<FestivoRegla[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);

  readonly activos = computed(() => this.festivos().filter(f => f.estado).length);

  // Diálogo de festivo manual
  readonly dialogFestivo = signal(false);
  festivoForm = this.festivoVacio();
  festivoEditandoId: number | null = null;

  // Diálogo de regla
  readonly dialogRegla = signal(false);
  reglaForm: FestivoRegla = this.reglaVacia();

  ngOnInit(): void {
    this.cargarFestivos();
    this.cargarReglas();
  }

  // ───────── Festivos del año ─────────

  cambiarAnio(delta: number): void {
    this.anio.update(a => a + delta);
    this.cargarFestivos();
  }

  cargarFestivos(): void {
    this.cargando.set(true);
    this.service.listar(this.anio()).subscribe({
      next: lista => { this.festivos.set(lista); this.cargando.set(false); },
      error: () => { this.cargando.set(false); this.toast('error', 'No se pudieron cargar los festivos'); }
    });
  }

  generarAnio(): void {
    this.guardando.set(true);
    this.service.generar(this.anio()).subscribe({
      next: r => {
        this.guardando.set(false);
        this.toast('success', r.message);
        this.cargarFestivos();
      },
      error: err => {
        this.guardando.set(false);
        this.toast('error', err?.error?.message || 'No se pudo generar el año');
      }
    });
  }

  diaSemana(fecha: string): string {
    const [y, m, d] = fecha.substring(0, 10).split('-').map(Number);
    return DIAS[new Date(y, m - 1, d).getDay()];
  }

  abrirFestivo(f?: FestivoItem): void {
    this.festivoEditandoId = f?.id ?? null;
    this.festivoForm = f
      ? { fecha: f.fecha.substring(0, 10), nombre: f.nombre, descripcion: f.descripcion ?? '' }
      : this.festivoVacio();
    this.dialogFestivo.set(true);
  }

  guardarFestivo(): void {
    if (!this.festivoForm.fecha || !this.festivoForm.nombre.trim()) {
      this.toast('warn', 'Indica la fecha y el nombre');
      return;
    }
    this.guardando.set(true);
    const req = this.festivoEditandoId
      ? this.service.actualizar(this.festivoEditandoId, this.festivoForm)
      : this.service.crear(this.festivoForm);

    req.subscribe({
      next: () => {
        this.guardando.set(false);
        this.dialogFestivo.set(false);
        this.toast('success', this.festivoEditandoId ? 'Festivo actualizado' : 'Festivo creado');
        this.cargarFestivos();
      },
      error: err => {
        this.guardando.set(false);
        this.toast('error', err?.error?.message || 'No se pudo guardar el festivo');
      }
    });
  }

  alternarFestivo(f: FestivoItem): void {
    this.service.actualizar(f.id, { estado: !f.estado }).subscribe({
      next: () => { this.toast('success', f.estado ? 'Festivo desactivado' : 'Festivo activado'); this.cargarFestivos(); },
      error: () => this.toast('error', 'No se pudo cambiar el estado')
    });
  }

  // ───────── Reglas ─────────

  cargarReglas(): void {
    this.service.listarReglas().subscribe({
      next: lista => this.reglas.set(lista),
      error: () => this.toast('error', 'No se pudieron cargar las reglas')
    });
  }

  descripcionRegla(r: FestivoRegla): string {
    const base = r.base === 'pascua'
      ? `Domingo de Pascua ${r.dias_desde_pascua! >= 0 ? '+' : '−'} ${Math.abs(r.dias_desde_pascua!)} días`
      : `${r.dia} de ${MESES[(r.mes ?? 1) - 1].toLowerCase()}`;
    return r.traslada_lunes ? `${base}, se traslada al lunes` : base;
  }

  abrirRegla(r?: FestivoRegla): void {
    this.reglaForm = r ? { ...r } : this.reglaVacia();
    this.dialogRegla.set(true);
  }

  guardarRegla(): void {
    const r = this.reglaForm;
    if (!r.nombre.trim()) { this.toast('warn', 'Indica el nombre del festivo'); return; }
    if (r.base === 'fecha' && (!r.mes || !r.dia)) { this.toast('warn', 'Indica el mes y el día'); return; }
    if (r.base === 'pascua' && r.dias_desde_pascua === null) { this.toast('warn', 'Indica los días desde Pascua'); return; }

    this.guardando.set(true);
    this.service.guardarRegla(r).subscribe({
      next: () => {
        this.guardando.set(false);
        this.dialogRegla.set(false);
        this.toast('success', 'Regla guardada. Usa "Generar año" para aplicarla.');
        this.cargarReglas();
      },
      error: err => {
        this.guardando.set(false);
        this.toast('error', err?.error?.message || 'No se pudo guardar la regla');
      }
    });
  }

  desactivarRegla(r: FestivoRegla): void {
    this.confirm.confirm({
      header: 'Desactivar regla',
      message: `¿Desactivar la regla "${r.nombre}"? Los festivos ya generados se conservan.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desactivar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.service.desactivarRegla(r.id!).subscribe({
        next: () => { this.toast('success', 'Regla desactivada'); this.cargarReglas(); },
        error: () => this.toast('error', 'No se pudo desactivar la regla')
      })
    });
  }

  private festivoVacio() {
    return { fecha: '', nombre: '', descripcion: '' };
  }

  private reglaVacia(): FestivoRegla {
    return {
      nombre: '', base: 'fecha', mes: null, dia: null, dias_desde_pascua: null,
      traslada_lunes: false, vigente_desde_anio: 1983, vigente_hasta_anio: null, activo: true
    };
  }

  private toast(severity: 'success' | 'warn' | 'error', detail: string): void {
    this.message.add({ severity, summary: severity === 'success' ? 'Listo' : severity === 'warn' ? 'Revisa' : 'Error', detail });
  }
}

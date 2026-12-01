import { Component, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { TagModule } from 'primeng/tag';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService, MessageService } from 'primeng/api';

import { ParametrizacionService, TipoRecargo, ParametroJornada, PerfilJornada } from '../services/parametrizacion.service';
import { TourService } from '../../../../core/services/tour.service';
import { GUIA_CONFIG_TURNOS, pasosConfiguracion } from '../tours/cuadro-turnos.tours';

/** Tramo de la barra de 24 horas (porcentajes sobre el ancho total). */
interface TramoDia {
  tipo: 'diurna' | 'nocturna';
  inicio: number;
  ancho: number;
  etiqueta: string;
}


@Component({
  selector: 'app-parametrizacion',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    ButtonModule, DialogModule, InputTextModule, CheckboxModule, DropdownModule,
    ToastModule, TooltipModule, TagModule, ConfirmDialogModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './parametrizacion.component.html',
  styleUrls: ['./parametrizacion.component.css']
})
export class ParametrizacionComponent implements OnInit, OnChanges {

  /** Empresa seleccionada en el componente padre (selector global). */
  @Input() idEmpresa: number | null = null;

  // ─── Tipos de Recargo ───
  tiposRecargo: TipoRecargo[] = [];
  showRecargoDialog = false;
  editandoRecargo: TipoRecargo | null = null;
  recargoForm: any = this.emptyRecargoForm();

  // ─── Parámetros de Jornada ───
  parametrosJornada: ParametroJornada[] = [];
  parametroVigente: ParametroJornada | null = null;
  showJornadaDialog = false;
  editandoJornada: ParametroJornada | null = null;
  jornadaForm: any = this.emptyJornadaForm();

  // ─── Perfiles de Jornada (informativo) ───
  perfilesJornada: PerfilJornada[] = [];
  perfilesOptions: { label: string; value: number; perfil: PerfilJornada }[] = [];

  isLoading = false;
  isSaving = false;


  constructor(
    private service: ParametrizacionService,
    private message: MessageService,
    private confirm: ConfirmationService,
    private tour: TourService
  ) {}

  ngOnInit(): void {
    this.cargarTiposRecargo();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Recargar cuando el padre cambia la empresa seleccionada.
    if (changes['idEmpresa']) {
      this.parametroVigente = null;
      this.parametrosJornada = [];
      this.cargarParametrosJornada();
    }
  }

  // ═══════════════════════════════════════════════════════
  // TIPOS DE RECARGO
  // ═══════════════════════════════════════════════════════

  cargarTiposRecargo(): void {
    this.service.getTiposRecargo(true).subscribe({
      next: (data) => this.tiposRecargo = data,
      error: () => this.toast('error', 'Error al cargar tipos de recargo')
    });
  }

  abrirRecargoDialog(tipo?: TipoRecargo): void {
    if (tipo) {
      this.editandoRecargo = tipo;
      this.recargoForm = { ...tipo };
    } else {
      this.editandoRecargo = null;
      this.recargoForm = this.emptyRecargoForm();
    }
    this.showRecargoDialog = true;
  }

  guardarRecargo(): void {
    if (!this.recargoForm.codigo || !this.recargoForm.nombre) {
      this.toast('warn', 'Indica el código y el nombre del recargo');
      return;
    }
    this.isSaving = true;

    const obs = this.editandoRecargo
      ? this.service.actualizarTipoRecargo(this.editandoRecargo.id!, this.recargoForm)
      : this.service.crearTipoRecargo(this.recargoForm);

    obs.subscribe({
      next: () => {
        this.isSaving = false;
        this.showRecargoDialog = false;
        this.toast('success', this.editandoRecargo ? 'Recargo actualizado' : 'Recargo creado');
        this.cargarTiposRecargo();
      },
      error: (err) => {
        this.isSaving = false;
        this.toast('error', err?.error?.message || 'Error al guardar el recargo');
      }
    });
  }

  desactivarRecargo(tipo: TipoRecargo): void {
    this.confirm.confirm({
      header: 'Desactivar recargo',
      message: `¿Desactivar "${tipo.nombre}"? Dejará de aplicarse, pero podrás activarlo de nuevo.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desactivar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.service.eliminarTipoRecargo(tipo.id!).subscribe({
        next: () => { this.toast('success', 'Recargo desactivado'); this.cargarTiposRecargo(); },
        error: () => this.toast('error', 'Error al desactivar')
      })
    });
  }

  emptyRecargoForm(): any {
    return {
      codigo: '', nombre: '', porcentaje: 0,
      es_hora_extra: false, aplica_dominical_festivo: false,
      hora_inicio: '', hora_fin: '', activo: true
    };
  }

  // ═══════════════════════════════════════════════════════
  // PARÁMETROS DE JORNADA
  // ═══════════════════════════════════════════════════════

  cargarParametrosJornada(): void {
    if (this.idEmpresa == null) { this.parametrosJornada = []; this.parametroVigente = null; return; }
    this.isLoading = true;
    this.service.getParametrosJornada(this.idEmpresa).subscribe({
      next: (data) => {
        this.parametrosJornada = [...data].sort((a, b) => String(b.vigente_desde).localeCompare(String(a.vigente_desde)));
        this.parametroVigente = this.elegirVigente(this.parametrosJornada);
        this.isLoading = false;
        this.iniciarGuiaSiEsLaPrimeraVez();
      },
      error: () => { this.isLoading = false; this.toast('error', 'Error al cargar parámetros de jornada'); }
    });
  }

  /** La vigente es la activa cuyo periodo contiene hoy; si no hay, la activa mas reciente. */
  private elegirVigente(lista: ParametroJornada[]): ParametroJornada | null {
    const hoy = this.hoyIso();
    const activas = lista.filter(p => p.activo);
    return activas.find(p => String(p.vigente_desde).substring(0, 10) <= hoy && (!p.vigente_hasta || String(p.vigente_hasta).substring(0, 10) >= hoy))
      ?? activas[0] ?? null;
  }

  abrirJornadaDialog(param?: ParametroJornada): void {
    if (param) {
      this.editandoJornada = param;
      this.jornadaForm = {
        ...param,
        vigente_desde: String(param.vigente_desde ?? '').substring(0, 10),
        vigente_hasta: param.vigente_hasta ? String(param.vigente_hasta).substring(0, 10) : '',
        jornada_diurna_inicio: String(param.jornada_diurna_inicio ?? '').substring(0, 5),
        jornada_diurna_fin: String(param.jornada_diurna_fin ?? '').substring(0, 5),
        jornada_nocturna_inicio: String(param.jornada_nocturna_inicio ?? '').substring(0, 5),
        jornada_nocturna_fin: String(param.jornada_nocturna_fin ?? '').substring(0, 5)
      };
    } else {
      this.editandoJornada = null;
      this.jornadaForm = this.emptyJornadaForm();
    }
    this.showJornadaDialog = true;
  }

  /** Abre el formulario ya lleno con los valores legales de Colombia para la fecha de hoy. */
  usarValoresLegales(): void {
    this.editandoJornada = null;
    this.jornadaForm = { ...this.emptyJornadaForm(), ...this.valoresLegales(this.hoyIso()),
      observacion: 'Valores legales (Ley 2101 de 2021 y Ley 2466 de 2025)' };
    this.showJornadaDialog = true;
  }

  /** Cifras legales segun la fecha: jornada semanal (Ley 2101) y franja nocturna (Ley 2466). */
  valoresLegales(fecha: string): Partial<ParametroJornada> {
    const semana = fecha >= '2026-07-15' ? 42 : fecha >= '2025-07-15' ? 44 : fecha >= '2024-07-15' ? 46 : fecha >= '2023-07-15' ? 47 : 48;
    const nocturno = fecha >= '2025-12-25' ? '19:00' : '21:00';
    return {
      horas_max_dia: 8, horas_max_semana: semana, horas_max_mes: Math.round(semana * 4.33),
      horas_extra_max_dia: 2, horas_extra_max_semana: 12,
      descanso_min_entre_turnos_horas: 8, dias_descanso_min_semana: 1,
      jornada_diurna_inicio: '06:00', jornada_diurna_fin: nocturno,
      jornada_nocturna_inicio: nocturno, jornada_nocturna_fin: '06:00'
    };
  }

  guardarJornada(): void {
    // Empresa obligatoria (parametros por empresa).
    if (this.idEmpresa == null) {
      this.toast('error', 'Selecciona una empresa primero');
      return;
    }
    if (!this.jornadaForm.vigente_desde) {
      this.toast('warn', 'Indica desde qué fecha rige la vigencia');
      return;
    }
    this.jornadaForm.id_empresa = this.idEmpresa;
    this.isSaving = true;

    const obs = this.editandoJornada
      ? this.service.actualizarParametroJornada(this.editandoJornada.id!, this.jornadaForm)
      : this.service.crearParametroJornada(this.jornadaForm);

    obs.subscribe({
      next: () => {
        this.isSaving = false;
        this.showJornadaDialog = false;
        this.toast('success', this.editandoJornada ? 'Parámetro actualizado' : 'Vigencia creada');
        this.cargarParametrosJornada();
      },
      error: (err) => {
        this.isSaving = false;
        this.toast('error', err?.error?.message || 'Error al guardar');
      }
    });
  }

  eliminarJornada(param: ParametroJornada): void {
    this.confirm.confirm({
      header: 'Eliminar vigencia',
      message: `¿Eliminar la vigencia que inicia el ${String(param.vigente_desde).substring(0, 10)}? Los cuadros de ese periodo se calcularán con la vigencia anterior o con los valores legales.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.service.eliminarParametroJornada(param.id!).subscribe({
        next: () => { this.toast('success', 'Vigencia eliminada'); this.cargarParametrosJornada(); },
        error: () => this.toast('error', 'Error al eliminar')
      })
    });
  }

  // ═══════════════════════════════════════════════════════
  // PERFILES DE JORNADA
  // ═══════════════════════════════════════════════════════

  cargarPerfiles(): void {
    this.service.getPerfilesJornada(this.idEmpresa, true).subscribe({
      next: (data) => {
        this.perfilesJornada = data;
        this.perfilesOptions = data.map(p => ({
          label: p.nombre,
          value: p.id,
          perfil: p
        }));
      },
      error: () => {}   // silencioso — perfiles son informativos
    });
  }

  /** Cuando el usuario elige un perfil, pre-rellena los campos de horas con sus defaults. */
  aplicarPerfilDefaults(idPerfil: number | null): void {
    if (!idPerfil) return;
    const perfil = this.perfilesJornada.find(p => p.id === idPerfil);
    if (!perfil) return;
    const d = perfil.defaults;
    this.jornadaForm.horas_max_dia                   = d.horas_max_dia;
    this.jornadaForm.horas_max_semana                = d.horas_max_semana;
    this.jornadaForm.horas_extra_max_dia             = d.horas_extra_max_dia;
    this.jornadaForm.horas_extra_max_semana          = d.horas_extra_max_semana;
    this.jornadaForm.descanso_min_entre_turnos_horas = d.descanso_min_entre_turnos_horas;
    this.jornadaForm.dias_descanso_min_semana        = d.dias_descanso_min_semana;
  }

    emptyJornadaForm(): any {
    return {
      id_empresa: null,
      ...this.valoresLegales(this.hoyIso()),
      vigente_desde: this.hoyIso(), vigente_hasta: '', observacion: ''
    };
  }

  // ═══════════════════════════════════════════════════════
  // FRANJA DEL DIA (barra de 24 horas)
  // ═══════════════════════════════════════════════════════

  /** Tramos diurno/nocturno de la vigencia actual, para dibujar la barra. */
  get tramosDia(): TramoDia[] {
    const p = this.parametroVigente;
    if (!p) return [];
    return this.calcularTramos(String(p.jornada_nocturna_inicio), String(p.jornada_nocturna_fin));
  }

  /** Misma barra para el formulario (vista previa mientras se edita). */
  get tramosFormulario(): TramoDia[] {
    return this.calcularTramos(String(this.jornadaForm.jornada_nocturna_inicio || ''), String(this.jornadaForm.jornada_nocturna_fin || ''));
  }

  private calcularTramos(nocIni: string, nocFin: string): TramoDia[] {
    const ini = this.aMinutos(nocIni);
    const fin = this.aMinutos(nocFin);
    if (ini === null || fin === null || ini === fin) return [];
    const pct = (m: number) => (m / 1440) * 100;
    const tramo = (tipo: TramoDia['tipo'], a: number, b: number): TramoDia => ({
      tipo, inicio: pct(a), ancho: pct(b - a), etiqueta: `${this.hhmm(a)} – ${this.hhmm(b % 1440)}`
    });

    if (ini > fin) {
      // Nocturna cruza la medianoche (ej. 19:00 - 06:00): noche, dia, noche
      return [tramo('nocturna', 0, fin), tramo('diurna', fin, ini), tramo('nocturna', ini, 1440)];
    }
    // Nocturna dentro del mismo dia (ej. 22:00 - 23:00 o 00:00 - 06:00)
    return [tramo('diurna', 0, ini), tramo('nocturna', ini, fin), tramo('diurna', fin, 1440)].filter(t => t.ancho > 0);
  }

  private aMinutos(hora: string): number | null {
    const m = /^(\d{1,2}):(\d{2})/.exec(hora || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  private hhmm(min: number): string {
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  }

  readonly marcasHora = [0, 6, 12, 18, 24];

  // ═══════════════════════════════════════════════════════
  // GUIA
  // ═══════════════════════════════════════════════════════

  iniciarGuia(): void {
    this.tour.iniciar(pasosConfiguracion(), { id: GUIA_CONFIG_TURNOS });
  }

  private guiaProgramada = false;

  private iniciarGuiaSiEsLaPrimeraVez(): void {
    if (this.guiaProgramada) return;
    this.guiaProgramada = true;
    setTimeout(() => this.tour.iniciarSiPrimeraVez(GUIA_CONFIG_TURNOS, pasosConfiguracion()), 700);
  }

  // ═══════════════════════════════════════════════════════

  hoyIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private toast(severity: 'success' | 'info' | 'warn' | 'error', detail: string): void {
    const summary = severity === 'success' ? 'Listo' : severity === 'error' ? 'Error' : severity === 'warn' ? 'Revisa' : 'Aviso';
    this.message.add({ severity, summary, detail });
  }
}

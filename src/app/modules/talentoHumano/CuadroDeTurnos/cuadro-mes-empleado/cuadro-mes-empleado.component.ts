import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';

import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { OverlayPanelModule } from 'primeng/overlaypanel';
import { CalendarModule } from 'primeng/calendar';
import { MessageService } from 'primeng/api';

import { JadeConfirmService } from '../../../../core/services/jade-confirm.service';
import { NovedadDialogComponent } from '../components/novedad-dialog/novedad-dialog.component';
import { NovDiaContext } from '../components/novedad-dialog/novedad-dialog.component';
import { TurnoBulkDialogComponent, DiaSeleccion, BulkPayload } from './turno-bulk-dialog/turno-bulk-dialog.component';
import { CambioTurnoDialogComponent, PersonaTurno, ResultadoCambio } from '../components/cambio-turno-dialog/cambio-turno-dialog.component';
import { franjaDeRangos } from '../utils/franja-turno.util';
import { DiaCalendario, IndicadorKpi, RosterData, RosterPersona } from '../models/cuadro-turnos.models';
import { RosterService } from '../services/roster.service';
import { TourService } from '../../../../core/services/tour.service';
import { GUIA_CUADRO, pasosCuadro } from '../tours/cuadro-turnos.tours';
import { CeldaRoster, CuadroRosterComponent } from '../cuadro-ui/cuadro-roster/cuadro-roster.component';
import { CuadroCalendarioComponent } from '../cuadro-ui/cuadro-calendario/cuadro-calendario.component';
import { CuadroEncabezadoComponent, VistaCuadro } from '../cuadro-ui/cuadro-encabezado/cuadro-encabezado.component';
import { CuadroKpisComponent } from '../cuadro-ui/cuadro-kpis/cuadro-kpis.component';
import { EquipoPanelComponent } from '../cuadro-ui/equipo-panel/equipo-panel.component';
import { UnidadSelectorComponent } from '../cuadro-ui/unidad-selector/unidad-selector.component';
import { CalculoHorasService, CuadroMesEmpleado, DesgloseDia, Festivo } from '../services/calculo-horas.service';
import { PlantillaService, Plantilla } from '../services/plantilla.service';
import { AsignacionService } from '../services/asignacion.service';
import { FrecuenciaService, PrevisualizarResponse } from '../services/frecuencia.service';
import { CargaMasivaService, ImportResult } from '../services/carga-masiva.service';
import { CierreCuadroService } from '../services/cierre-cuadro.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { environment } from '../../../../environments/environment';

interface Empleado {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-cuadro-mes-empleado',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterModule,
    ButtonModule, DropdownModule, DialogModule, InputTextModule,
    CheckboxModule, ToastModule, TooltipModule, TagModule, SkeletonModule, OverlayPanelModule, CalendarModule,
    HasPermissionDirective, CambioTurnoDialogComponent, TurnoBulkDialogComponent, NovedadDialogComponent,
    CuadroEncabezadoComponent, CuadroKpisComponent, CuadroRosterComponent, CuadroCalendarioComponent,
    EquipoPanelComponent, UnidadSelectorComponent
  ],
  providers: [MessageService],
  templateUrl: './cuadro-mes-empleado.component.html',
  styleUrls: ['./cuadro-mes-empleado.component.css']
})
export class CuadroMesEmpleadoComponent implements OnInit {

  // ───── SUCURSALES Y UNIDADES DEL USUARIO ─────
  // Todo sale de /turnos/unidades-funcionales/del-usuario, que ya respeta el alcance
  // (empresa, sucursal, sede y unidades a cargo) del usuario autenticado.
  unidadesResponsable: any[] = [];
  sucursalesUsuario: { id: number; nombre: string; empresa: string; total: number }[] = [];
  selectedSucursal: number | null = null;
  selectedUnidad: number | null = null;
  unidadActual: any = null;

  // ───── Filtros - EMPLEADOS ─────
  empleados: any[] = [];
  empleadoOptions: any[] = [];

  /** Selección múltiple: hasta 3 empleados */
  selectedEmpleados: number[] = [];

  /** Compatibilidad con el resto del código (calendario, modal resumen, etc.) */
  get selectedEmpleado(): number | null {
    return this.selectedEmpleados[0] ?? null;
  }

  /** Mapa { idEmpleado → { idCuadro, cuadro } } para cada empleado seleccionado */
  cuadrosEmpleados: Map<number, { idCuadro: number | null; cuadro: any }> = new Map();

  // ───── CUADRO ACTUAL ─────
  idCuadroActual: number | null = null;  // Cuadro del primer empleado seleccionado (compatibilidad)
  cuadroBloqueado = false; // Si true, no se permite editar

  mesOptions: { label: string; value: number }[] = [
    { label: 'Enero', value: 1 }, { label: 'Febrero', value: 2 }, { label: 'Marzo', value: 3 },
    { label: 'Abril', value: 4 }, { label: 'Mayo', value: 5 }, { label: 'Junio', value: 6 },
    { label: 'Julio', value: 7 }, { label: 'Agosto', value: 8 }, { label: 'Septiembre', value: 9 },
    { label: 'Octubre', value: 10 }, { label: 'Noviembre', value: 11 }, { label: 'Diciembre', value: 12 }
  ];
  anioOptions: { label: string; value: number }[] = [];
  selectedMes = new Date().getMonth() + 1;
  selectedAnio = new Date().getFullYear();
  mesAnioFecha: Date = new Date();

  // ───── VISTA DE EQUIPO (roster) ─────
  vista: VistaCuadro = (localStorage.getItem('cuadro_turnos_vista') as VistaCuadro) === 'calendario' ? 'calendario' : 'equipo';
  roster: RosterData | null = null;
  cargandoRoster = false;
  estadoCuadro: string | null = null;

  // ───── Calendario ─────
  calendario: DiaCalendario[] = [];
  cuadro: CuadroMesEmpleado | null = null;
  festivosMes: Festivo[] = [];
  isLoading = false;

  // Día seleccionado (panel derecho)
  diaSeleccionado: DiaCalendario | null = null;

  // ───── Modal de edición ─────
  showEditDialog = false;
  showBulkDialog = false;
  showNovedadDialog = false;
  novedadCtx: NovDiaContext | null = null;
  diasBulk: DiaSeleccion[] = [];
  isSavingDay = false;
  plantillas: Plantilla[] = [];
  plantillaOptions: any[] = [];

  // Modal de resumen
  showResumenModal = false;

  // Selector Mes/Año
  modoSeleccionarAnio = false;
  @ViewChild('mesAnioPanel') mesAnioPanel: any;

  editForm = this.emptyEditForm();

  // Getter para el nombre del empleado en el modal
  get nombreEmpleadoResumen(): string {
    if (!this.selectedEmpleado) return 'Usuario';
    const empleado = this.empleados.find(e => e.id === this.selectedEmpleado);
    return empleado?.nombre || 'Usuario';
  }

  /** Nombres de los empleados seleccionados para mostrar en UI */
  get nombresSeleccionados(): string {
    if (!this.selectedEmpleados.length) return '';
    return this.selectedEmpleados
      .map(id => this.empleados.find(e => e.id === id)?.nombre?.split(' ')[0] || '...')
      .join(', ');
  }

  constructor(
    private calculoService: CalculoHorasService,
    private plantillaService: PlantillaService,
    private asignacionService: AsignacionService,
    private frecuenciaService: FrecuenciaService,
    private cargaMasivaService: CargaMasivaService,
    private cierreCuadroService: CierreCuadroService,
    private permissionService: PermissionService,
    private rosterService: RosterService,
    private tour: TourService,
    private http: HttpClient,
    private message: MessageService,
    private jadeConfirm: JadeConfirmService
  ) {}

  ngOnInit(): void {
    const y = new Date().getFullYear();
    for (let i = y - 1; i <= y + 1; i++) this.anioOptions.push({ label: String(i), value: i });

    this.cargarUnidadesUsuario();
    this.cargarPlantillas();
    this.cargarFestivosYConstruirCalendario();
  }

  // ───── Selector de Unidad (overlay) ─────
  showSelectorUnidad = false;

  seleccionarUnidadDesdeTabla(u: any): void {
    this.selectedUnidad = u.id;
    this.unidadActual = u;
    this.showSelectorUnidad = false;
    this.empleados = [];
    this.empleadoOptions = [];
    this.selectedEmpleados = [];
    this.cuadrosEmpleados.clear();
    this.cuadro = null;
    this.diaSeleccionado = null;
    this.idCuadroActual = null;
    this.roster = null;
    this.estadoCuadro = null;
    this.construirCalendario();
    this.cargarFestivosYConstruirCalendario();
    // Una sola peticion combinada (empleados + cuadro + bloqueo)
    this.cargarContextoCuadro();
  }

  /**
   * Toggle selección de empleado (máx 3).
   * Si ya está seleccionado, lo deselecciona.
   */
  seleccionarEmpleado(emp: any): void {
    const idx = this.selectedEmpleados.indexOf(emp.id);
    if (idx >= 0) {
      // Deseleccionar
      this.selectedEmpleados = this.selectedEmpleados.filter(id => id !== emp.id);
      this.cuadrosEmpleados.delete(emp.id);
    } else {
      if (this.selectedEmpleados.length >= 3) {
        this.toastWarn('Puedes seleccionar máximo 3 empleados');
        return;
      }
      this.selectedEmpleados = [...this.selectedEmpleados, emp.id];
      this.cargarCuadroEmpleado(emp.id);
    }
    // El calendario muestra el turno del primer seleccionado
    this.cuadro = this.selectedEmpleados.length
      ? (this.cuadrosEmpleados.get(this.selectedEmpleados[0])?.cuadro ?? null)
      : null;
    this.diaSeleccionado = null;
    this.showResumenModal = false;
    this.construirCalendario();
  }

  // ═══════════════════════════════════════════════════════════
  // CARGAR DATOS INICIALES — UN SOLO ENDPOINT
  // ═══════════════════════════════════════════════════════════

  /**
   * Carga las unidades a las que el usuario tiene acceso y deriva sus sucursales.
   * - Una sola sucursal: se selecciona sola.
   * - Varias sucursales: se muestra el selector para que el usuario elija.
   */
  cargarUnidadesUsuario(): void {
    this.http.get<any>(`${environment.URL_SERVICIOS}/turnos/unidades-funcionales/del-usuario`).subscribe({
      next: (response) => {
        this.unidadesResponsable = response.data || [];
        this.sucursalesUsuario = this.derivarSucursales(this.unidadesResponsable);

        if (!this.unidadesResponsable.length) {
          this.toastInfo('No tienes unidades funcionales asignadas');
          return;
        }

        if (this.sucursalesUsuario.length === 1) {
          this.onSucursalChange(this.sucursalesUsuario[0].id);
        } else {
          this.showSelectorUnidad = true;
        }
      },
      error: () => this.toastError('Error al cargar las unidades funcionales')
    });
  }

  private derivarSucursales(unidades: any[]): { id: number; nombre: string; empresa: string; total: number }[] {
    const mapa = new Map<number, { id: number; nombre: string; empresa: string; total: number }>();
    for (const u of unidades) {
      const id = u.sucursal?.id ?? u.id_sucursal;
      if (!id) continue;
      const actual = mapa.get(id) ?? {
        id,
        nombre: u.sucursal?.nombre ?? `Sucursal ${id}`,
        empresa: u.empresa?.nombre ?? '',
        total: 0
      };
      actual.total++;
      mapa.set(id, actual);
    }
    return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  get multiSucursal(): boolean {
    return this.sucursalesUsuario.length > 1;
  }

  get sucursalOptions(): { label: string; value: number }[] {
    return this.sucursalesUsuario.map(s => ({
      label: `${s.nombre} (${s.total})`,
      value: s.id
    }));
  }

  get sucursalActual(): { id: number; nombre: string; empresa: string; total: number } | null {
    return this.sucursalesUsuario.find(s => s.id === this.selectedSucursal) ?? null;
  }

  /** Cambia la sucursal activa. Si solo tiene una unidad, la abre directamente. */
  onSucursalChange(idSucursal: number | null): void {
    this.selectedSucursal = idSucursal;
    if (!idSucursal) return;

    const unidades = this.unidadesResponsable.filter(u => (u.sucursal?.id ?? u.id_sucursal) === idSucursal);
    if (unidades.length === 1) {
      this.seleccionarUnidadDesdeTabla(unidades[0]);
    } else {
      this.showSelectorUnidad = true;
    }
  }

  private asegurarCuadroUnidad(despues?: () => void): void {
    if (!this.unidadActual) return;
    this.calculoService.ensureCuadroUnidad(this.unidadActual.id, this.selectedAnio, this.selectedMes).subscribe({
      next: (r) => {
        this.idCuadroActual = r.data.id_cuadro;
        this.estadoCuadro = (r.data as any).estado ?? this.estadoCuadro;
        despues?.();
      },
      error: () => this.toastError('No se pudo preparar el cuadro')
    });
    // Verificar si el cuadro está bloqueado
    this.cierreCuadroService.verificar(this.unidadActual.id, this.selectedAnio, this.selectedMes).subscribe({
      next: (bloqueado) => { this.cuadroBloqueado = bloqueado; },
      error: () => { this.cuadroBloqueado = false; }
    });
  }

  cargarEmpleadosUnidad(): void {
    if (!this.unidadActual) return;
    this.http.get<any>(`${environment.URL_SERVICIOS}/turnos/unidades-funcionales/${this.unidadActual.id}/empleados`).subscribe({
      next: (r) => {
        this.empleados = r.data || [];
        this.empleadoOptions = this.empleados.map((e: any) => ({ label: e.nombre, value: e.id }));
        if (!this.empleados.length) this.toastInfo(`No hay empleados en ${this.unidadActual.nombre}`);
      },
      error: () => this.toastError('Error al cargar empleados')
    });
  }

  /**
   * Carga TODO el contexto de la unidad en UNA sola peticion (empleados +
   * cuadro asegurado + estado de bloqueo). Reemplaza el trio de llamadas
   * asegurarCuadroUnidad() + cargarEmpleadosUnidad() para reducir de 3
   * preflight OPTIONS a 1. Asigna a las mismas variables de siempre.
   */
  cargarContextoCuadro(): void {
    if (!this.unidadActual) return;
    const unidad = this.unidadActual;
    this.http.get<any>(
      `${environment.URL_SERVICIOS}/turnos/unidades-funcionales/${unidad.id}/contexto-cuadro`,
      { params: { anio: this.selectedAnio, mes: this.selectedMes } as any }
    ).subscribe({
      next: (r) => {
        const data = r.data || {};
        // Empleados (igual que cargarEmpleadosUnidad)
        this.empleados = data.empleados || [];
        this.empleadoOptions = this.empleados.map((e: any) => ({ label: e.nombre, value: e.id }));
        if (!this.empleados.length) this.toastInfo(`No hay empleados en ${unidad.nombre}`);
        // Cuadro asegurado (igual que asegurarCuadroUnidad)
        if (data.cuadro) {
          this.idCuadroActual = data.cuadro.id_cuadro;
          this.estadoCuadro = data.cuadro.estado ?? null;
        }
        // Estado de bloqueo (igual que verificar)
        this.cuadroBloqueado = !!data.bloqueado;
        if (this.vista === 'equipo') this.cargarRoster(); else this.programarGuiaInicial();
      },
      error: () => this.toastError('Error al cargar la unidad')
    });
  }
  // ═══════════════════════════════════════════════════════════
  // CARGAR PLANTILLAS
  // ═══════════════════════════════════════════════════════════

  cargarPlantillas(): void {
    this.plantillaService.getPlantillas({ estado: true }).subscribe({
      next: ps => {
        this.plantillas = ps ?? [];
        this.plantillaOptions = [
          { label: '— Sin turno (descanso) —', value: null, color: null },
          ...this.plantillas.map(p => ({
            label: this.formatPlantillaLabel(p),
            value: p.id,
            color: p.color_hex || '#6366f1',
            icono: franjaDeRangos(this.rangosDePlantilla(p), this.nocturnoInicio).icono
          }))
        ];
      },
      error: () => this.toastError('No se pudieron cargar las plantillas')
    });
  }

  private formatPlantillaLabel(p: Plantilla): string {
    const r1 = `${p.hora_inicio?.substring(0, 5)} - ${p.hora_fin?.substring(0, 5)}`;
    if (p.hora_inicio_2 && p.hora_fin_2) {
      return `${p.nombre} (${r1} | ${p.hora_inicio_2.substring(0, 5)} - ${p.hora_fin_2.substring(0, 5)})`;
    }
    return `${p.nombre} (${r1})`;
  }

  // ═══════════════════════════════════════════════════════════
  // CARGAR FESTIVOS Y CONSTRUIR CALENDARIO
  // ═══════════════════════════════════════════════════════════

  cargarFestivosYConstruirCalendario(): void {
    // Construir calendario inmediatamente (sin festivos)
    this.construirCalendario();
    
    // Cargar festivos en background y re-renderizar.
    // En enero y diciembre el calendario muestra dias del anio vecino: se piden ambos anios.
    const anios = [this.selectedAnio];
    if (this.selectedMes === 1) anios.push(this.selectedAnio - 1);
    if (this.selectedMes === 12) anios.push(this.selectedAnio + 1);

    forkJoin(anios.map(a => this.calculoService.getFestivos(a).pipe(catchError(() => of([] as Festivo[]))))).subscribe({
      next: listas => {
        this.festivosMes = listas.flat();
        this.construirCalendario();
      },
      error: () => {
        this.festivosMes = [];
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // CAMBIOS EN FILTROS
  // ═══════════════════════════════════════════════════════════

  onEmpleadoChange(): void {
    if (this.selectedEmpleados.length) {
      this.selectedEmpleados.forEach(id => this.cargarCuadroEmpleado(id));
    } else {
      this.cuadro = null;
      this.diaSeleccionado = null;
      this.showResumenModal = false;
      this.construirCalendario();
    }
  }

  /**
   * Carga el cuadro de UN empleado y guarda su idCuadro y datos en el mapa.
   *
   * Optimización: si ya tenemos el idCuadro de la unidad (idCuadroActual),
   * lo reutilizamos directamente sin llamar a ensure, evitando una llamada HTTP.
   */
  private cargarCuadroEmpleado(idEmpleado: number): void {
    const entry = this.cuadrosEmpleados.get(idEmpleado) ?? { idCuadro: null, cuadro: null };

    // Si ya tenemos el cuadro de la unidad, reutilizarlo (evita el POST ensure)
    const idCuadroDisponible = entry.idCuadro ?? this.idCuadroActual;

    if (idCuadroDisponible) {
      entry.idCuadro = idCuadroDisponible;
      this.cuadrosEmpleados.set(idEmpleado, entry);
      if (idEmpleado === this.selectedEmpleados[0]) {
        this.idCuadroActual = idCuadroDisponible;
      }
      this._fetchCuadroData(idEmpleado, entry);
    } else {
      // Fallback: ensure por unidad (no por empleado — evita el 422)
      if (this.unidadActual) {
        this.calculoService
          .ensureCuadroUnidad(this.unidadActual.id, this.selectedAnio, this.selectedMes)
          .subscribe({
            next: (response) => {
              entry.idCuadro = response.data.id_cuadro;
              this.cuadrosEmpleados.set(idEmpleado, entry);
              if (idEmpleado === this.selectedEmpleados[0]) {
                this.idCuadroActual = entry.idCuadro;
              }
              this._fetchCuadroData(idEmpleado, entry);
            },
            error: () => { this.isLoading = false; }
          });
      } else {
        this.isLoading = false;
      }
    }
  }

  /** Carga los datos del cuadro-mes para un empleado y actualiza el estado */
  private _fetchCuadroData(idEmpleado: number, entry: { idCuadro: number | null; cuadro: any }): void {
    this.calculoService
      .getCuadroMesEmpleado(idEmpleado, this.selectedAnio, this.selectedMes)
      .subscribe({
        next: data => {
          entry.cuadro = data;
          this.cuadrosEmpleados.set(idEmpleado, entry);
          // Actualizar festivos y cuadro principal desde el primer empleado
          if (idEmpleado === this.selectedEmpleados[0]) {
            this.cuadro = data;
            this.festivosMes = data.festivos || this.festivosMes;
          }
          // Reconstruir siempre — así cada empleado que llega aparece en el calendario
          this.construirCalendario();
          this.isLoading = false;
        },
        error: () => { this.isLoading = false; }
      });
  }

  /**
   * Asegurar que existe un cuadro para el empleado seleccionado
   * @deprecated Usar cargarCuadroEmpleado(id) directamente
   */
  private asegurarCuadroEmpleado(): void {
    if (!this.selectedEmpleado) return;
    this.cargarCuadroEmpleado(this.selectedEmpleado);
  }

  onMesAnioChange(): void {
    // El cuadro es por unidad y mes: al cambiar de periodo se vuelve a asegurar y, con su id, se recarga todo.
    this.idCuadroActual = null;
    this.roster = null;
    this.diaSeleccionado = null;

    const recargar = () => {
      if (this.vista === 'equipo') this.cargarRoster();
      if (this.selectedEmpleados.length) {
        this.cuadrosEmpleados.clear();
        this.selectedEmpleados.forEach(id => this.cargarCuadroEmpleado(id));
      } else {
        this.cargarFestivosYConstruirCalendario();
      }
    };

    if (this.selectedUnidad) {
      this.asegurarCuadroUnidad(recargar);
    } else {
      recargar();
    }
  }

  // ═══════════════════════════════════════════════════════════
  // CARGAR CUADRO DEL EMPLEADO
  // ═══════════════════════════════════════════════════════════

  cargarCuadro(): void {
    if (this.vista === 'equipo') this.cargarRoster();
    if (!this.selectedEmpleados.length) {
      this.cuadro = null;
      this.diaSeleccionado = null;
      return;
    }
    this.isLoading = true;
    this.cuadrosEmpleados.clear();
    this.selectedEmpleados.forEach(id => this.cargarCuadroEmpleado(id));
  }

  // ═══════════════════════════════════════════════════════════
  // CONSTRUIR CALENDARIO
  // ═══════════════════════════════════════════════════════════

  private construirCalendario(): void {
    const anio = this.selectedAnio;
    const mes = this.selectedMes;
    const primerDia = new Date(anio, mes - 1, 1);
    const ultimoDia = new Date(anio, mes, 0);
    const diasEnMes = ultimoDia.getDate();
    const diaInicioSemana = (primerDia.getDay() + 6) % 7; // semana de lunes a domingo

    // ── Festivos ──
    const festivos = new Map<string, string>();
    const fuenteFestivos = (this.cuadro?.festivos && this.cuadro.festivos.length)
      ? this.cuadro.festivos
      : this.festivosMes;
    (fuenteFestivos || []).forEach(f => festivos.set(this.normalizarFecha(f.fecha), f.nombre));

    // ── Turnos combinados de TODOS los empleados seleccionados ──
    // Map<fecha, { idEmpleado, nombre, turno }[]>
    const turnosPorFecha = new Map<string, { idEmpleado: number; nombre: string; turno: any }[]>();

    this.selectedEmpleados.forEach(idEmpleado => {
      const entry = this.cuadrosEmpleados.get(idEmpleado);
      const cuadroEmp = entry?.cuadro;
      if (!cuadroEmp) return;

      const emp = this.empleados.find(e => e.id === idEmpleado);
      const nombreCorto = emp?.nombre?.split(' ')[0] ?? '?';

      (cuadroEmp.turnos || []).forEach((t: any) => {
        const fecha = this.normalizarFecha(t.fecha);
        if (!turnosPorFecha.has(fecha)) turnosPorFecha.set(fecha, []);
        turnosPorFecha.get(fecha)!.push({ idEmpleado, nombre: nombreCorto, turno: t });
      });
    });

    // Turno del primer empleado para compatibilidad con abrirEdicion (single-employee flow)
    const turnosPrimero = new Map<string, any>();
    if (this.selectedEmpleados.length > 0) {
      const primerCuadro = this.cuadrosEmpleados.get(this.selectedEmpleados[0])?.cuadro;
      (primerCuadro?.turnos || []).forEach((t: any) =>
        turnosPrimero.set(this.normalizarFecha(t.fecha), t)
      );
    }

    // Desglose del primer empleado
    const desgloseDias: { [k: string]: any } = {};
    const primerCuadroDesglose = this.cuadrosEmpleados.get(this.selectedEmpleados[0])?.cuadro
      ?? this.cuadro;
    Object.entries(primerCuadroDesglose?.por_dia || {}).forEach(([k, v]) => {
      desgloseDias[this.normalizarFecha(k)] = v;
    });

    const hoy = this.toIsoDate(new Date());
    const dias: DiaCalendario[] = [];

    // Relleno antes del día 1
    for (let i = 0; i < diaInicioSemana; i++) {
      const fecha = new Date(anio, mes - 1, 1 - (diaInicioSemana - i));
      dias.push(this.crearDiaRelleno(fecha));
    }

    // Días del mes
    for (let d = 1; d <= diasEnMes; d++) {
      const fechaObj = new Date(anio, mes - 1, d);
      const fechaStr = this.toIsoDate(fechaObj);
      dias.push({
        fecha: fechaStr,
        numero: d,
        esDelMes: true,
        esHoy: fechaStr === hoy,
        esDomingo: fechaObj.getDay() === 0,
        esFestivo: festivos.has(fechaStr) || fechaObj.getDay() === 0,
        nombreFestivo: festivos.get(fechaStr),
        turno: turnosPrimero.get(fechaStr),
        turnosEmpleados: turnosPorFecha.get(fechaStr) ?? [],
        desglose: desgloseDias[fechaStr]
      });
    }

    // Relleno hasta completar la última semana
    while (dias.length % 7 !== 0) {
      const last = dias[dias.length - 1];
      const lastDate = this.parseIsoDate(last.fecha);
      lastDate.setDate(lastDate.getDate() + 1);
      dias.push(this.crearDiaRelleno(lastDate));
    }

    this.calendario = dias;
  }

  private crearDiaRelleno(fecha: Date): DiaCalendario {
    return {
      fecha: this.toIsoDate(fecha),
      numero: fecha.getDate(),
      esDelMes: false,
      esHoy: false,
      esDomingo: fecha.getDay() === 0,
      esFestivo: false
    };
  }

  // ═══════════════════════════════════════════════════════════
  // SELECCIONAR DÍA Y EDITAR
  // ═══════════════════════════════════════════════════════════

  seleccionarDia(dia: DiaCalendario): void {
    if (!dia.esDelMes) return;
    this.diaSeleccionado = dia;
  }

  abrirEdicion(dia: DiaCalendario): void {
    if (!dia.esDelMes || !this.selectedEmpleado) return;
    this.diaSeleccionado = dia;

    this.editForm = this.emptyEditForm();
    this.editForm.fecha = dia.fecha;
    this.mostrarHorario1 = false;
    this.mostrarHorario2 = false;
    this.frecuenciaForm = this.emptyFrecuenciaForm();
    this.previsualizacionFrecuencia = null;

    if (dia.turno) {
      this.editForm.idAsignacion = dia.turno.id;
      this.editForm.esDescanso = !!dia.turno.es_descanso;
      this.editForm.idPlantilla = dia.turno.plantilla?.id ?? null;
      this.editForm.horaInicioOverride = dia.turno.hora_inicio ?? '';
      this.editForm.horaFinOverride = dia.turno.hora_fin ?? '';
      this.editForm.horaInicio2Override = dia.turno.hora_inicio_2 ?? '';
      this.editForm.horaFin2Override = dia.turno.hora_fin_2 ?? '';
      this.editForm.observacion = dia.turno.observacion ?? '';
      // Mostrar horarios si tienen override cargado
      this.mostrarHorario1 = !!(this.editForm.horaInicioOverride || this.editForm.horaFinOverride);
      this.mostrarHorario2 = !!(this.editForm.horaInicio2Override || this.editForm.horaFin2Override);
    }

    // Cargar hora extra existente de este dia (si la hay) para poder verla,
    // modificarla o quitarla.
    this.cargarHoraExtraExistente(dia.fecha);

    this.showEditDialog = true;
  }

  /**
   * Busca la hora extra registrada para una fecha y, si existe, la carga en el
   * formulario (modo 'hora_extra' + campos 12h) y guarda su id para poder
   * modificarla (borrar+crear) o eliminarla al guardar.
   */
  private cargarHoraExtraExistente(fecha: string): void {
    const registros = this.cuadro?.horas_extras?.registros || [];
    const reg = registros.find((r: any) => (r.fecha || '').substring(0, 10) === (fecha || '').substring(0, 10));
    if (!reg) return;

    const to12 = (hhmm: string) => {
      const [hStr, mStr] = String(hhmm || '').split(':');
      let h = parseInt(hStr || '0', 10);
      const m = parseInt(mStr || '0', 10);
      const ampm = h >= 12 ? 'PM' : 'AM';
      if (h > 12) h -= 12;
      if (h === 0) h = 12;
      return { h: h.toString().padStart(2, '0'), m: m.toString().padStart(2, '0'), ampm };
    };

    const ini = to12(reg.hora_inicio);
    const fin = to12(reg.hora_fin);

    this.editForm.tipoRegistro = (reg.tipo === 'evento') ? 'evento' : 'hora_extra';
    this.editForm.horaExtraId = reg.id ?? null;
    this.editForm.horaExtraInicioH = ini.h;
    this.editForm.horaExtraInicioM = ini.m;
    this.editForm.horaExtraAmpm = ini.ampm;
    this.editForm.horaExtraFinH = fin.h;
    this.editForm.horaExtraFinM = fin.m;
    this.editForm.horaExtraFinAmpm = fin.ampm;
    if (reg.motivo && !this.editForm.observacion) this.editForm.observacion = reg.motivo;
  }

  emptyEditForm() {
    return {
      idAsignacion: null as number | null,
      fecha: '',
      idPlantilla: null as number | null,
      esDescanso: false,
      horaInicioOverride: '',
      horaFinOverride: '',
      horaInicio2Override: '',
      horaFin2Override: '',
      observacion: '',
      tipoRegistro: 'normal' as string,
      horaExtraInicio: '',
      horaExtraFin: '',
      horaExtraInicioH: '',
      horaExtraInicioM: '',
      horaExtraAmpm: 'PM',
      horaExtraFinH: '',
      horaExtraFinM: '',
      horaExtraFinAmpm: 'PM',
      // Id de la hora extra existente en este dia (para modificar/eliminar).
      horaExtraId: null as number | null,
    };
  }

  cerrarEditDialog(): void {
    this.showEditDialog = false;
  }

  /**
   * ELIMINAR TURNO DEL DÍA INDIVIDUAL
   */
  async eliminarTurnoDelDia(): Promise<void> {
    if (!this.editForm.idAsignacion) {
      this.toastWarn('No hay turno para eliminar en este día');
      return;
    }

    const okElim = await this.jadeConfirm.pedir({
      titulo: 'Eliminar turno',
      mensaje: `¿Eliminar el turno del ${this.editForm.fecha}?`,
      detalle: 'Esta accion no se puede deshacer.',
      tono: 'danger',
      labelAceptar: 'Si, eliminar',
    });
    if (!okElim) return;

    this.isSavingDay = true;
    this.asignacionService.deleteAsignacion(this.editForm.idAsignacion).subscribe({
      next: () => {
        this.isSavingDay = false;
        this.showEditDialog = false;
        this.toastOk('Turno eliminado');
        this.cargarCuadro();
      },
      error: (err) => {
        this.isSavingDay = false;
        const msg = err?.error?.message || 'No se pudo eliminar el turno';
        this.toastError(msg);
      }
    });
  }

  cerrarResumenModal(): void {
    this.showResumenModal = false;
  }

  abrirResumenModal(): void {
    if (!this.selectedEmpleados.length) {
      this.toastWarn('Selecciona un usuario primero');
      return;
    }
    this.showResumenModal = true;
  }

  /** Deselecciona todos los empleados */
  limpiarSeleccion(): void {
    this.selectedEmpleados = [];
    this.cuadrosEmpleados.clear();
    this.cuadro = null;
    this.diaSeleccionado = null;
    this.showResumenModal = false;
    this.construirCalendario();
  }

  mostrarSelectorMesAnio(event: Event): void {
    // Deprecated: ahora usa p-calendar directo
  }

  seleccionarMes(mes: number): void {
    this.selectedMes = mes;
    this.mesAnioFecha = new Date(this.selectedAnio, mes - 1, 1);
    this.onMesAnioChange();
  }

  seleccionarAnio(anio: number): void {
    this.selectedAnio = anio;
    this.modoSeleccionarAnio = false;
    this.mesAnioFecha = new Date(anio, this.selectedMes - 1, 1);
    this.onMesAnioChange();
  }

  /** Cuando se selecciona desde el p-calendar month picker */
  onMesAnioCalendarChange(): void {
    if (this.mesAnioFecha) {
      this.selectedMes = this.mesAnioFecha.getMonth() + 1;
      this.selectedAnio = this.mesAnioFecha.getFullYear();
      this.onMesAnioChange();
    }
  }

  /** Botón flecha izquierda: mes anterior */
  mesAnterior(): void {
    if (this.selectedMes === 1) {
      this.selectedMes = 12;
      this.selectedAnio--;
    } else {
      this.selectedMes--;
    }
    this.mesAnioFecha = new Date(this.selectedAnio, this.selectedMes - 1, 1);
    this.onMesAnioChange();
  }

  /** Botón flecha derecha: mes siguiente */
  mesSiguiente(): void {
    if (this.selectedMes === 12) {
      this.selectedMes = 1;
      this.selectedAnio++;
    } else {
      this.selectedMes++;
    }
    this.mesAnioFecha = new Date(this.selectedAnio, this.selectedMes - 1, 1);
    this.onMesAnioChange();
  }

  toggleModoAnio(): void {
    this.modoSeleccionarAnio = !this.modoSeleccionarAnio;
  }

  onPlantillaChange(): void {
    this.editForm.horaInicioOverride = '';
    this.editForm.horaFinOverride = '';
    this.editForm.horaInicio2Override = '';
    this.editForm.horaFin2Override = '';
    // Reset toggles de horario libre
    this.mostrarHorario1 = false;
    this.mostrarHorario2 = false;
  }

  // Flags para mostrar/ocultar los horarios override
  mostrarHorario1 = false;
  mostrarHorario2 = false;

  // Exponer Math para usar en templates
  readonly Math = Math;

  /** true si la plantilla seleccionada es "Libre" (permite override de horarios) */
  get esPlantillaLibre(): boolean {
    if (!this.editForm.idPlantilla) return false;
    const p = this.plantillas.find(pl => pl.id === this.editForm.idPlantilla);
    return p?.codigo === 'LIB' || p?.nombre?.toLowerCase() === 'libre';
  }

  toggleHorario1(): void {
    this.mostrarHorario1 = !this.mostrarHorario1;
    if (!this.mostrarHorario1) {
      this.editForm.horaInicioOverride = '';
      this.editForm.horaFinOverride = '';
    }
  }

  toggleHorario2(): void {
    this.mostrarHorario2 = !this.mostrarHorario2;
    if (!this.mostrarHorario2) {
      this.editForm.horaInicio2Override = '';
      this.editForm.horaFin2Override = '';
    }
  }

  /**
   * Calcula la duración en horas entre dos strings HH:MM
   * Soporta turnos nocturnos (cruzan medianoche)
   */
  calcularDuracion(inicio: string, fin: string): number {
    if (!inicio || !fin) return 0;
    const [h1, m1] = inicio.split(':').map(Number);
    const [h2, m2] = fin.split(':').map(Number);
    if (isNaN(h1) || isNaN(h2)) return 0;
    let minutos = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (minutos < 0) minutos += 24 * 60; // cruza medianoche
    return minutos / 60;
  }

  /** Duración total del turno (horario 1 + horario 2 si existe) */
  get duracionTurnoHoras(): number {
    const plantilla = this.plantillas.find(p => p.id === this.editForm.idPlantilla);
    const usarOverride = this.esPlantillaLibre;

    const inicio1 = (usarOverride && this.editForm.horaInicioOverride) ? this.editForm.horaInicioOverride : (plantilla?.hora_inicio || '');
    const fin1    = (usarOverride && this.editForm.horaFinOverride) ? this.editForm.horaFinOverride : (plantilla?.hora_fin || '');
    const inicio2 = (usarOverride && this.editForm.horaInicio2Override) ? this.editForm.horaInicio2Override : (plantilla?.hora_inicio_2 || '');
    const fin2    = (usarOverride && this.editForm.horaFin2Override) ? this.editForm.horaFin2Override : (plantilla?.hora_fin_2 || '');

    const dur1 = this.calcularDuracion(inicio1, fin1);
    const dur2 = inicio2 && fin2 ? this.calcularDuracion(inicio2, fin2) : 0;
    return dur1 + dur2;
  }

  /** Hora de inicio efectiva para mostrar en el reloj */
  get horaInicioEfectiva(): string {
    const plantilla = this.plantillas.find(p => p.id === this.editForm.idPlantilla);
    // Solo usar override si es plantilla Libre
    if (this.esPlantillaLibre && this.editForm.horaInicioOverride) {
      return this.editForm.horaInicioOverride;
    }
    return plantilla?.hora_inicio || '';
  }

  /** Hora de fin efectiva para mostrar en el reloj */
  get horaFinEfectiva(): string {
    const plantilla = this.plantillas.find(p => p.id === this.editForm.idPlantilla);
    if (this.esPlantillaLibre && this.editForm.horaFinOverride) {
      return this.editForm.horaFinOverride;
    }
    return plantilla?.hora_fin || '';
  }

  /** Datos SVG para el reloj grande (viewBox 160x160, r=60) */
  get relojSvgDataLarge(): string {
    const inicio = this.horaInicioEfectiva;
    const fin    = this.horaFinEfectiva;
    if (!inicio || !fin) return '';
    const [h1, m1] = inicio.split(':').map(Number);
    const [h2, m2] = fin.split(':').map(Number);
    if (isNaN(h1) || isNaN(h2)) return '';

    const toAngle = (h: number, m: number) => ((h % 12) + m / 60) * 30;
    const a1 = toAngle(h1, m1);
    let   a2 = toAngle(h2, m2);
    if (a2 <= a1) a2 += 360;

    const polar = (cx: number, cy: number, r: number, deg: number) => {
      const rad = (deg - 90) * Math.PI / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    };
    const p1 = polar(80, 80, 60, a1);
    const p2 = polar(80, 80, 60, a2);
    const large = (a2 - a1) > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A 60 60 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  get relojSvgData(): { arco: string; inicio: string; fin: string; duracion: string; color: string } | null {
    const inicio = this.horaInicioEfectiva;
    const fin = this.horaFinEfectiva;
    if (!inicio || !fin) return null;

    const [h1, m1] = inicio.split(':').map(Number);
    const [h2, m2] = fin.split(':').map(Number);
    if (isNaN(h1) || isNaN(h2)) return null;

    const toAngle = (h: number, m: number) => ((h % 12) + m / 60) * 30; // 360/12 = 30°
    const angleInicio = toAngle(h1, m1);
    let angleFin = toAngle(h2, m2);

    // Si fin <= inicio en el reloj de 12h, dar la vuelta
    if (angleFin <= angleInicio) angleFin += 360;
    const span = angleFin - angleInicio;

    const polarToCartesian = (cx: number, cy: number, r: number, deg: number) => {
      const rad = (deg - 90) * Math.PI / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    };

    const cx = 60, cy = 60, r = 45;
    const p1 = polarToCartesian(cx, cy, r, angleInicio);
    const p2 = polarToCartesian(cx, cy, r, angleFin);
    const largeArc = span > 180 ? 1 : 0;
    const arco = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;

    const dur = this.duracionTurnoHoras;
    const durStr = dur > 0
      ? `${Math.floor(dur)}h ${Math.round((dur % 1) * 60).toString().padStart(2, '0')}m`
      : '--';

    // Color según duración
    const color = dur <= 4 ? '#10b981' : dur <= 8 ? '#6366f1' : '#f59e0b';

    return { arco, inicio: inicio.substring(0, 5), fin: fin.substring(0, 5), duracion: durStr, color };
  }

  // ═══════════════════════════════════════════════════════════
  // GUARDAR DÍA
  // ═══════════════════════════════════════════════════════════

  async guardarDia(): Promise<void> {
    if (!this.selectedEmpleados.length || !this.editForm.fecha) return;

    if (!this.editForm.esDescanso && !this.editForm.idPlantilla) {
      this.toastWarn('Selecciona un turno o marca "Descanso"');
      return;
    }

    // Si hay frecuencia configurada → generar turnos recurrentes
    if (this.frecuenciaForm.tipo_frecuencia && this.frecuenciaForm.tipo_frecuencia !== 'sin_programacion') {
      const okFrec = await this.jadeConfirm.pedir({
        titulo: 'Programar turnos por frecuencia',
        mensaje: '¿Desea programar los turnos con la frecuencia configurada?',
        detalle: 'Los turnos existentes en las fechas programadas serán reemplazados.',
        tono: 'warning',
        labelAceptar: 'Programar',
      });
      if (!okFrec) return;
      this.guardarConFrecuencia();
      return;
    }

    if (!this.idCuadroActual) {
      this.toastError('No se pudo obtener el ID del cuadro. Selecciona la unidad nuevamente.');
      return;
    }

    // Si ya existe un turno asignado y estamos cambiándolo → confirmar
    // Para 1 empleado: confirmar si ya existe un turno asignado
    if (this.selectedEmpleados.length === 1 && this.editForm.idAsignacion && this.diaSeleccionado?.turno && !this.editForm.esDescanso) {
      const turnoActual = this.diaSeleccionado.turno.plantilla?.nombre || 'turno actual';
      const okRemp = await this.jadeConfirm.pedir({
        titulo: 'Reemplazar turno existente',
        mensaje: `¿Reemplazar el turno "${turnoActual}" con el nuevo seleccionado?`,
        tono: 'warning',
        labelAceptar: 'Sí, reemplazar',
      });
      if (!okRemp) return;
    }

    this.isSavingDay = true;

    if (this.selectedEmpleados.length === 1) {
      // Flujo simple: un solo empleado
      this.persistirAsignacion(this.idCuadroActual);
    } else {
      // Flujo masivo: guardar para todos los seleccionados
      this.persistirAsignacionMasiva();
    }
  }

  /**
   * Guarda el turno del día para todos los empleados seleccionados (hasta 3).
   * Usa el idCuadro de cada empleado del mapa cuadrosEmpleados.
   */
  private persistirAsignacionMasiva(): void {
    const total = this.selectedEmpleados.length;
    let completados = 0;
    let errores = 0;

    this.selectedEmpleados.forEach(idEmpleado => {
      const entry = this.cuadrosEmpleados.get(idEmpleado);
      const idCuadro = entry?.idCuadro;

      if (!idCuadro) {
        errores++;
        completados++;
        if (completados === total) this.finalizarGuardadoMasivo(errores, total);
        return;
      }

      const payload: any = {
        id_cuadro: idCuadro,
        id_empleado: idEmpleado,
        fecha: this.editForm.fecha,
        es_descanso: this.editForm.esDescanso,
        id_plantilla: this.editForm.esDescanso ? null : this.editForm.idPlantilla,
        observacion: this.editForm.observacion || null
      };

      if (!this.editForm.esDescanso) {
        const hi  = this.normalizarHoraHi(this.editForm.horaInicioOverride);
        const hf  = this.normalizarHoraHi(this.editForm.horaFinOverride);
        const hi2 = this.normalizarHoraHi(this.editForm.horaInicio2Override);
        const hf2 = this.normalizarHoraHi(this.editForm.horaFin2Override);
        if (hi)  payload.hora_inicio_override   = hi;
        if (hf)  payload.hora_fin_override      = hf;
        if (hi2) payload.hora_inicio_override_2 = hi2;
        if (hf2) payload.hora_fin_override_2    = hf2;
      }

      // Buscar si ya tiene asignación ese día (para hacer PUT en vez de POST)
      const cuadroData = entry?.cuadro;
      const turnoExistente = cuadroData?.turnos?.find((t: any) =>
        this.normalizarFecha(t.fecha) === this.editForm.fecha
      );
      const obs$ = turnoExistente?.id
        ? this.asignacionService.updateAsignacion(turnoExistente.id, payload)
        : this.asignacionService.createAsignacion(payload);

      obs$.subscribe({
        next: () => {
          completados++;
          if (completados === total) this.finalizarGuardadoMasivo(errores, total);
        },
        error: () => {
          errores++;
          completados++;
          if (completados === total) this.finalizarGuardadoMasivo(errores, total);
        }
      });
    });
  }

  private finalizarGuardadoMasivo(errores: number, total: number): void {
    this.isSavingDay = false;
    this.showEditDialog = false;
    if (errores === 0) {
      this.toastOk(`Turno asignado a ${total} empleado${total > 1 ? 's' : ''}`);
    } else {
      this.toastWarn(`${total - errores} de ${total} turnos guardados. Verifica los demás.`);
    }
    this.cargarCuadro();
  }

  /**
   * Normaliza una hora al formato H:i (HH:mm) que exige el backend.
   * Acepta "07:00:00", "7:00", "07:00" y devuelve "07:00". Devuelve null si
   * el valor es vacio o invalido (para no enviar overrides mal formados).
   */
  private normalizarHoraHi(valor: string | null | undefined): string | null {
    if (!valor) return null;
    const partes = String(valor).trim().split(':');
    if (partes.length < 2) return null;
    const h = parseInt(partes[0], 10);
    const m = parseInt(partes[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }

  private persistirAsignacion(idCuadro: number): void {
    const payload: any = {
      id_cuadro: idCuadro,
      id_empleado: this.selectedEmpleado,
      fecha: this.editForm.fecha,
      es_descanso: this.editForm.esDescanso,
      id_plantilla: this.editForm.esDescanso ? null : this.editForm.idPlantilla,
      observacion: this.editForm.observacion || null
    };

    if (!this.editForm.esDescanso) {
      const hi  = this.normalizarHoraHi(this.editForm.horaInicioOverride);
      const hf  = this.normalizarHoraHi(this.editForm.horaFinOverride);
      const hi2 = this.normalizarHoraHi(this.editForm.horaInicio2Override);
      const hf2 = this.normalizarHoraHi(this.editForm.horaFin2Override);
      if (hi)  payload.hora_inicio_override   = hi;
      if (hf)  payload.hora_fin_override      = hf;
      if (hi2) payload.hora_inicio_override_2 = hi2;
      if (hf2) payload.hora_fin_override_2    = hf2;
    }

    const obs$ = this.editForm.idAsignacion
      ? this.asignacionService.updateAsignacion(this.editForm.idAsignacion, payload)
      : this.asignacionService.createAsignacion(payload);

    obs$.subscribe({
      next: (resp: any) => {
        this.mostrarAdvertencias(resp?.advertencias ?? resp?.data?.advertencias ?? resp?.advertencias);
        // Sincronizar hora extra (crear / modificar / quitar) tras guardar el turno
        this.sincronizarHoraExtra();
      },
      error: (err) => {
        this.isSavingDay = false;
        const msg = err?.error?.message || 'No se pudo guardar el día';
        this.toastError(msg);
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // VALIDACION INPUTS HORA EXTRA (formato 12h: hora 1-12, min 0-59)
  // ═══════════════════════════════════════════════════════════

  /**
   * Valida la hora extra MIENTRAS se escribe: solo digitos y tope 12.
   * Si el usuario escribe un numero mayor a 12 en la hora, lo limita a 12.
   */
  onHoraExtraInput(campo: 'horaExtraInicioH' | 'horaExtraInicioM' | 'horaExtraFinH' | 'horaExtraFinM'): void {
    let val = String((this.editForm as any)[campo] ?? '').replace(/\D/g, '');
    const esHora = campo.endsWith('H');
    if (val !== '') {
      let num = parseInt(val, 10);
      const max = esHora ? 12 : 59;
      if (num > max) num = max;
      // Para hora, minimo 1 solo cuando ya hay 2 digitos (permite escribir "1" antes de "12")
      if (esHora && num === 0 && val.length >= 2) num = 1;
      val = String(num);
    }
    (this.editForm as any)[campo] = val;
  }

  /**
   * Al perder el foco: rellena con cero. Hora "6" -> "06"; minutos vacios -> "00".
   */
  onHoraExtraBlur(campo: 'horaExtraInicioH' | 'horaExtraInicioM' | 'horaExtraFinH' | 'horaExtraFinM'): void {
    const esHora = campo.endsWith('H');
    let val = String((this.editForm as any)[campo] ?? '').replace(/\D/g, '');

    if (val === '') {
      // Minutos vacios -> 00. Hora vacia se deja vacia (placeholder --).
      (this.editForm as any)[campo] = esHora ? '' : '00';
      return;
    }

    let num = parseInt(val, 10);
    if (esHora) {
      if (num < 1) num = 1;
      if (num > 12) num = 12;
    } else {
      if (num > 59) num = 59;
    }
    (this.editForm as any)[campo] = num.toString().padStart(2, '0');
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITARIOS
  // ═══════════════════════════════════════════════════════════

  // ── Permisos ──────────────────────────────────────────────
  canCreate(): boolean { return this.permissionService.hasPermission('talhum-turnos-crear'); }
  canEdit(): boolean { return this.permissionService.hasPermission('talhum-turnos-editar'); }
  canDelete(): boolean { return this.permissionService.hasPermission('talhum-turnos-eliminar'); }
  canExport(): boolean { return this.permissionService.hasPermission('talhum-turnos-exportar'); }
  canUpload(): boolean { return this.permissionService.hasPermission('talhum-turnos-carga-masiva'); }
  canPublish(): boolean { return this.permissionService.hasPermission('talhum-turnos-publicar'); }
  canClose(): boolean { return this.permissionService.hasPermission('talhum-turnos-cerrar'); }
  canChangeShift(): boolean { return this.permissionService.hasPermission('talhum-turnos-cambio'); }

  // ── Jornada ────────────────────────────────────────────────
  /** Calcula el porcentaje de progreso de la jornada (total / max * 100) */
  getProgresoJornada(): number {
    if (!this.cuadro?.jornada_max?.horas_max_mes || !this.cuadro?.totales?.total) return 0;
    const pct = (this.cuadro.totales.total / this.cuadro.jornada_max.horas_max_mes) * 100;
    return Math.min(pct, 100);
  }

  tieneHoraExtra(fecha: string): boolean {
    if (!this.cuadro?.horas_extras?.registros) return false;
    return this.cuadro.horas_extras.registros.some((r: any) => r.fecha === fecha);
  }

  formatHoras(h?: number): string {
    const v = Number(h ?? 0);
    return `${v.toFixed(2)} h`;
  }

  /** Guarda la hora extra registrada en el modal */
  /**
   * Sincroniza la hora extra del dia tras guardar el turno. Maneja 3 casos:
   *  - CREAR: no habia y ahora hay valores en modo hora_extra/evento.
   *  - MODIFICAR: ya habia una -> se elimina la vieja y se crea la nueva.
   *  - QUITAR: ya habia una pero ahora esta en 'normal' o sin valores -> se elimina.
   * Como el backend no tiene PUT de hora extra, modificar = borrar + crear.
   */
  private sincronizarHoraExtra(): void {
    const idExistente = this.editForm.horaExtraId;
    const esExtra = this.editForm.tipoRegistro === 'hora_extra' || this.editForm.tipoRegistro === 'evento';
    const tieneValores = !!(this.editForm.horaExtraInicioH && this.editForm.horaExtraFinH);
    const debeExistir = esExtra && tieneValores;

    // Caso: quitar (habia una y ahora no debe existir) -> solo eliminar
    if (idExistente && !debeExistir) {
      this.http.delete<any>(`${environment.URL_SERVICIOS}/turnos/horas-extras/${idExistente}`).subscribe({
        next: () => this.finalizarGuardadoDia('Turno actualizado, hora extra eliminada'),
        error: () => this.finalizarGuardadoDia('Turno guardado, pero no se pudo eliminar la hora extra', true)
      });
      return;
    }

    // Caso: no debe existir y no habia nada -> nada que hacer
    if (!debeExistir) {
      this.finalizarGuardadoDia('Día actualizado');
      return;
    }

    // Caso: crear o modificar. Si habia una previa, eliminarla primero.
    const crear = () => this.crearHoraExtra();
    if (idExistente) {
      this.http.delete<any>(`${environment.URL_SERVICIOS}/turnos/horas-extras/${idExistente}`).subscribe({
        next: crear,
        error: crear // aunque falle el borrado, intentamos crear la nueva
      });
    } else {
      crear();
    }
  }

  /** Crea el registro de hora extra con los valores actuales del formulario. */
  private crearHoraExtra(): void {
    const convertir12a24 = (h: string, m: string, ampm: string): string => {
      let hour = parseInt(h || '0', 10);
      const min = parseInt(m || '0', 10);
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
    };

    const payload = {
      id_empleado: this.selectedEmpleado,
      id_cuadro: this.idCuadroActual,
      fecha: this.editForm.fecha,
      hora_inicio: convertir12a24(this.editForm.horaExtraInicioH, this.editForm.horaExtraInicioM, this.editForm.horaExtraAmpm),
      hora_fin: convertir12a24(this.editForm.horaExtraFinH, this.editForm.horaExtraFinM, this.editForm.horaExtraFinAmpm),
      tipo: this.editForm.tipoRegistro === 'evento' ? 'evento' : 'hora_extra',
      motivo: this.editForm.observacion || null,
    };

    this.http.post<any>(`${environment.URL_SERVICIOS}/turnos/horas-extras`, payload).subscribe({
      next: () => this.finalizarGuardadoDia('Turno y hora extra guardados'),
      error: () => this.finalizarGuardadoDia('Turno guardado, pero error al registrar la hora extra', true)
    });
  }

  /** Cierra el modal, muestra el mensaje y recarga el cuadro. */
  private finalizarGuardadoDia(mensaje: string, esAdvertencia = false): void {
    this.isSavingDay = false;
    this.showEditDialog = false;
    esAdvertencia ? this.toastWarn(mensaje) : this.toastOk(mensaje);
    this.cargarCuadro();
  }

  /** Indica si el dia abierto tiene una hora extra ya registrada. */
  get tieneHoraExtraRegistrada(): boolean {
    return this.editForm.horaExtraId != null;
  }

  /**
   * Limpia los campos de hora extra del formulario y vuelve a modo 'normal'.
   * Al guardar, la hora extra existente (si la habia) se eliminara.
   */
  limpiarHoraExtra(): void {
    this.editForm.tipoRegistro = 'normal';
    this.editForm.horaExtraInicioH = '';
    this.editForm.horaExtraInicioM = '';
    this.editForm.horaExtraFinH = '';
    this.editForm.horaExtraFinM = '';
    this.editForm.horaExtraAmpm = 'PM';
    this.editForm.horaExtraFinAmpm = 'PM';
  }

  trackByFecha(_: number, d: DiaCalendario) { return d.fecha; }

  private toIsoDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseIsoDate(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  private normalizarFecha(f: string): string {
    return (f || '').substring(0, 10);
  }

  // ═══════════════════════════════════════════════════════════
  // FRANJA NOCTURNA VIGENTE (parametros de jornada)
  // ═══════════════════════════════════════════════════════════

  /** Inicio de la jornada nocturna vigente (parametros de la empresa; 19:00 por defecto). */
  get nocturnoInicio(): string {
    const j: any = this.roster?.jornada ?? this.cuadro?.jornada_max;
    return (j?.jornada_nocturna_inicio as string | undefined)?.substring(0, 5) || '19:00';
  }

  private rangosDePlantilla(p: Plantilla): { inicio: string; fin: string }[] {
    const r = [{ inicio: p.hora_inicio, fin: p.hora_fin }];
    if (p.hora_inicio_2 && p.hora_fin_2) r.push({ inicio: p.hora_inicio_2, fin: p.hora_fin_2 });
    return r;
  }

  // ═══════════════════════════════════════════════════════════
  // CAMBIO DE TURNO (intercambio / cobertura)
  // ═══════════════════════════════════════════════════════════

  showCambioDialog = false;

  /** Solo con un empleado seleccionado y un turno (no descanso) en la fecha que se edita. */
  get puedeCambiarTurno(): boolean {
    return this.selectedEmpleados.length === 1 && !!this.idCuadroActual && !!this.editForm.idAsignacion && !this.cuadroBloqueado;
  }

  get origenCambio(): PersonaTurno | null {
    const emp = this.empleados.find(e => e.id === this.selectedEmpleado);
    return emp ? { id: emp.id, nombre: emp.nombre } : null;
  }

  /**
   * Personas del equipo para elegir como destino del cambio.
   * Excluye el origen. El backend valida si tienen turno ese día.
   */
  get personasUnidad(): PersonaTurno[] {
    const origenId = this.selectedEmpleado;
    return this.empleados
      .filter(e => e.id !== origenId)
      .map(e => ({ id: e.id, nombre: e.nombre }));
  }

  abrirCambioTurno(): void {
    this.showEditDialog = false;
    this.showCambioDialog = true;
  }

  onCambioRegistrado(r: ResultadoCambio): void {
    this.toastOk(r.mensaje);
    this.mostrarAdvertencias(r.advertencias);
    this.selectedEmpleados.forEach(id => this.cuadrosEmpleados.delete(id));
    this.cargarCuadro();
  }

  /** Muestra las advertencias de jornada que devuelve el backend (no bloquean el guardado). */
  private mostrarAdvertencias(avisos?: string[] | null): void {
    (avisos ?? []).forEach(a => this.toastWarn(a));
  }

  // ═══════════════════════════════════════════════════════════
  // VISTA DE EQUIPO (roster) E INTERACCION
  // ═══════════════════════════════════════════════════════════

  cambiarVista(v: VistaCuadro): void {
    if (this.vista === v) return;
    this.vista = v;
    localStorage.setItem('cuadro_turnos_vista', v);
    if (v === 'equipo') {
      this.cargarRoster();
    } else if (this.selectedEmpleados.length === 0 && this.empleados.length > 0) {
      // Para que el calendario no aparezca vacio, se abre con el primer miembro.
      this.seleccionarEmpleado(this.empleados[0]);
    }
  }

  cargarRoster(): void {
    if (!this.idCuadroActual) return;
    const idCuadro = this.idCuadroActual;
    this.cargandoRoster = true;
    this.rosterService.obtener(idCuadro).subscribe({
      next: data => {
        // Ignora respuestas de un cuadro anterior (cambio rapido de unidad o mes).
        if (idCuadro !== this.idCuadroActual) return;
        this.roster = data;
        this.estadoCuadro = data.cuadro.estado;
        this.cargandoRoster = false;
        this.programarGuiaInicial();
      },
      error: () => {
        this.cargandoRoster = false;
        this.toastError('No se pudo cargar el equipo');
      }
    });
  }

  irHoy(): void {
    const hoy = new Date();
    if (hoy.getFullYear() === this.selectedAnio && hoy.getMonth() + 1 === this.selectedMes) return;
    this.elegirPeriodo({ mes: hoy.getMonth() + 1, anio: hoy.getFullYear() });
  }

  elegirPeriodo(p: { mes: number; anio: number }): void {
    this.selectedMes = p.mes;
    this.selectedAnio = p.anio;
    this.mesAnioFecha = new Date(p.anio, p.mes - 1, 1);
    this.onMesAnioChange();
  }

  /** Clic en una celda del equipo: carga el mes de esa persona y abre el editor del dia. */
  abrirDesdeRoster(ev: CeldaRoster): void {
    if (!this.idCuadroActual) {
      this.toastWarn('El cuadro del periodo aun no esta listo. Intenta de nuevo en un momento.');
      return;
    }
    const { persona, dia } = ev;
    this.selectedEmpleados = [persona.id];
    this.cuadrosEmpleados.clear();

    this.calculoService.getCuadroMesEmpleado(persona.id, this.selectedAnio, this.selectedMes).subscribe({
      next: data => {
        this.cuadrosEmpleados.set(persona.id, { idCuadro: this.idCuadroActual, cuadro: data });
        this.cuadro = data;
        this.festivosMes = data.festivos || this.festivosMes;
        this.construirCalendario();
        const celda = this.calendario.find(x => x.esDelMes && x.fecha === dia.fecha);
        if (celda) this.abrirEdicion(celda);
      },
      error: () => this.toastError('No se pudieron cargar los turnos de la persona')
    });
  }

  /** Clic en el nombre dentro del equipo: abre su calendario del mes. */
  verCalendarioDe(persona: RosterPersona): void {
    this.vista = 'calendario';
    localStorage.setItem('cuadro_turnos_vista', 'calendario');
    this.selectedEmpleados = [];
    const emp = this.empleados.find(e => e.id === persona.id) ?? { id: persona.id, nombre: persona.nombre };
    this.seleccionarEmpleado(emp);
  }

  /** Celda del equipo resaltada mientras se edita. */
  get seleccionRoster(): { id: number; fecha: string } | null {
    return this.showEditDialog && this.selectedEmpleado && this.editForm.fecha
      ? { id: this.selectedEmpleado, fecha: this.editForm.fecha }
      : null;
  }

  private fmtHoras(n: number): string {
    return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + ' h';
  }

  /** Indicadores de la franja superior segun la vista. */
  get kpis(): IndicadorKpi[] {
    if (!this.unidadActual) return [];

    if (this.vista === 'equipo') {
      const r = this.roster;
      if (!r) return [];
      const habiles = r.dias.filter(d => !d.es_domingo && !d.es_festivo).length;
      return [
        { icono: 'bi bi-people', etiqueta: 'Personas', valor: String(r.resumen.personas), detalle: this.unidadActual.nombre, tono: 'info' },
        { icono: 'bi bi-clock-history', etiqueta: 'Horas programadas', valor: this.fmtHoras(r.resumen.horas_totales), detalle: 'Total del mes', tono: 'neutro' },
        {
          icono: 'bi bi-calendar-check', etiqueta: 'Días sin cobertura', valor: String(r.resumen.dias_sin_cobertura),
          detalle: `de ${habiles} días hábiles`, tono: r.resumen.dias_sin_cobertura ? 'aviso' : 'ok'
        },
        {
          icono: 'bi bi-exclamation-triangle', etiqueta: 'Alertas de jornada', valor: String(r.resumen.con_exceso),
          detalle: r.resumen.con_exceso ? 'Personas sobre la jornada semanal' : 'Sin excesos', tono: r.resumen.con_exceso ? 'alerta' : 'ok'
        }
      ];
    }

    const t = this.cuadro?.totales;
    if (!t) return [];
    const festivas = t.festivas + t.festivas_nocturnas;
    return [
      { icono: 'bi bi-clock-history', etiqueta: 'Total del mes', valor: this.fmtHoras(t.total), detalle: this.nombresSeleccionados, tono: 'info' },
      { icono: 'bi bi-sun', etiqueta: 'Normales', valor: this.fmtHoras(t.normales), tono: 'neutro' },
      { icono: 'bi bi-moon-stars', etiqueta: 'Nocturnas', valor: this.fmtHoras(t.nocturnas), tono: 'neutro' },
      { icono: 'bi bi-flag', etiqueta: 'Dominicales y festivas', valor: this.fmtHoras(festivas), tono: festivas ? 'aviso' : 'neutro' }
    ];
  }

  // ═══════════════════════════════════════════════════════════
  // GUIA INTERACTIVA (Driver.js)
  // ═══════════════════════════════════════════════════════════

  private guiaProgramada = false;

  /** Abre el recorrido guiado desde el boton «Guía». */
  iniciarGuia(): void {
    if (!this.tour.iniciar(pasosCuadro(this.vista), { id: GUIA_CUADRO })) {
      this.toastInfo('Selecciona una unidad funcional para ver la guía completa.');
    }
  }

  /** La primera vez que la persona entra con una unidad cargada, se muestra la guia. */
  private programarGuiaInicial(): void {
    if (this.guiaProgramada) return;
    this.guiaProgramada = true;
    setTimeout(() => {
      if (!this.showSelectorUnidad) this.tour.iniciarSiPrimeraVez(GUIA_CUADRO, pasosCuadro(this.vista));
    }, 900);
  }

  refrescarPagina(): void {
    window.location.reload();
  }

  // ═══════════════════════════════════════════════════════════
  // ELIMINAR CUADRO COMPLETO
  // ═══════════════════════════════════════════════════════════

  async eliminarCuadroCompleto(): Promise<void> {
    if (!this.selectedEmpleados.length) {
      this.toastWarn('Selecciona al menos un empleado primero');
      return;
    }

    const nombres = this.nombresSeleccionados;
    const okDel = await this.jadeConfirm.pedir({
      titulo: 'Eliminar todos los turnos',
      mensaje: `¿Eliminar todos los turnos de ${this.selectedMes}/${this.selectedAnio} para: ${nombres}?`,
      detalle: 'Esta acción no se puede deshacer.',
      tono: 'danger',
      labelAceptar: 'Sí, eliminar todo',
    });
    if (!okDel) return;
  }

  // ═══════════════════════════════════════════════════════════
  // SINCRONIZAR FESTIVOS
  // ═══════════════════════════════════════════════════════════

  async sincronizarFestivos(): Promise<void> {
    const okFest = await this.jadeConfirm.pedir({
      titulo: 'Sincronizar festivos',
      mensaje: '¿Sincronizar los festivos desde la API externa?',
      detalle: 'Esto puede tomar unos segundos.',
      tono: 'info',
      labelAceptar: 'Sincronizar',
    });
    if (!okFest) {
      return;
    }

    this.isLoading = true;
    this.calculoService.sincronizarFestivos(this.selectedAnio)
      .subscribe({
        next: (response) => {
          this.isLoading = false;
          const data = response.data as any;
          this.toastOk(`Festivos sincronizados: ${data?.insertados ?? 0} nuevos, ${data?.actualizados ?? 0} actualizados`);
          // Recargar festivos después de sincronizar
          this.cargarFestivosYConstruirCalendario();
        },
        error: (err) => {
          this.isLoading = false;
          this.toastError('Error al sincronizar festivos: ' + (err?.error?.message || 'Error desconocido'));
        }
      });
  }

  testConexionAPI(): void {
    this.calculoService.testConexionFestivos()
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.toastOk('Conexión exitosa con API de festivos');
          } else {
            this.toastError(response.message);
          }
        },
        error: (err) => {
          this.toastError('Error de conexión: ' + (err?.error?.message || 'Error desconocido'));
        }
      });
  }

  private toastOk(detail: string)    { this.message.add({ severity: 'success', summary: 'Éxito', detail }); }
  private toastError(detail: string) { this.message.add({ severity: 'error',   summary: 'Error',  detail }); }
  private toastWarn(detail: string)  { this.message.add({ severity: 'warn',    summary: 'Aviso',  detail }); }
  private toastInfo(detail: string)  { this.message.add({ severity: 'info',    summary: 'Info',   detail }); }

  // ═══════════════════════════════════════════════════════════
  // FRECUENCIA — Programación recurrente de turnos
  // ═══════════════════════════════════════════════════════════

  /** Opciones para el dropdown de tipo de frecuencia */
  tipoFrecuenciaOptions = [
    { label: 'Sin programación', value: 'sin_programacion' },
    { label: 'Por número de días', value: 'por_numero_dias' },
    { label: 'Por días de la semana', value: 'por_dias_semana' },
    { label: 'Días del mes', value: 'dias_del_mes' },
  ];

  /** Checkboxes de días de la semana */
  diasSemanaCheckboxes = [
    { label: 'Dom', value: 0 },
    { label: 'Lun', value: 1 },
    { label: 'Mar', value: 2 },
    { label: 'Mié', value: 3 },
    { label: 'Jue', value: 4 },
    { label: 'Vie', value: 5 },
    { label: 'Sáb', value: 6 },
  ];

  /** Opciones de días del mes (1-31) */
  diasMesOpciones: number[] = Array.from({ length: 31 }, (_, i) => i + 1);

  /** Formulario de frecuencia */
  frecuenciaForm = this.emptyFrecuenciaForm();

  /** Estado de generación */
  isGenerandoFrecuencia = false;

  /** Resultado de previsualización */
  previsualizacionFrecuencia: PrevisualizarResponse | null = null;

  emptyFrecuenciaForm() {
    return {
      tipo_frecuencia: 'sin_programacion' as string,
      cada_n_dias: 1,
      dias_semana: [] as number[],
      dias_mes: [] as number[],
      fecha_inicio: '',
      fecha_fin: '',
      incluir_festivos: false,
      incluir_dominicales: false,
    };
  }

  /** Reset al cambiar tipo de frecuencia */
  onTipoFrecuenciaChange(): void {
    this.frecuenciaForm.cada_n_dias = 1;
    this.frecuenciaForm.dias_semana = [];
    this.frecuenciaForm.dias_mes = [];
    this.previsualizacionFrecuencia = null;
  }

  /** Toggle un día de la semana en el array */
  toggleDiaSemana(dia: number): void {
    const idx = this.frecuenciaForm.dias_semana.indexOf(dia);
    if (idx >= 0) {
      this.frecuenciaForm.dias_semana.splice(idx, 1);
    } else {
      this.frecuenciaForm.dias_semana.push(dia);
    }
    this.previsualizacionFrecuencia = null;
  }

  /** Toggle un día del mes en el array */
  toggleDiaMes(dia: number): void {
    const idx = this.frecuenciaForm.dias_mes.indexOf(dia);
    if (idx >= 0) {
      this.frecuenciaForm.dias_mes.splice(idx, 1);
    } else {
      this.frecuenciaForm.dias_mes.push(dia);
    }
    this.previsualizacionFrecuencia = null;
  }

  /** Previsualizar las fechas que se generarían (uso interno/futuro) */
  previsualizarFrecuencia(): void {
    // Método mantenido por compatibilidad pero no se expone en UI
  }

  /** @deprecated Usar guardarConFrecuencia() vía "Guardar cambios" */
  generarFrecuencia(): void {
    this.guardarConFrecuencia();
  }

  /** Guardar con frecuencia: genera turnos recurrentes desde el botón "Guardar cambios" */
  private guardarConFrecuencia(): void {
    if (!this.validarFrecuenciaForm()) return;
    if (!this.selectedEmpleados.length) {
      this.toastWarn('Selecciona al menos un empleado');
      return;
    }
    if (!this.editForm.idPlantilla && !this.editForm.esDescanso) {
      this.toastWarn('Selecciona un turno/plantilla primero');
      return;
    }

    this.isSavingDay = true;
    this.isGenerandoFrecuencia = true;

    const total = this.selectedEmpleados.length;
    let completados = 0;
    let totalOk = 0;
    let totalErr = 0;

    this.selectedEmpleados.forEach(idEmpleado => {
      this.frecuenciaService.generarDirecto({
        id_empleado: idEmpleado,
        id_plantilla: this.editForm.idPlantilla!,
        tipo_frecuencia: this.frecuenciaForm.tipo_frecuencia as any,
        cada_n_dias: this.frecuenciaForm.cada_n_dias,
        dias_semana: this.frecuenciaForm.dias_semana.length ? this.frecuenciaForm.dias_semana : undefined,
        dias_mes: this.frecuenciaForm.dias_mes.length ? this.frecuenciaForm.dias_mes : undefined,
        fecha_inicio: this.frecuenciaForm.fecha_inicio,
        fecha_fin: this.frecuenciaForm.fecha_fin,
        incluir_festivos: this.frecuenciaForm.incluir_festivos,
        incluir_dominicales: this.frecuenciaForm.incluir_festivos, // mismo valor
        es_descanso: this.editForm.esDescanso,
        hora_inicio_override: this.normalizarHoraHi(this.editForm.horaInicioOverride),
        hora_fin_override: this.normalizarHoraHi(this.editForm.horaFinOverride),
        observacion: this.editForm.observacion || undefined,
      }).subscribe({
        next: (res) => {
          completados++;
          totalOk += res?.data?.total_ok ?? 0;
          totalErr += res?.data?.total_err ?? 0;
          if (completados === total) this.finalizarGeneracionFrecuencia(totalOk, totalErr);
        },
        error: (err) => {
          completados++;
          totalErr++;
          if (completados === total) this.finalizarGeneracionFrecuencia(totalOk, totalErr);
        }
      });
    });
  }

  private finalizarGeneracionFrecuencia(ok: number, err: number): void {
    this.isGenerandoFrecuencia = false;
    this.isSavingDay = false;
    this.showEditDialog = false;
    if (err === 0) {
      this.toastOk(`${ok} turnos generados exitosamente`);
    } else {
      this.toastWarn(`${ok} turnos generados, ${err} con error`);
    }
    // Recargar el cuadro
    this.cargarCuadro();
  }

  /** Validación básica del formulario de frecuencia */
  private validarFrecuenciaForm(): boolean {
    if (!this.frecuenciaForm.tipo_frecuencia || this.frecuenciaForm.tipo_frecuencia === 'sin_programacion') {
      this.toastWarn('Selecciona un tipo de frecuencia');
      return false;
    }
    if (!this.frecuenciaForm.fecha_inicio || !this.frecuenciaForm.fecha_fin) {
      this.toastWarn('Indica las fechas de inicio y fin');
      return false;
    }
    if (this.frecuenciaForm.fecha_fin < this.frecuenciaForm.fecha_inicio) {
      this.toastWarn('La fecha fin debe ser posterior a la fecha inicio');
      return false;
    }
    if (this.frecuenciaForm.tipo_frecuencia === 'por_dias_semana' && !this.frecuenciaForm.dias_semana.length) {
      this.toastWarn('Selecciona al menos un día de la semana');
      return false;
    }
    if (this.frecuenciaForm.tipo_frecuencia === 'dias_del_mes' && !this.frecuenciaForm.dias_mes.length) {
      this.toastWarn('Selecciona al menos un día del mes');
      return false;
    }
    return true;
  }

  // ═══════════════════════════════════════════════════════════
  // CARGA MASIVA — Excel
  // ═══════════════════════════════════════════════════════════

  showCargaMasivaDialog = false;
  archivoSeleccionado: File | null = null;
  isImporting = false;
  resultadoImportacion: { exitosas: number; errores: { fila: number; mensaje: string }[] } | null = null;

  /** Descarga el formato Excel pre-llenado */
  descargarFormatoExcel(): void {
    if (!this.selectedUnidad) {
      this.toastWarn('Selecciona una unidad funcional primero');
      return;
    }
    this.cargaMasivaService.descargarFormato(this.selectedUnidad, this.selectedAnio, this.selectedMes);
    this.toastOk('Descargando formato...');
  }

  /** Evento cuando el usuario selecciona un archivo */
  onArchivoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.archivoSeleccionado = input.files[0];
      this.resultadoImportacion = null;
    }
  }

  /** Elimina el archivo seleccionado */
  eliminarArchivoSeleccionado(): void {
    this.archivoSeleccionado = null;
    this.resultadoImportacion = null;
  }

  /** Ejecuta la importación del archivo */
  ejecutarImportacion(): void {
    if (!this.archivoSeleccionado || !this.selectedUnidad) return;

    this.isImporting = true;
    this.resultadoImportacion = null;

    this.cargaMasivaService.importar(
      this.archivoSeleccionado,
      this.selectedUnidad,
      this.selectedAnio,
      this.selectedMes
    ).subscribe({
      next: (res) => {
        this.isImporting = false;
        this.resultadoImportacion = res.data || { exitosas: 0, errores: [] };

        if (this.resultadoImportacion!.exitosas > 0) {
          this.toastOk(`${this.resultadoImportacion!.exitosas} turnos importados`);
          this.cargarCuadro();
          // Si no hay errores → cerrar y limpiar modal automáticamente
          if (!this.resultadoImportacion!.errores?.length) {
            this.cerrarCargaMasiva();
          }
        }
        if (this.resultadoImportacion!.errores?.length) {
          this.toastWarn(`${this.resultadoImportacion!.errores.length} errores encontrados`);
        }
      },
      error: (err) => {
        this.isImporting = false;
        this.toastError(err?.error?.message || 'Error al importar archivo');
      }
    });
  }

  /** Cierra el dialog de carga masiva */
  cerrarCargaMasiva(): void {
    this.showCargaMasivaDialog = false;
    this.archivoSeleccionado = null;
    this.resultadoImportacion = null;
  }
  // ═══════════════════════════════════════════════════════
  // ASIGNACIÓN MÚLTIPLE (BULK)
  // ═══════════════════════════════════════════════════════

  abrirNovedad(dia: DiaCalendario): void {
    if (!this.selectedEmpleados.length || !this.idCuadroActual) return;
    const empId   = this.selectedEmpleados[0];
    const empObj  = this.empleados.find(e => e.id === empId);
    const entry   = this.cuadrosEmpleados.get(empId);
    const cuadroArr: any[] = entry?.cuadro ? (Array.isArray(entry.cuadro) ? entry.cuadro : entry.cuadro.turnos ?? []) : [];
    const turno   = cuadroArr.find((tt: any) => tt.fecha?.substring(0, 10) === dia.fecha);
    this.novedadCtx = {
      idCuadro:        this.idCuadroActual,
      idAsignacion:    turno?.id ?? turno?.idAsignacion ?? null,
      idEmpleado:      empId,
      nombreEmpleado:  empObj?.nombre ?? 'Empleado',
      fecha:           dia.fecha,
      tieneAsignacion: !!(turno?.idAsignacion || turno?.id),
    };
    this.showNovedadDialog = true;
  }

    abrirCambioDesdeContexto(dia: DiaCalendario): void {
    this.seleccionarDia(dia);
    setTimeout(() => this.abrirCambioTurno(), 50);
  }

  abrirBulkDialog(): void {
    if (!this.selectedEmpleados.length) {
      this.toastWarn('Selecciona al menos un empleado');
      return;
    }
    // Construir lista de días del mes con estado actual
    const empId = this.selectedEmpleados[0];
    const cuadro = this.cuadrosEmpleados.get(empId);
    const LETRAS = ['Do','Lu','Ma','Mi','Ju','Vi','Sa'];
    this.diasBulk = this.calendario.filter(d => d.esDelMes).map(d => {
      const cuadroEmp = this.cuadrosEmpleados.get(empId);
      const cuadroArr: any[] = cuadroEmp ? (Array.isArray(cuadroEmp) ? cuadroEmp : cuadroEmp.cuadro ?? []) : [];
      const turno = cuadroArr.find((tt: any) => tt.fecha === d.fecha);
      const dow = new Date(d.fecha + 'T00:00:00').getDay();
      return {
        fecha: d.fecha,
        numero: d.numero,
        letra: LETRAS[dow],
        esFestivo: d.esFestivo,
        esDomingo: d.esDomingo,
        tieneAsignacion: !!(turno && (turno.idAsignacion || turno.esDescanso)),
        codigoTurno: turno?.plantilla?.codigo ?? (turno?.esDescanso ? 'D' : undefined),
        colorTurno: turno?.plantilla?.color_hex ?? undefined,
      } as DiaSeleccion;
    });
    this.showBulkDialog = true;
  }

  async aplicarBulk(payload: BulkPayload): Promise<void> {
    if (!payload.fechas.length) return;
    this.showBulkDialog = false;
    const empIds = this.selectedEmpleados;
    const ok = await this.jadeConfirm.pedir({
      titulo: 'Confirmar asignación múltiple',
      mensaje: `¿Aplicar ${payload.esDescanso ? 'descanso' : 'turno seleccionado'} a ${payload.fechas.length} día(s) para ${empIds.length} persona(s)?`,
      detalle: 'Los turnos existentes en esos días serán reemplazados.',
      tono: 'warning',
      labelAceptar: 'Aplicar',
    });
    if (!ok) return;
    this.isLoading = true;
    let pendientes = payload.fechas.length * empIds.length;
    let errores = 0;
    for (const idEmpleado of empIds) {
      for (const fecha of payload.fechas) {
        const body: any = {
          id_empleado: idEmpleado,
          fecha,
          id_cuadro: this.idCuadroActual,
          es_descanso: payload.esDescanso,
          id_plantilla: payload.esDescanso ? null : payload.idPlantilla,
        };
        this.asignacionService.createAsignacion(body).subscribe({
          next: () => { pendientes--; if (pendientes === 0) this.onBulkDone(errores); },
          error: () => { errores++; pendientes--; if (pendientes === 0) this.onBulkDone(errores); },
        });
      }
    }
  }

  private onBulkDone(errores: number): void {
    this.isLoading = false;
    if (errores > 0) this.toastWarn(`Aplicado con ${errores} errores`);
    else this.toastOk('Turnos aplicados correctamente');
    this.selectedEmpleados.forEach(id => this.cargarCuadroEmpleado(id));
  }


}
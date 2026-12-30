import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { fechaCorta } from '../gp-fechas';
import { ESTADOS, ETIQUETA_PRIORIDAD, EstadoTarea, PRIORIDADES, PrioridadTarea, TareaGp } from '../gestor-proyectos.models';
import { GpAvataresComponent } from '../ui/gp-avatares.component';
import { GpEstadoComponent, GpPrioridadComponent } from '../ui/gp-insignias.component';
import { GpPersonaComponent } from '../ui/gp-persona.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

type Pestana = 'todas' | 'activas' | 'pendientes' | 'terminadas';
type Columna = 'titulo' | 'estado' | 'asignado' | 'prioridad' | 'proyecto' | 'fecha_vencimiento';

const PESTANAS: Record<Pestana, EstadoTarea[]> = {
  todas: ESTADOS,
  activas: ['en_progreso', 'en_revision', 'bloqueada'],
  pendientes: ['pendiente'],
  terminadas: ['hecha']
};

const NOMBRE_VISTA: Record<string, string | undefined> = {
  asignadas: 'Asignadas a mí',
  activas: 'En curso',
  semana: 'Próximos 7 días',
  vencidas: 'Vencidas'
};

/** Lista de tareas del equipo con subtareas desplegables. */
@Component({
  selector: 'app-tareas-gestor-proyectos',
  standalone: true,
  imports: [GpAvataresComponent, GpEstadoComponent, GpPrioridadComponent, GpPersonaComponent, GpSelectComponent],
  templateUrl: './tareas.component.html',
  styleUrl: './tareas.component.css'
})
export class TareasGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);
  private readonly router = inject(Router);

  readonly prioridades = PRIORIDADES;
  readonly etiquetaPrioridad = ETIQUETA_PRIORIDAD;
  readonly opcionesPrioridad: OpcionSelectGp[] = [
    { valor: null, nombre: 'Toda prioridad' },
    ...PRIORIDADES.map(p => ({ valor: p, nombre: ETIQUETA_PRIORIDAD[p] }))
  ];
  readonly opcionesFilas: OpcionSelectGp[] = [15, 30, 60].map(n => ({ valor: n, nombre: String(n) }));
  readonly opcionesProyecto = computed<OpcionSelectGp[]>(() => [
    { valor: null, nombre: 'Todos los proyectos' },
    ...(this.estado.catalogos()?.proyectos ?? []).map(p => ({ valor: p.id, nombre: p.nombre, color: p.color }))
  ]);
  readonly fechaCorta = fechaCorta;
  readonly pestanas: Array<{ id: Pestana; nombre: string }> = [
    { id: 'todas', nombre: 'Todas' },
    { id: 'activas', nombre: 'En curso' },
    { id: 'pendientes', nombre: 'Pendientes' },
    { id: 'terminadas', nombre: 'Terminadas' }
  ];
  readonly columnas: Array<{ id: Columna; nombre: string }> = [
    { id: 'titulo', nombre: 'Tarea' },
    { id: 'estado', nombre: 'Estado' },
    { id: 'asignado', nombre: 'Responsable' },
    { id: 'prioridad', nombre: 'Prioridad' },
    { id: 'proyecto', nombre: 'Proyecto' },
    { id: 'fecha_vencimiento', nombre: 'Vence' }
  ];

  readonly vista = signal<string | null>(null);
  readonly tareas = signal<TareaGp[]>([]);
  readonly cargando = signal(true);
  readonly pestana = signal<Pestana>('todas');
  readonly buscar = signal('');
  readonly idProyecto = signal<number | null>(null);
  readonly idPersona = signal<number | null>(null);
  readonly prioridad = signal<PrioridadTarea | null>(null);
  readonly orden = signal<{ columna: Columna; asc: boolean } | null>(null);
  readonly abiertas = signal<ReadonlySet<number>>(new Set());
  readonly pagina = signal(0);
  readonly porPagina = signal(15);

  readonly nombreVista = computed(() => NOMBRE_VISTA[this.vista() ?? ''] ?? null);
  readonly hayFiltros = computed(() =>
    !!(this.buscar() || this.idProyecto() || this.idPersona() || this.prioridad() || this.vista()));

  private readonly filtradas = computed(() => {
    const texto = this.buscar().trim().toLowerCase();
    return this.tareas().filter(t =>
      (!this.idProyecto() || t.id_proyecto === this.idProyecto()) &&
      (!this.idPersona() || t.id_responsables.includes(this.idPersona()!)) &&
      (!this.prioridad() || t.prioridad === this.prioridad()) &&
      (!texto || `${t.codigo} ${t.titulo}`.toLowerCase().includes(texto))
    );
  });

  readonly conteos = computed(() => {
    const lista = this.filtradas();
    return Object.fromEntries(
      Object.entries(PESTANAS).map(([id, estados]) => [id, lista.filter(t => estados.includes(t.estado)).length])
    ) as Record<Pestana, number>;
  });

  /** Tareas de primer nivel; una subtarea aparece sola si su tarea principal quedó fuera del filtro. */
  readonly raices = computed(() => {
    const lista = this.filtradas().filter(t => PESTANAS[this.pestana()].includes(t.estado));
    const presentes = new Set(lista.map(t => t.id));
    const raices = lista.filter(t => !t.id_tarea_padre || !presentes.has(t.id_tarea_padre));
    const orden = this.orden();
    if (!orden) {
      return raices;
    }
    const valor = (t: TareaGp): string | number | null =>
      orden.columna === 'estado' ? ESTADOS.indexOf(t.estado)
        : orden.columna === 'prioridad' ? PRIORIDADES.indexOf(t.prioridad)
          : t[orden.columna];
    return [...raices].sort((a, b) => {
      const [x, y] = [valor(a), valor(b)];
      if (x === null || y === null) {
        return x === y ? 0 : x === null ? 1 : -1;
      }
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
      return orden.asc ? r : -r;
    });
  });

  readonly paginas = computed(() => Math.max(1, Math.ceil(this.raices().length / this.porPagina())));
  readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas() - 1));

  readonly filas = computed(() => {
    const inicio = this.paginaActual() * this.porPagina();
    return this.raices().slice(inicio, inicio + this.porPagina()).flatMap(tarea => {
      const hijas = this.tareas().filter(t => t.id_tarea_padre === tarea.id);
      const abierta = this.abiertas().has(tarea.id);
      return [
        { tarea, nivel: 0, hijas: hijas.length, abierta },
        ...(abierta ? hijas.map(h => ({ tarea: h, nivel: 1, hijas: 0, abierta: false })) : [])
      ];
    });
  });

  constructor() {
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.vista.set(params.get('vista'));
      this.pestana.set('todas');
      this.pagina.set(0);
      this.cargar();
    });
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  cambiarPestana(pestana: Pestana): void {
    const recargar = (pestana === 'terminadas') !== (this.pestana() === 'terminadas');
    this.pestana.set(pestana);
    this.pagina.set(0);
    if (recargar) {
      this.cargar();
    }
  }

  cargar(): void {
    const vista = this.vista();
    const terminadas = this.pestana() === 'terminadas';
    this.api.tareas(terminadas ? { estado: 'hecha' } : { vista, abiertas: 1 }).subscribe({
      next: tareas => {
        if (vista === this.vista() && terminadas === (this.pestana() === 'terminadas')) {
          this.tareas.set(tareas);
          this.cargando.set(false);
        }
      },
      error: err => {
        this.cargando.set(false);
        this.estado.error(err, 'No se pudieron cargar las tareas.');
      }
    });
  }

  ordenar(columna: Columna): void {
    this.orden.update(o => (o?.columna === columna ? (o.asc ? { columna, asc: false } : null) : { columna, asc: true }));
  }

  alternar(id: number): void {
    this.abiertas.update(actual => {
      const nuevo = new Set(actual);
      if (!nuevo.delete(id)) {
        nuevo.add(id);
      }
      return nuevo;
    });
  }

  completar(tarea: TareaGp): void {
    if (!this.estado.puedeEditar(tarea)) {
      return;
    }
    const hecha = tarea.estado === 'hecha';
    this.estado.actualizar(tarea.id, { estado: hecha ? 'pendiente' : 'hecha' }, `${tarea.codigo} ${hecha ? 'reabierta' : 'completada'}.`);
  }

  agregarSubtarea(tarea: TareaGp): void {
    this.abiertas.update(actual => new Set(actual).add(tarea.id));
    this.estado.nuevaTarea({ id_tarea_padre: tarea.id, id_proyecto: tarea.id_proyecto, id_responsables: tarea.id_responsables });
  }

  limpiar(): void {
    this.buscar.set('');
    this.idProyecto.set(null);
    this.idPersona.set(null);
    this.prioridad.set(null);
    this.pagina.set(0);
    if (this.vista()) {
      this.router.navigate([], { queryParams: {} });
    }
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { fechaCorta } from '../gp-fechas';
import { ESTADOS, ETIQUETA_ESTADO, EstadoTarea, TareaGp } from '../gestor-proyectos.models';
import { GpAvataresComponent } from '../ui/gp-avatares.component';
import { GpAnilloComponent, GpEstadoComponent, GpPrioridadComponent } from '../ui/gp-insignias.component';
import { GpPersonaComponent } from '../ui/gp-persona.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

const HECHAS_VISIBLES = 15;

/** Tablero por estado: las tarjetas se arrastran entre columnas. */
@Component({
  selector: 'app-tablero-gestor-proyectos',
  standalone: true,
  imports: [GpAvataresComponent, GpEstadoComponent, GpPrioridadComponent, GpAnilloComponent, GpPersonaComponent, GpSelectComponent],
  templateUrl: './tablero.component.html',
  styleUrl: './tablero.component.css'
})
export class TableroGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);

  readonly etiquetaEstado = ETIQUETA_ESTADO;
  readonly opcionesProyecto = computed<OpcionSelectGp[]>(() => [
    { valor: null, nombre: 'Todos los proyectos' },
    ...(this.estado.catalogos()?.proyectos ?? []).map(p => ({ valor: p.id, nombre: p.nombre, color: p.color }))
  ]);
  readonly fechaCorta = fechaCorta;

  readonly tareas = signal<TareaGp[]>([]);
  readonly cargando = signal(true);
  readonly buscar = signal('');
  readonly idProyecto = signal<number | null>(null);
  readonly idPersona = signal<number | null>(null);
  readonly verHechas = signal(false);
  readonly todasHechas = signal(false);
  readonly arrastrada = signal<TareaGp | null>(null);
  readonly destino = signal<EstadoTarea | null>(null);

  private readonly filtradas = computed(() => {
    const texto = this.buscar().trim().toLowerCase();
    return this.tareas().filter(t =>
      (!this.idProyecto() || t.id_proyecto === this.idProyecto()) &&
      (!this.idPersona() || t.id_responsables.includes(this.idPersona()!)) &&
      (!texto || `${t.codigo} ${t.titulo}`.toLowerCase().includes(texto))
    );
  });
  readonly total = computed(() => this.filtradas().length);

  readonly columnas = computed(() =>
    ESTADOS.map(id => {
      let tareas = this.filtradas().filter(t => t.estado === id);
      const total = tareas.length;
      if (id === 'hecha') {
        tareas = this.verHechas()
          ? [...tareas].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
          : [];
        if (this.verHechas() && !this.todasHechas()) {
          tareas = tareas.slice(0, HECHAS_VISIBLES);
        }
      }
      return { id, tareas, total, ocultas: total - tareas.length };
    })
  );

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  cargar(): void {
    const verHechas = this.verHechas();
    this.api.tareas(verHechas ? {} : { abiertas: 1 }).subscribe({
      next: tareas => {
        if (verHechas === this.verHechas()) {
          this.tareas.set(tareas);
          this.cargando.set(false);
        }
      },
      error: err => {
        this.cargando.set(false);
        this.estado.error(err, 'No se pudo cargar el tablero.');
      }
    });
  }

  tomar(evento: DragEvent, tarea: TareaGp): void {
    evento.dataTransfer?.setData('text/plain', tarea.codigo);
    this.arrastrada.set(tarea);
  }

  sobre(evento: DragEvent, columna: EstadoTarea): void {
    if (this.arrastrada()) {
      evento.preventDefault();
      this.destino.set(columna);
    }
  }

  pedirHechas(): void {
    this.verHechas.set(true);
    this.cargar();
  }

  soltar(evento: DragEvent, columna: EstadoTarea): void {
    evento.preventDefault();
    const tarea = this.arrastrada();
    this.terminar();
    if (tarea && tarea.estado !== columna && this.estado.puedeEditar(tarea)) {
      this.tareas.update(lista => lista.map(t => (t.id === tarea.id ? { ...t, estado: columna } : t)));
      this.estado.actualizar(tarea.id, { estado: columna }, `${tarea.codigo} pasó a ${ETIQUETA_ESTADO[columna]}.`);
    }
  }

  terminar(): void {
    this.arrastrada.set(null);
    this.destino.set(null);
  }
}

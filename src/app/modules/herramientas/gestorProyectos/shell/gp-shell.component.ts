import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewEncapsulation, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, of, switchMap, catchError, takeUntil } from 'rxjs';
import { SidebarService } from '../../../../complements/shared/sidebar/sidebar.service';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { TareaGp, VistasGp } from '../gestor-proyectos.models';
import { GpEstadoComponent } from '../ui/gp-insignias.component';
import { GpTareaPanelComponent } from '../panel/gp-tarea-panel.component';

@Component({
  selector: 'gp-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, GpEstadoComponent, GpTareaPanelComponent],
  templateUrl: './gp-shell.component.html',
  styleUrl: './gp-shell.component.css',
  // Los estilos viven bajo .gp y alcanzan a todas las pantallas del módulo.
  encapsulation: ViewEncapsulation.None
})
export class GpShellComponent implements OnInit, OnDestroy {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);
  private readonly sidebar = inject(SidebarService);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private readonly destruir = new Subject<void>();
  private readonly texto = new Subject<string>();

  readonly buscador = signal(false);
  readonly resultados = signal<TareaGp[]>([]);
  readonly seleccion = signal(0);

  readonly secciones = [
    { ruta: 'inicio', codigo: 'HERR-GP-INICIO', nombre: 'Inicio', icono: 'bi-house' },
    { ruta: 'mis-tareas', codigo: 'HERR-GP-MIS', nombre: 'Mis tareas', icono: 'bi-bar-chart-steps' },
    { ruta: 'tareas', codigo: 'HERR-GP-TAREAS', nombre: 'Equipo', icono: 'bi-list-check' },
    { ruta: 'tablero', codigo: 'HERR-GP-TABLERO', nombre: 'Tablero', icono: 'bi-kanban' },
    { ruta: 'calendario', codigo: 'HERR-GP-CALENDARIO', nombre: 'Calendario', icono: 'bi-calendar3' },
    { ruta: 'actividad', codigo: 'HERR-GP-ACTIVIDAD', nombre: 'Actividad', icono: 'bi-activity' },
    { ruta: 'reportes', codigo: 'HERR-GP-REPORTES', nombre: 'Analítica', icono: 'bi-graph-up' },
    { ruta: 'configuracion', codigo: 'HERR-GP', nombre: 'Configuración', icono: 'bi-gear' }
  ].filter(s => this.sidebar.tieneAccesoModulo(s.codigo));

  readonly vistas: Array<{ id: keyof VistasGp; nombre: string; icono: string; color: string }> = this.sidebar.tieneAccesoModulo('HERR-GP-TAREAS')
    ? [
        { id: 'asignadas', nombre: 'Asignadas a mí', icono: 'bi-person-circle', color: '#10b981' },
        { id: 'activas', nombre: 'En curso', icono: 'bi-grid', color: '#8b5cf6' },
        { id: 'semana', nombre: 'Próximos 7 días', icono: 'bi-calendar-week', color: '#f59e0b' },
        { id: 'vencidas', nombre: 'Vencidas', icono: 'bi-exclamation-triangle', color: '#ef4444' }
      ]
    : [];

  ngOnInit(): void {
    this.estado.cargarCatalogos();
    this.texto.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(buscar => buscar.trim().length < 2 || !this.estado.puedeVerTareas()
        ? of([])
        : this.api.tareas({ buscar, limite: 12 }).pipe(catchError(() => of([])))),
      takeUntil(this.destruir)
    ).subscribe(tareas => {
      this.resultados.set(tareas);
      this.seleccion.set(0);
    });
  }

  ngOnDestroy(): void {
    this.estado.cerrarPanel();
    this.destruir.next();
    this.destruir.complete();
  }

  @HostListener('document:keydown', ['$event'])
  atajos(evento: KeyboardEvent): void {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      if (this.estado.puedeVerTareas()) {
        this.abrirBuscador();
      }
    } else if (evento.key === 'Escape') {
      if (document.querySelector('.gp-select-menu, .gp-fecha-menu')) {
        return;
      }
      if (this.buscador()) {
        this.buscador.set(false);
      } else {
        this.estado.cerrarPanel();
      }
    }
  }

  abrirBuscador(): void {
    this.resultados.set([]);
    this.texto.next('');
    this.buscador.set(true);
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  buscar(texto: string): void {
    this.texto.next(texto);
  }

  teclaBuscador(evento: KeyboardEvent): void {
    const total = this.resultados().length;
    if (!total) {
      return;
    }
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      this.seleccion.update(i => (i + (evento.key === 'ArrowDown' ? 1 : total - 1)) % total);
    } else if (evento.key === 'Enter') {
      this.abrirResultado(this.resultados()[this.seleccion()]);
    }
  }

  abrirResultado(tarea: TareaGp): void {
    this.buscador.set(false);
    this.estado.abrirTarea(tarea.id);
  }
}

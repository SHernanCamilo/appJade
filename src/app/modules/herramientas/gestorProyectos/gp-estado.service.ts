import { Injectable, computed, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { GestorProyectosService } from './gestor-proyectos.service';
import { AccionGp, CatalogosGp, TareaGp } from './gestor-proyectos.models';

export interface AvisoGp {
  id: number;
  texto: string;
  tipo: 'ok' | 'error';
}

/** Panel lateral: una tarea existente o los valores iniciales de una nueva. */
export type PanelGp = { id: number } | { nueva: Partial<TareaGp> };

/** Estado compartido por las pantallas del Gestor de Proyectos. */
@Injectable({ providedIn: 'root' })
export class GpEstadoService {
  readonly catalogos = signal<CatalogosGp | null>(null);
  readonly panel = signal<PanelGp | null>(null);
  readonly avisos = signal<AvisoGp[]>([]);
  readonly vistas = computed(() => this.catalogos()?.vistas);

  private readonly cambiosSubject = new Subject<void>();
  /** Emite cuando cambia una tarea o un proyecto, para que cada pantalla recargue. */
  readonly cambios$ = this.cambiosSubject.asObservable();

  private siguienteAviso = 1;

  constructor(private readonly api: GestorProyectosService) {}

  cargarCatalogos(): void {
    this.api.catalogos().subscribe({
      next: catalogos => this.catalogos.set(catalogos),
      error: err => this.error(err, 'No se pudieron cargar los datos del gestor.')
    });
  }

  puede(accion: AccionGp): boolean {
    return this.catalogos()?.puede[accion] ?? false;
  }

  verTodo(): boolean {
    return !!this.catalogos()?.ver_todo;
  }

  puedeVerTareas(): boolean {
    return this.puede('tareas-ver') || this.puede('config-ver');
  }

  puedeCrearProyecto(): boolean {
    return this.puede('config-crear') || this.puede('tareas-crear');
  }

  puedeEditar(tarea: TareaGp): boolean {
    return this.puede('tareas-editar') && !!tarea.puede_editar;
  }

  puedeEliminar(tarea: TareaGp): boolean {
    return this.puede('tareas-eliminar') && !!tarea.puede_eliminar;
  }

  abrirTarea(id: number): void {
    if (this.catalogos() && !this.puedeVerTareas()) {
      this.avisar('No tienes permiso para abrir el detalle de la tarea.', 'error');
      return;
    }
    this.panel.set({ id });
  }

  nuevaTarea(base: Partial<TareaGp> = {}): void {
    this.panel.set({ nueva: base });
  }

  cerrarPanel(): void {
    this.panel.set(null);
  }

  notificarCambio(): void {
    this.cambiosSubject.next();
    this.api.vistas().subscribe({
      next: vistas => this.catalogos.update(c => (c ? { ...c, vistas } : c)),
      error: () => undefined // Los contadores se refrescan en el siguiente cambio.
    });
  }

  /** Guarda cambios parciales de una tarea y avisa a las pantallas, también si falla, para deshacer lo pintado. */
  actualizar(id: number, cambios: Partial<TareaGp>, mensaje?: string): void {
    this.api.actualizarTarea(id, cambios).subscribe({
      next: () => {
        if (mensaje) {
          this.avisar(mensaje);
        }
        this.notificarCambio();
      },
      error: err => {
        this.error(err, 'No se pudo actualizar la tarea.');
        this.cambiosSubject.next();
      }
    });
  }

  avisar(texto: string, tipo: AvisoGp['tipo'] = 'ok'): void {
    const id = this.siguienteAviso++;
    this.avisos.update(lista => [...lista, { id, texto, tipo }]);
    setTimeout(() => this.avisos.update(lista => lista.filter(a => a.id !== id)), tipo === 'error' ? 6000 : 3000);
  }

  error(err: unknown, porDefecto: string): void {
    this.avisar(this.mensajeError(err) ?? porDefecto, 'error');
  }

  private mensajeError(err: unknown): string | null {
    if (!(err instanceof HttpErrorResponse)) {
      return null;
    }
    if (err.status === 422) {
      const errores = err.error?.errors as Record<string, string[]> | undefined;
      return errores ? Object.values(errores)[0]?.[0] ?? null : err.error?.message ?? null;
    }
    return err.status === 403 ? 'No tienes permiso para realizar esta acción.' : null;
  }
}

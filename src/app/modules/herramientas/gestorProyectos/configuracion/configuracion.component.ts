import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { fechaCorta } from '../gp-fechas';
import { ETIQUETA_PROYECTO, EstadoProyecto, ProyectoGp } from '../gestor-proyectos.models';
import { GpAvatarComponent } from '../ui/gp-avatar.component';
import { GpPersonaComponent } from '../ui/gp-persona.component';
import { GpFechaComponent } from '../ui/gp-fecha.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

/** Administración de proyectos. */
@Component({
  selector: 'app-configuracion-gestor-proyectos',
  standalone: true,
  imports: [FormsModule, GpAvatarComponent, GpFechaComponent, GpPersonaComponent, GpSelectComponent],
  templateUrl: './configuracion.component.html',
  styleUrl: './configuracion.component.css'
})
export class ConfiguracionGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);

  readonly etiquetaProyecto = ETIQUETA_PROYECTO;
  readonly estados: EstadoProyecto[] = ['activo', 'pausado', 'cerrado'];
  readonly colorEstado: Record<EstadoProyecto, string> = { activo: '#10b981', pausado: '#f59e0b', cerrado: '#71717a' };
  readonly opcionesEstado: OpcionSelectGp[] = this.estados.map(e => ({ valor: e, nombre: ETIQUETA_PROYECTO[e], color: this.colorEstado[e] }));
  readonly colores = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#f43f5e', '#6366f1', '#14b8a6', '#ec4899'];
  readonly fechaCorta = fechaCorta;

  readonly proyectos = signal<ProyectoGp[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly modal = signal(false);
  readonly editando = signal<ProyectoGp | null>(null);
  readonly porEliminar = signal<number | null>(null);
  form = this.vacio();

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  cargar(): void {
    this.api.proyectos().subscribe({
      next: proyectos => {
        this.proyectos.set(proyectos);
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.estado.error(err, 'No se pudieron cargar los proyectos.');
      }
    });
  }

  abrir(proyecto: ProyectoGp | null): void {
    this.editando.set(proyecto);
    this.form = proyecto
      ? {
          nombre: proyecto.nombre,
          descripcion: proyecto.descripcion ?? '',
          estado: proyecto.estado,
          id_responsable: proyecto.id_responsable ?? null,
          fecha_inicio: proyecto.fecha_inicio ?? '',
          fecha_fin: proyecto.fecha_fin ?? '',
          color: proyecto.color
        }
      : { ...this.vacio(), color: this.colores[this.proyectos().length % this.colores.length] };
    this.modal.set(true);
  }

  guardar(): void {
    if (!this.form.nombre.trim()) {
      this.estado.avisar('Indica el nombre del proyecto.', 'error');
      return;
    }
    const datos = { ...this.form, fecha_inicio: this.form.fecha_inicio || null, fecha_fin: this.form.fecha_fin || null };
    this.guardando.set(true);
    this.api.guardarProyecto(datos, this.editando()?.id).subscribe({
      next: () => {
        this.guardando.set(false);
        this.modal.set(false);
        this.estado.avisar('Proyecto guardado.');
        this.refrescar();
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo guardar el proyecto.');
      }
    });
  }

  eliminar(proyecto: ProyectoGp): void {
    this.porEliminar.set(null);
    this.api.eliminarProyecto(proyecto.id).subscribe({
      next: () => {
        this.estado.avisar(`${proyecto.codigo} eliminado.`);
        this.refrescar();
      },
      error: err => this.estado.error(err, 'No se pudo eliminar el proyecto.')
    });
  }

  private refrescar(): void {
    this.cargar();
    this.estado.cargarCatalogos();
  }

  private vacio() {
    return {
      nombre: '',
      descripcion: '',
      estado: 'activo' as EstadoProyecto,
      id_responsable: null as number | null,
      fecha_inicio: '',
      fecha_fin: '',
      color: '#0ea5e9'
    };
  }
}

import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService, PanelGp } from '../gp-estado.service';
import { fechaCorta } from '../gp-fechas';
import {
  COLOR_ESTADO,
  COLOR_SEGUIMIENTO,
  DetalleTareaGp,
  ESTADOS,
  ETIQUETA_ESTADO,
  ETIQUETA_PRIORIDAD,
  ETIQUETA_SEGUIMIENTO,
  PRIORIDADES,
  SeguimientoGp,
  TIPOS_SEGUIMIENTO,
  TareaGp,
  TipoSeguimiento
} from '../gestor-proyectos.models';
import { GpAvatarComponent } from '../ui/gp-avatar.component';
import { GpAvataresComponent } from '../ui/gp-avatares.component';
import { GpEstadoComponent } from '../ui/gp-insignias.component';
import { GpPersonasComponent } from '../ui/gp-personas.component';
import { GpFechaComponent } from '../ui/gp-fecha.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

type FormularioTarea = Pick<
  TareaGp,
  'titulo' | 'descripcion' | 'estado' | 'prioridad' | 'id_responsables' | 'fecha_inicio' | 'fecha_vencimiento' | 'estimacion_horas' | 'progreso' | 'id_tarea_padre'
> & { id_proyecto: number | null };

/** Panel lateral: crea una tarea o edita una existente guardando cada campo al cambiarlo. */
@Component({
  selector: 'gp-tarea-panel',
  standalone: true,
  imports: [DatePipe, FormsModule, GpAvatarComponent, GpAvataresComponent, GpEstadoComponent, GpFechaComponent, GpPersonasComponent, GpSelectComponent],
  templateUrl: './gp-tarea-panel.component.html'
})
export class GpTareaPanelComponent {
  readonly panel = input.required<PanelGp>();

  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);

  readonly etiquetaSeguimiento = ETIQUETA_SEGUIMIENTO;
  readonly colorSeguimiento = COLOR_SEGUIMIENTO;
  readonly opcionesEstado: OpcionSelectGp[] = ESTADOS.map(e => ({ valor: e, nombre: ETIQUETA_ESTADO[e], color: COLOR_ESTADO[e] }));
  readonly opcionesPrioridad: OpcionSelectGp[] = PRIORIDADES.map(p => ({ valor: p, nombre: ETIQUETA_PRIORIDAD[p] }));
  readonly opcionesTipo: OpcionSelectGp[] = TIPOS_SEGUIMIENTO.map(t => ({ valor: t, nombre: ETIQUETA_SEGUIMIENTO[t], color: COLOR_SEGUIMIENTO[t] }));
  readonly opcionesProyecto = computed<OpcionSelectGp[]>(() =>
    (this.estado.catalogos()?.proyectos ?? []).map(p => ({ valor: p.id, nombre: p.nombre, color: p.color }))
  );
  readonly fechaCorta = fechaCorta;
  readonly historialAbierto = signal(false);

  readonly detalle = signal<DetalleTareaGp | null>(null);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly confirmando = signal(false);
  readonly esNueva = computed(() => 'nueva' in this.panel());
  readonly editable = computed(() => {
    if (this.esNueva()) {
      return this.estado.puede('tareas-crear');
    }
    const tarea = this.detalle()?.tarea;
    return !!tarea && this.estado.puedeEditar(tarea);
  });

  form: FormularioTarea = this.vacio();
  subtarea = '';
  seguimiento = this.seguimientoVacio();
  readonly editando = signal<number | null>(null);
  edicion = this.seguimientoVacio();

  constructor() {
    effect(() => {
      const panel = this.panel();
      untracked(() => this.preparar(panel));
    }, { allowSignalWrites: true });
  }

  cambiar(campo: 'estado' | 'prioridad' | 'id_proyecto', valor: string | number | null): void {
    (this.form[campo] as string | number | null) = valor;
    this.guardarCampo(campo);
  }

  cambiarFecha(campo: 'fecha_inicio' | 'fecha_vencimiento', valor: string | null): void {
    this.form[campo] = valor;
    this.guardarCampo(campo);
  }

  guardarCampo(campo: keyof FormularioTarea): void {
    const actual = this.detalle()?.tarea;
    if (!actual) {
      return;
    }
    // Un campo de fecha o número vaciado llega como cadena vacía.
    const valor = (this.form[campo] as unknown) === '' ? null : this.form[campo];
    if (valor === actual[campo]) {
      return;
    }
    if (campo === 'titulo' && !this.form.titulo.trim()) {
      this.form.titulo = actual.titulo;
      return;
    }
    this.guardarCambios({ [campo]: valor } as Partial<TareaGp>);
  }

  crear(): void {
    if (!this.form.titulo.trim() || !this.form.id_proyecto) {
      this.estado.avisar('Indica el título y el proyecto.', 'error');
      return;
    }
    this.guardando.set(true);
    const datos = Object.fromEntries(Object.entries(this.form).map(([k, v]) => [k, v === '' ? null : v]));
    this.api.crearTarea(datos).subscribe({
      next: tarea => {
        this.guardando.set(false);
        this.estado.avisar(`${tarea.codigo} creada.`);
        this.estado.notificarCambio();
        this.estado.cerrarPanel();
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo crear la tarea.');
      }
    });
  }

  agregarSubtarea(): void {
    const padre = this.detalle()?.tarea;
    const titulo = this.subtarea.trim();
    if (!padre || !titulo) {
      return;
    }
    this.subtarea = '';
    this.api.crearTarea({ titulo, id_proyecto: padre.id_proyecto, id_tarea_padre: padre.id, id_responsables: padre.id_responsables }).subscribe({
      next: () => this.refrescar(padre.id),
      error: err => {
        this.subtarea = titulo;
        this.estado.error(err, 'No se pudo crear la subtarea.');
      }
    });
  }

  alternarSubtarea(subtarea: TareaGp): void {
    if (!this.estado.puedeEditar(subtarea)) {
      return;
    }
    this.api.actualizarTarea(subtarea.id, { estado: subtarea.estado === 'hecha' ? 'pendiente' : 'hecha' }).subscribe({
      next: () => this.refrescar(this.detalle()!.tarea.id),
      error: err => this.estado.error(err, 'No se pudo actualizar la subtarea.')
    });
  }

  guardarSeguimiento(): void {
    const id = this.detalle()?.tarea.id;
    const datos = this.datosSeguimiento(this.seguimiento);
    if (!id || !datos) {
      return;
    }
    this.guardando.set(true);
    this.api.crearSeguimiento(id, datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.seguimiento = this.seguimientoVacio();
        this.refrescar(id);
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo guardar el seguimiento.');
      }
    });
  }

  empezarEdicion(s: SeguimientoGp): void {
    this.editando.set(s.id);
    this.edicion = { tipo: s.tipo, detalle: s.detalle, proximo_en: s.proximo_en };
  }

  guardarEdicion(): void {
    const id = this.editando();
    const tarea = this.detalle()?.tarea.id;
    const datos = this.datosSeguimiento(this.edicion);
    if (!id || !tarea || !datos) {
      return;
    }
    this.guardando.set(true);
    this.api.actualizarSeguimiento(id, datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.editando.set(null);
        this.refrescar(tarea);
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo corregir el seguimiento.');
      }
    });
  }

  eliminarSeguimiento(s: SeguimientoGp): void {
    const tarea = this.detalle()?.tarea.id;
    if (!tarea) {
      return;
    }
    this.api.eliminarSeguimiento(s.id).subscribe({
      next: () => this.refrescar(tarea),
      error: err => this.estado.error(err, 'No se pudo eliminar el seguimiento.')
    });
  }

  eliminar(): void {
    const tarea = this.detalle()!.tarea;
    this.api.eliminarTarea(tarea.id).subscribe({
      next: () => {
        this.estado.avisar(`${tarea.codigo} eliminada.`);
        this.estado.notificarCambio();
        this.estado.cerrarPanel();
      },
      error: err => this.estado.error(err, 'No se pudo eliminar la tarea.')
    });
  }

  private preparar(panel: PanelGp): void {
    this.confirmando.set(false);
    this.detalle.set(null);
    this.subtarea = '';
    this.seguimiento = this.seguimientoVacio();
    this.editando.set(null);
    this.historialAbierto.set(false);

    if ('nueva' in panel) {
      const activos = this.estado.catalogos()?.proyectos.filter(p => p.estado === 'activo') ?? [];
      this.form = { ...this.vacio(), id_proyecto: activos.length === 1 ? activos[0].id : null, ...panel.nueva };
      return;
    }
    this.cargando.set(true);
    this.cargar(panel.id);
  }

  private guardarCambios(cambios: Partial<TareaGp>): void {
    const id = this.detalle()!.tarea.id;
    this.guardando.set(true);
    this.api.actualizarTarea(id, cambios).subscribe({
      next: () => {
        this.guardando.set(false);
        this.refrescar(id);
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo guardar el cambio.');
        this.cargar(id);
      }
    });
  }

  private refrescar(id: number): void {
    this.cargar(id);
    this.estado.notificarCambio();
  }

  private cargar(id: number): void {
    this.api.detalle(id).subscribe({
      next: detalle => {
        const panel = this.panel();
        if (!('id' in panel) || panel.id !== id) {
          return; // Ya se abrió otra tarea.
        }
        this.cargando.set(false);
        this.detalle.set(detalle);
        const { titulo, descripcion, estado, prioridad, id_responsables, fecha_inicio, fecha_vencimiento, estimacion_horas, progreso, id_tarea_padre, id_proyecto } = detalle.tarea;
        this.form = { titulo, descripcion, estado, prioridad, id_responsables, fecha_inicio, fecha_vencimiento, estimacion_horas, progreso, id_tarea_padre, id_proyecto };
      },
      error: err => {
        this.estado.error(err, 'No se pudo abrir la tarea.');
        this.estado.cerrarPanel();
      }
    });
  }

  private datosSeguimiento(form: { tipo: TipoSeguimiento; detalle: string; proximo_en: string | null }) {
    const detalle = form.detalle.trim();
    if (!detalle) {
      this.estado.avisar('Escribe el seguimiento.', 'error');
      return null;
    }
    return { tipo: form.tipo, detalle, proximo_en: form.proximo_en || null };
  }

  private seguimientoVacio() {
    return { tipo: 'avance' as TipoSeguimiento, detalle: '', proximo_en: null as string | null };
  }

  private vacio(): FormularioTarea {
    return {
      titulo: '',
      descripcion: null,
      estado: 'pendiente',
      prioridad: 'media',
      id_responsables: [],
      fecha_inicio: null,
      fecha_vencimiento: null,
      estimacion_horas: null,
      progreso: 0,
      id_tarea_padre: null,
      id_proyecto: null
    };
  }
}

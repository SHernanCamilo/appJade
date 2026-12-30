import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { hoyIso, lunesDe, sumarDias } from '../gp-fechas';
import { ActividadGp, TipoActividad } from '../gestor-proyectos.models';
import { GpAvatarComponent } from '../ui/gp-avatar.component';
import { GpPersonaComponent } from '../ui/gp-persona.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

const TIPOS: Record<TipoActividad, { nombre: string; icono: string; color: string }> = {
  tarea: { nombre: 'Tarea', icono: 'bi-check2-square', color: '#0ea5e9' },
  proyecto: { nombre: 'Proyecto', icono: 'bi-folder', color: '#14b8a6' },
  comentario: { nombre: 'Seguimiento', icono: 'bi-journal-text', color: '#8b5cf6' },
  nota: { nombre: 'Nota', icono: 'bi-sticky', color: '#f59e0b' },
  reunion: { nombre: 'Reunión', icono: 'bi-people', color: '#10b981' },
  llamada: { nombre: 'Llamada', icono: 'bi-telephone', color: '#ec4899' },
  correo: { nombre: 'Correo', icono: 'bi-envelope', color: '#6366f1' }
};

/** Línea de tiempo con los movimientos automáticos y los registros manuales. */
@Component({
  selector: 'app-actividad-gestor-proyectos',
  standalone: true,
  imports: [DatePipe, FormsModule, GpAvatarComponent, GpPersonaComponent, GpSelectComponent],
  templateUrl: './actividad.component.html',
  styleUrl: './actividad.component.css'
})
export class ActividadGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);

  readonly tipos = TIPOS;
  readonly filtros: Array<{ id: TipoActividad | null; nombre: string }> = [
    { id: null, nombre: 'Todas' },
    { id: 'tarea', nombre: 'Tareas' },
    { id: 'comentario', nombre: 'Seguimientos' },
    { id: 'nota', nombre: 'Notas' },
    { id: 'reunion', nombre: 'Reuniones' },
    { id: 'llamada', nombre: 'Llamadas' },
    { id: 'correo', nombre: 'Correos' }
  ];
  readonly manuales: TipoActividad[] = ['nota', 'reunion', 'llamada', 'correo'];
  readonly opcionesTipo: OpcionSelectGp[] = this.manuales.map(t => ({ valor: t, nombre: TIPOS[t].nombre, color: TIPOS[t].color }));
  readonly opcionesProyecto = computed<OpcionSelectGp[]>(() => [
    { valor: null, nombre: 'Sin proyecto' },
    ...(this.estado.catalogos()?.proyectos ?? []).map(p => ({ valor: p.id, nombre: p.nombre, color: p.color }))
  ]);

  readonly tipo = signal<TipoActividad | null>(null);
  readonly idPersona = signal<number | null>(null);
  readonly items = signal<ActividadGp[]>([]);
  readonly pagina = signal(1);
  readonly ultima = signal(1);
  readonly cargando = signal(true);
  readonly modal = signal(false);
  readonly guardando = signal(false);
  form = this.vacio();

  readonly grupos = computed(() => {
    const hoy = hoyIso();
    const ayer = sumarDias(hoy, -1);
    const lunes = lunesDe(hoy);
    const grupos = new Map<string, ActividadGp[]>();
    for (const a of this.items()) {
      const dia = a.created_at.slice(0, 10);
      const nombre = dia >= hoy ? 'Hoy' : dia === ayer ? 'Ayer' : dia >= lunes ? 'Esta semana' : 'Anteriores';
      grupos.set(nombre, [...(grupos.get(nombre) ?? []), a]);
    }
    return [...grupos].map(([nombre, lista]) => ({ nombre, lista }));
  });

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  filtrar(tipo: TipoActividad | null): void {
    this.tipo.set(tipo);
    this.cargar();
  }

  filtrarPersona(id: number | null): void {
    this.idPersona.set(id);
    this.cargar();
  }

  cargar(pagina = 1): void {
    const [tipo, id_usuario] = [this.tipo(), this.idPersona()];
    this.cargando.set(true);
    this.api.actividades({ tipo, id_usuario, page: pagina }).subscribe({
      next: r => {
        if (tipo !== this.tipo() || id_usuario !== this.idPersona()) {
          return;
        }
        this.items.update(actuales => {
          const vistos = new Set(pagina === 1 ? [] : actuales.map(a => a.id));
          return [...(pagina === 1 ? [] : actuales), ...r.items.filter(a => !vistos.has(a.id))];
        });
        this.pagina.set(r.pagina);
        this.ultima.set(r.ultima);
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.estado.error(err, 'No se pudo cargar la actividad.');
      }
    });
  }

  abrirModal(): void {
    this.form = this.vacio();
    this.modal.set(true);
  }

  registrar(): void {
    if (!this.form.titulo.trim()) {
      this.estado.avisar('Indica un título.', 'error');
      return;
    }
    this.guardando.set(true);
    this.api.registrarActividad(this.form).subscribe({
      next: () => {
        this.guardando.set(false);
        this.modal.set(false);
        this.estado.avisar('Actividad registrada.');
        this.cargar();
      },
      error: err => {
        this.guardando.set(false);
        this.estado.error(err, 'No se pudo registrar la actividad.');
      }
    });
  }

  private vacio() {
    return { tipo: 'nota' as TipoActividad, titulo: '', detalle: '', id_proyecto: null as number | null };
  }
}

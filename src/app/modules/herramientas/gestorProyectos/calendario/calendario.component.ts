import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventInput } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { aIso, sumarDias } from '../gp-fechas';
import { TareaGp } from '../gestor-proyectos.models';

/** Calendario mensual o semanal de tareas; se arrastran o estiran para cambiar fechas. */
@Component({
  selector: 'app-calendario-gestor-proyectos',
  standalone: true,
  imports: [FullCalendarModule],
  templateUrl: './calendario.component.html',
  styleUrl: './calendario.component.css'
})
export class CalendarioGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);
  private readonly calendario = viewChild(FullCalendarComponent);

  readonly tareas = signal<TareaGp[]>([]);
  readonly soloMias = signal(false);
  readonly conHechas = signal(false);
  readonly ocultos = signal<ReadonlySet<number>>(new Set());
  readonly titulo = signal('');
  readonly vista = signal<'dayGridMonth' | 'dayGridWeek'>('dayGridMonth');

  readonly proyectos = computed(() => {
    const vistos = new Map<number, { id: number; nombre: string; color: string }>();
    this.tareas().forEach(t => vistos.set(t.id_proyecto, { id: t.id_proyecto, nombre: t.proyecto ?? '', color: t.proyecto_color ?? '#3b82f6' }));
    return [...vistos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  private readonly eventos = computed<EventInput[]>(() => {
    const yo = this.estado.catalogos()?.id_usuario;
    const editable = this.estado.puede('tareas-editar');
    const visibles = this.tareas().filter(t => !this.ocultos().has(t.id_proyecto)
      && (!this.soloMias() || (!!yo && t.id_responsables.includes(yo)))
      && (this.conHechas() || t.estado !== 'hecha'));
    const tareas = visibles
      .filter(t => t.fecha_inicio || t.fecha_vencimiento)
      .map(t => {
        const color = t.proyecto_color ?? '#3b82f6';
        return {
          id: String(t.id),
          title: t.titulo,
          start: (t.fecha_inicio ?? t.fecha_vencimiento)!,
          // FullCalendar toma el final como exclusivo.
          end: sumarDias((t.fecha_vencimiento ?? t.fecha_inicio)!, 1),
          allDay: true,
          editable: editable && !!t.puede_editar,
          backgroundColor: `${color}38`,
          borderColor: `${color}70`,
          classNames: t.estado === 'hecha' ? ['cal-hecha'] : t.vencida ? ['cal-vencida'] : [],
          extendedProps: { color, asignado: t.asignado, seguimiento: false }
        };
      });
    const seguimientos = visibles
      .filter(t => t.proximo_seguimiento)
      .map(t => ({
        id: `seg-${t.id}`,
        title: `Seguimiento · ${t.titulo}`,
        start: t.proximo_seguimiento!,
        allDay: true,
        editable: false,
        backgroundColor: t.seguimiento_vencido ? '#fef2f2' : '#f5f3ff',
        borderColor: t.seguimiento_vencido ? '#ef4444' : '#8b5cf6',
        classNames: ['cal-seguimiento', ...(t.seguimiento_vencido ? ['cal-vencida'] : [])],
        extendedProps: { color: t.seguimiento_vencido ? '#ef4444' : '#8b5cf6', asignado: t.asignado, seguimiento: true, idTarea: t.id }
      }));
    return [...tareas, ...seguimientos];
  });

  readonly opciones: CalendarOptions = {
    plugins: [dayGridPlugin, interactionPlugin],
    initialView: 'dayGridMonth',
    locale: esLocale,
    firstDay: 1,
    headerToolbar: false,
    height: 'calc(100vh - 250px)',
    dayMaxEvents: true,
    eventContent: info => {
      const caja = document.createElement('div');
      caja.className = 'cal-evento';
      const punto = document.createElement('i');
      punto.style.background = info.event.extendedProps['color'];
      const texto = document.createElement('span');
      texto.textContent = info.event.title;
      caja.append(punto, texto);
      caja.title = info.event.extendedProps['seguimiento']
        ? info.event.title
        : `${info.event.title} · ${info.event.extendedProps['asignado'] ?? 'Sin asignar'}`;
      return { domNodes: [caja] };
    },
    datesSet: info => this.titulo.set(info.view.title.charAt(0).toUpperCase() + info.view.title.slice(1)),
    eventClick: info => this.estado.abrirTarea(Number(info.event.extendedProps['idTarea'] ?? info.event.id)),
    dateClick: info => {
      if (this.estado.puede('tareas-crear')) {
        this.estado.nuevaTarea({ fecha_inicio: info.dateStr, fecha_vencimiento: info.dateStr });
      }
    },
    eventDrop: info => this.reprogramar(info.event.id, info.event.start, info.event.end),
    eventResize: info => this.reprogramar(info.event.id, info.event.start, info.event.end)
  };

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
    effect(() => {
      const eventos = this.eventos();
      const api = this.calendario()?.getApi();
      if (api) {
        api.removeAllEventSources();
        api.addEventSource(eventos);
      }
    });
  }

  cargar(): void {
    const conHechas = this.conHechas();
    this.api.tareas(conHechas ? {} : { abiertas: 1 }).subscribe({
      next: tareas => {
        if (conHechas === this.conHechas()) {
          this.tareas.set(tareas);
        }
      },
      error: err => this.estado.error(err, 'No se pudo cargar el calendario.')
    });
  }

  alternarTerminadas(): void {
    this.conHechas.update(actual => !actual);
    this.cargar();
  }

  ir(accion: 'prev' | 'next' | 'today'): void {
    this.calendario()?.getApi()[accion]();
  }

  cambiarVista(vista: 'dayGridMonth' | 'dayGridWeek'): void {
    this.vista.set(vista);
    this.calendario()?.getApi().changeView(vista);
  }

  alternarProyecto(id: number): void {
    this.ocultos.update(actual => {
      const nuevo = new Set(actual);
      if (!nuevo.delete(id)) {
        nuevo.add(id);
      }
      return nuevo;
    });
  }

  private reprogramar(id: string, inicio: Date | null, fin: Date | null): void {
    if (inicio) {
      const desde = aIso(inicio);
      this.estado.actualizar(Number(id), { fecha_inicio: desde, fecha_vencimiento: fin ? sumarDias(aIso(fin), -1) : desde }, 'Fechas actualizadas.');
    }
  }
}

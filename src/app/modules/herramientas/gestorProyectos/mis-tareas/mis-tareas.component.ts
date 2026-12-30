import { AfterViewInit, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { DIAS, MESES, MESES_LARGOS, aFecha, aIso, diasEntre, fechaCorta, hoyIso, lunesDe, sumarDias } from '../gp-fechas';
import { CarguePlanGp, TareaGp } from '../gestor-proyectos.models';
import { GpAvataresComponent } from '../ui/gp-avatares.component';
import { GpAnilloComponent, GpEstadoComponent } from '../ui/gp-insignias.component';

interface Barra {
  x: number;
  ancho: number;
}

interface FilaTarea {
  tipo: 'tarea';
  clave: string;
  tarea: TareaGp;
  nivel: number;
  hijas: number;
  barra: Barra | null;
}

interface FilaGrupo {
  tipo: 'grupo';
  clave: string;
  nombre: string;
  color: string;
  id_proyecto: number;
  avance: number;
  total: number;
  barra: Barra | null;
}

interface Arrastre {
  id: number;
  modo: 'mover' | 'fin';
  x: number;
  dias: number;
}

const SEMANAS = 18;

/** Cronograma tipo Gantt agrupado por proyecto. Las barras se arrastran para reprogramar. */
@Component({
  selector: 'app-mis-tareas-gestor-proyectos',
  standalone: true,
  imports: [GpAvataresComponent, GpEstadoComponent, GpAnilloComponent],
  templateUrl: './mis-tareas.component.html',
  styleUrl: './mis-tareas.component.css'
})
export class MisTareasGestorProyectosComponent implements AfterViewInit {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);
  private readonly marco = viewChild<ElementRef<HTMLElement>>('marco');

  readonly escalas = [
    { nombre: 'Semana', px: 72 },
    { nombre: 'Mes', px: 40 },
    { nombre: 'Trimestre', px: 16 }
  ];
  readonly fechaCorta = fechaCorta;

  readonly px = signal(40);
  readonly equipo = signal(false);
  readonly conHechas = signal(false);
  readonly ancla = signal(hoyIso());
  readonly tareas = signal<TareaGp[]>([]);
  readonly cargando = signal(true);
  readonly cerrados = signal<ReadonlySet<string>>(new Set());
  readonly arrastre = signal<Arrastre | null>(null);
  readonly cargue = signal<CarguePlanGp | null>(null);
  readonly cargandoPlan = signal(false);
  private archivoPlan: File | null = null;

  readonly inicio = computed(() => sumarDias(lunesDe(this.ancla()), -28));
  readonly dias = computed(() =>
    Array.from({ length: SEMANAS * 7 }, (_, i) => {
      const iso = sumarDias(this.inicio(), i);
      const semana = aFecha(iso).getDay();
      return { iso, x: i, nombre: DIAS[semana], numero: Number(iso.slice(8)), finde: semana === 0 || semana === 6 };
    })
  );
  readonly semanas = computed(() =>
    Array.from({ length: SEMANAS }, (_, i) => {
      const lunes = sumarDias(this.inicio(), i * 7);
      const domingo = aFecha(sumarDias(lunes, 6));
      return `${aFecha(lunes).getDate()} ${MESES[aFecha(lunes).getMonth()]} – ${domingo.getDate()} ${MESES[domingo.getMonth()]}`;
    })
  );
  readonly anchoTotal = computed(() => SEMANAS * 7 * this.px());
  readonly titulo = computed(() => `${MESES_LARGOS[aFecha(this.ancla()).getMonth()]} ${aFecha(this.ancla()).getFullYear()}`);
  readonly xHoy = computed(() => {
    const dia = diasEntre(this.inicio(), hoyIso());
    return dia >= 0 && dia < SEMANAS * 7 ? (dia + 0.5) * this.px() : null;
  });

  readonly filas = computed<Array<FilaGrupo | FilaTarea>>(() => {
    const cerrados = this.cerrados();
    const tareas = this.tareas();
    const presentes = new Set(tareas.map(t => t.id));
    const grupos = new Map<number, TareaGp[]>();
    for (const t of tareas) {
      grupos.set(t.id_proyecto, [...(grupos.get(t.id_proyecto) ?? []), t]);
    }

    const filas: Array<FilaGrupo | FilaTarea> = [];
    for (const [id, lista] of grupos) {
      const clave = `p${id}`;
      const inicios = lista.map(t => t.fecha_inicio ?? t.fecha_vencimiento).filter((f): f is string => !!f).sort();
      const finales = lista.map(t => t.fecha_vencimiento ?? t.fecha_inicio).filter((f): f is string => !!f).sort();
      filas.push({
        tipo: 'grupo',
        clave,
        id_proyecto: id,
        nombre: lista[0].proyecto ?? 'Sin proyecto',
        color: lista[0].proyecto_color ?? '#3b82f6',
        total: lista.length,
        avance: Math.round(lista.reduce((a, t) => a + t.progreso, 0) / lista.length),
        barra: inicios.length ? this.barra(inicios[0], finales[finales.length - 1]) : null
      });
      if (cerrados.has(clave)) {
        continue;
      }
      // Una subtarea cuya tarea principal no está en la lista se muestra en el primer nivel.
      for (const t of lista.filter(x => !x.id_tarea_padre || !presentes.has(x.id_tarea_padre))) {
        const hijas = lista.filter(x => x.id_tarea_padre === t.id);
        filas.push(this.filaTarea(t, 0, hijas.length));
        if (!cerrados.has(`t${t.id}`)) {
          hijas.forEach(h => filas.push(this.filaTarea(h, 1, 0)));
        }
      }
    }
    return filas;
  });

  constructor() {
    effect(() => {
      this.estado.catalogos();
      this.cargar();
    });
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  ngAfterViewInit(): void {
    this.centrar();
  }

  cargar(): void {
    if (!this.estado.catalogos()) {
      return;
    }
    const equipo = this.estado.verTodo() && this.equipo();
    const conHechas = this.conHechas();
    const vista = this.estado.verTodo() && !equipo ? 'mias' : null;
    this.api.tareas({ vista, abiertas: conHechas ? null : 1 }).subscribe({
      next: tareas => {
        if (equipo !== (this.estado.verTodo() && this.equipo()) || conHechas !== this.conHechas()) {
          return;
        }
        this.tareas.set([...tareas].sort((a, b) =>
          (a.fecha_inicio ?? a.fecha_vencimiento ?? '9').localeCompare(b.fecha_inicio ?? b.fecha_vencimiento ?? '9')));
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.estado.error(err, 'No se pudieron cargar las tareas.');
      }
    });
  }

  verEquipo(equipo: boolean): void {
    this.equipo.set(equipo);
    this.cargar();
  }

  alternarTerminadas(): void {
    this.conHechas.update(actual => !actual);
    this.cargar();
  }

  escalar(px: number): void {
    this.px.set(px);
    this.centrar();
  }

  irHoy(): void {
    this.ancla.set(hoyIso());
    this.centrar();
  }

  mover(paso: number): void {
    const f = aFecha(this.ancla());
    this.ancla.set(aIso(new Date(f.getFullYear(), f.getMonth() + paso, 1)));
    this.centrar();
  }

  elegirPlan(evento: Event): void {
    const archivo = (evento.target as HTMLInputElement).files?.[0];
    (evento.target as HTMLInputElement).value = '';
    if (!archivo) {
      return;
    }
    this.archivoPlan = archivo;
    this.previsualizarPlan();
  }

  elegirHoja(hoja: string): void {
    this.previsualizarPlan(hoja);
  }

  cancelarCargue(): void {
    this.cargue.set(null);
    this.archivoPlan = null;
  }

  confirmarCargue(): void {
    const archivo = this.archivoPlan;
    const hoja = this.cargue()?.hoja;
    if (!archivo || !hoja || this.cargandoPlan()) {
      return;
    }
    this.cargandoPlan.set(true);
    this.api.cargarPlan(archivo, hoja).subscribe({
      next: resultado => {
        this.cargandoPlan.set(false);
        this.cancelarCargue();
        this.estado.avisar(`Plan cargado: ${resultado.proyectos} proyectos, ${resultado.tareas} tareas y ${resultado.subtareas} subtareas.`);
        this.verEquipo(true);
        this.estado.notificarCambio();
      },
      error: err => {
        this.cargandoPlan.set(false);
        this.estado.error(err, 'No se pudo cargar el plan.');
      }
    });
  }

  private previsualizarPlan(hoja?: string): void {
    const archivo = this.archivoPlan;
    if (!archivo) {
      return;
    }
    this.cargandoPlan.set(true);
    this.api.previsualizarCargue(archivo, hoja).subscribe({
      next: plan => {
        this.cargandoPlan.set(false);
        this.cargue.set(plan);
      },
      error: err => {
        this.cargandoPlan.set(false);
        this.cancelarCargue();
        this.estado.error(err, 'No se pudo leer el archivo.');
      }
    });
  }

  alternar(clave: string): void {
    this.cerrados.update(actual => {
      const nuevo = new Set(actual);
      if (!nuevo.delete(clave)) {
        nuevo.add(clave);
      }
      return nuevo;
    });
  }

  programar(tarea: TareaGp): void {
    this.estado.actualizar(tarea.id, { fecha_inicio: hoyIso(), fecha_vencimiento: sumarDias(hoyIso(), 2) }, `${tarea.codigo} programada desde hoy.`);
  }

  // ── Arrastre ──────────────────────────────────────────────────────────────

  tomar(evento: PointerEvent, tarea: TareaGp, modo: Arrastre['modo']): void {
    if (evento.button !== 0) {
      return;
    }
    evento.preventDefault();
    evento.stopPropagation();
    (evento.currentTarget as HTMLElement).setPointerCapture(evento.pointerId);
    this.arrastre.set({ id: tarea.id, modo, x: evento.clientX, dias: 0 });
  }

  arrastrar(evento: PointerEvent): void {
    const a = this.arrastre();
    const tarea = a ? this.tareas().find(t => t.id === a.id) : undefined;
    if (a && tarea && this.estado.puedeEditar(tarea)) {
      const dias = Math.round((evento.clientX - a.x) / this.px());
      if (dias !== a.dias) {
        this.arrastre.set({ ...a, dias });
      }
    }
  }

  soltar(evento: PointerEvent, tarea: TareaGp): void {
    const a = this.arrastre();
    if (!a) {
      return;
    }
    evento.stopPropagation();
    this.arrastre.set(null);
    if (!a.dias || !this.estado.puedeEditar(tarea)) {
      this.estado.abrirTarea(tarea.id);
      return;
    }
    const inicio = tarea.fecha_inicio ?? tarea.fecha_vencimiento!;
    const fin = tarea.fecha_vencimiento ?? tarea.fecha_inicio!;
    const cambios = a.modo === 'mover'
      ? { fecha_inicio: sumarDias(inicio, a.dias), fecha_vencimiento: sumarDias(fin, a.dias) }
      : { fecha_inicio: inicio, fecha_vencimiento: sumarDias(inicio, Math.max(0, diasEntre(inicio, fin) + a.dias)) };
    this.tareas.update(lista => lista.map(t => (t.id === tarea.id ? { ...t, ...cambios } : t)));
    this.estado.actualizar(tarea.id, cambios);
  }

  private filaTarea(tarea: TareaGp, nivel: number, hijas: number): FilaTarea {
    const inicio = tarea.fecha_inicio ?? tarea.fecha_vencimiento;
    const fin = tarea.fecha_vencimiento ?? tarea.fecha_inicio;
    let barra = inicio && fin ? this.barra(inicio, fin) : null;
    const a = this.arrastre();
    if (barra && a?.id === tarea.id) {
      const delta = a.dias * this.px();
      barra = a.modo === 'mover'
        ? { ...barra, x: barra.x + delta }
        : { ...barra, ancho: Math.max(this.px(), barra.ancho + delta) };
    }
    return { tipo: 'tarea', clave: `t${tarea.id}`, tarea, nivel, hijas, barra };
  }

  private barra(inicio: string, fin: string): Barra {
    return {
      x: diasEntre(this.inicio(), inicio) * this.px(),
      ancho: (diasEntre(inicio, fin) + 1) * this.px()
    };
  }

  /** Deja la fecha ancla cerca del borde izquierdo del cronograma. */
  private centrar(): void {
    setTimeout(() => {
      const marco = this.marco()?.nativeElement;
      if (marco) {
        marco.scrollLeft = Math.max(0, diasEntre(this.inicio(), this.ancla()) - 4) * this.px();
      }
    });
  }
}

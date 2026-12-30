import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { GestorProyectosService } from '../gestor-proyectos.service';
import { GpEstadoService } from '../gp-estado.service';
import { DIAS, MESES_LARGOS, aFecha, aIso, fechaCorta, hoyIso, lunesDe, sumarDias } from '../gp-fechas';
import { COLOR_ESTADO, DashboardGp, PeriodoGp, SeguimientoAgendaGp, SerieGrafico, TareaGp } from '../gestor-proyectos.models';
import { GpAvataresComponent } from '../ui/gp-avatares.component';
import { GpGraficoComponent, GpTendenciaComponent } from '../ui/gp-grafico.component';
import { GpEstadoComponent } from '../ui/gp-insignias.component';
import { GpSelectComponent, OpcionSelectGp } from '../ui/gp-select.component';

type ColumnaCola = 'codigo' | 'asignado' | 'titulo' | 'progreso' | 'estimacion_horas' | 'fecha_vencimiento' | 'estado';

@Component({
  selector: 'app-inicio-gestor-proyectos',
  standalone: true,
  imports: [RouterLink, GpAvataresComponent, GpGraficoComponent, GpTendenciaComponent, GpEstadoComponent, GpSelectComponent],
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.css'
})
export class InicioGestorProyectosComponent {
  readonly estado = inject(GpEstadoService);
  private readonly api = inject(GestorProyectosService);

  readonly periodos: Array<{ id: PeriodoGp; nombre: string; frase: string }> = [
    { id: 'semana', nombre: 'Semana', frase: 'en los últimos 7 días' },
    { id: 'mes', nombre: 'Mes', frase: 'en los últimos 30 días' },
    { id: 'anio', nombre: 'Año', frase: 'en los últimos 12 meses' }
  ];
  readonly columnas: Array<{ id: ColumnaCola; nombre: string }> = [
    { id: 'codigo', nombre: 'Tarea' },
    { id: 'asignado', nombre: 'Responsable' },
    { id: 'titulo', nombre: 'Entregable' },
    { id: 'progreso', nombre: 'Avance' },
    { id: 'estimacion_horas', nombre: 'Estimación' },
    { id: 'fecha_vencimiento', nombre: 'Vence' },
    { id: 'estado', nombre: 'Estado' }
  ];
  readonly colorEstado = COLOR_ESTADO;
  readonly opcionesFilas: OpcionSelectGp[] = [5, 10, 25].map(n => ({ valor: n, nombre: String(n) }));
  readonly fechaCorta = fechaCorta;
  readonly diasSemana = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

  readonly periodo = signal<PeriodoGp>('semana');
  readonly data = signal<DashboardGp | null>(null);
  readonly fallo = signal(false);

  readonly buscar = signal('');
  readonly excepciones = signal(false);
  readonly orden = signal<{ columna: ColumnaCola; asc: boolean } | null>(null);
  readonly pagina = signal(0);
  readonly porPagina = signal(5);

  readonly agenda = signal(true);
  readonly mes = signal(hoyIso().slice(0, 8) + '01');
  readonly dia = signal(hoyIso());
  readonly hoy = hoyIso();

  readonly frase = computed(() => this.periodos.find(p => p.id === this.periodo())!.frase);
  readonly etiquetas = computed(() => this.data()?.serie.map(t => t.etiqueta) ?? []);

  readonly ritmo = computed<SerieGrafico[]>(() => {
    const serie = this.data()?.serie ?? [];
    return [
      { nombre: 'Completadas', color: '#0ea5e9', valores: serie.map(t => t.completadas) },
      { nombre: 'Creadas', color: '#8b5cf6', valores: serie.map(t => t.creadas) },
      { nombre: 'Abiertas', color: '#71717a', valores: serie.map(t => t.abiertas), punteada: true }
    ];
  });

  readonly tendencias = computed(() => {
    const serie = this.data()?.serie ?? [];
    let previo = 0;
    return {
      completadas: serie.map(t => t.completadas),
      abiertas: serie.map(t => t.abiertas),
      vencidas: serie.map(t => t.vencidas),
      a_tiempo: serie.map(t => (previo = t.a_tiempo ?? previo))
    };
  });

  readonly barras = computed(() => {
    const carga = this.data()?.carga;
    if (!carga) {
      return [];
    }
    return carga.barras.map(b => {
      const total = b.valores.reduce((a, v) => a + v, 0);
      return {
        etiqueta: b.etiqueta,
        total,
        partes: b.valores.map((valor, i) => ({ ...carga.proyectos[i], valor })).filter(p => p.valor > 0)
      };
    });
  });
  readonly maximoCarga = computed(() => Math.max(1, ...this.barras().map(b => b.total)));
  readonly principal = computed(() => {
    const ultima = this.barras().at(-1);
    const mayor = ultima?.partes.reduce((a, p) => (p.valor > a.valor ? p : a), ultima.partes[0]);
    return ultima && mayor ? { nombre: mayor.nombre, parte: Math.round((mayor.valor / ultima.total) * 100) } : null;
  });

  readonly cola = computed(() => {
    const texto = this.buscar().trim().toLowerCase();
    const lista = (this.data()?.cola ?? []).filter(t =>
      (!this.excepciones() || t.vencida || t.estado === 'bloqueada') &&
      (!texto || `${t.codigo} ${t.titulo} ${t.asignado ?? ''} ${t.proyecto ?? ''}`.toLowerCase().includes(texto))
    );
    const orden = this.orden();
    if (!orden) {
      return lista;
    }
    return [...lista].sort((a, b) => {
      const [x, y] = [a[orden.columna], b[orden.columna]];
      // Los valores vacíos quedan siempre al final.
      if (x === null || y === null) {
        return x === y ? 0 : x === null ? 1 : -1;
      }
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
      return orden.asc ? r : -r;
    });
  });
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.cola().length / this.porPagina())));
  readonly visibles = computed(() => {
    const inicio = Math.min(this.pagina(), this.paginas() - 1) * this.porPagina();
    return this.cola().slice(inicio, inicio + this.porPagina());
  });

  readonly tituloMes = computed(() => {
    const fecha = aFecha(this.mes());
    return `${MESES_LARGOS[fecha.getMonth()]} ${fecha.getFullYear()}`;
  });
  readonly calendario = computed(() => {
    const inicio = lunesDe(this.mes());
    const agenda = this.tareasAgenda();
    const conSeguimiento = new Set((this.data()?.seguimientos ?? []).map(s => s.proximo_en));
    return Array.from({ length: 42 }, (_, i) => {
      const iso = sumarDias(inicio, i);
      return {
        iso, numero: Number(iso.slice(8)), fuera: iso.slice(0, 7) !== this.mes().slice(0, 7), hoy: iso === hoyIso(),
        tareas: agenda.some(t => this.cubreDia(t, iso)), seguimiento: conSeguimiento.has(iso)
      };
    });
  });
  readonly tituloDia = computed(() => `${DIAS[aFecha(this.dia()).getDay()]} ${fechaCorta(this.dia())}`);
  readonly delDia = computed(() => this.tareasAgenda().filter(t => this.cubreDia(t, this.dia())));
  readonly seguimientosDelDia = computed(() => (this.data()?.seguimientos ?? []).filter(s => s.proximo_en === this.dia()));
  readonly seguimientosVencidos = computed(() => (this.data()?.seguimientos ?? []).filter(s => s.vencido));

  constructor() {
    this.cargar();
    this.estado.cambios$.pipe(takeUntilDestroyed()).subscribe(() => this.cargar());
  }

  cambiarPeriodo(periodo: PeriodoGp): void {
    this.periodo.set(periodo);
    this.cargar();
  }

  cargar(): void {
    const periodo = this.periodo();
    this.api.dashboard(periodo).subscribe({
      next: data => {
        if (periodo === this.periodo()) {
          this.data.set(data);
          this.fallo.set(false);
        }
      },
      error: err => {
        this.fallo.set(!this.data());
        this.estado.error(err, 'No se pudo cargar el resumen.');
      }
    });
  }

  ordenar(columna: ColumnaCola): void {
    this.orden.update(o => (o?.columna === columna ? (o.asc ? { columna, asc: false } : null) : { columna, asc: true }));
  }

  filtrar(texto: string): void {
    this.buscar.set(texto);
    this.pagina.set(0);
  }

  moverMes(paso: number): void {
    const fecha = aFecha(this.mes());
    this.mes.set(aIso(new Date(fecha.getFullYear(), fecha.getMonth() + paso, 1)));
  }

  signo(valor: number, sufijo = ''): string {
    return `${valor > 0 ? '+' : ''}${valor}${sufijo}`;
  }

  abrir(tarea: TareaGp): void {
    this.estado.abrirTarea(tarea.id);
  }

  abrirSeguimiento(seguimiento: SeguimientoAgendaGp): void {
    this.estado.abrirTarea(seguimiento.id_tarea);
  }

  rango(tarea: TareaGp): string {
    const inicio = tarea.fecha_inicio ?? tarea.fecha_vencimiento;
    const fin = tarea.fecha_vencimiento ?? tarea.fecha_inicio;
    if (!inicio || !fin || inicio === fin) {
      return fechaCorta(fin);
    }
    return `${fechaCorta(inicio)} – ${fechaCorta(fin)}`;
  }

  private tareasAgenda(): TareaGp[] {
    return this.data()?.agenda ?? this.data()?.cola ?? [];
  }

  /** El día entra si cae entre el inicio y el vencimiento, o coincide con la única fecha. */
  private cubreDia(tarea: TareaGp, dia: string): boolean {
    const inicio = tarea.fecha_inicio ?? tarea.fecha_vencimiento;
    const fin = tarea.fecha_vencimiento ?? tarea.fecha_inicio;
    return !!inicio && !!fin && inicio <= dia && dia <= fin;
  }
}

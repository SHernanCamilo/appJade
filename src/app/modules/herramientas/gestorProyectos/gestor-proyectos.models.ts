export type EstadoTarea = 'pendiente' | 'en_progreso' | 'en_revision' | 'bloqueada' | 'hecha';
export type PrioridadTarea = 'baja' | 'media' | 'alta' | 'critica';
export type EstadoProyecto = 'activo' | 'pausado' | 'cerrado';
export type VistaTarea = 'mias' | 'asignadas' | 'activas' | 'semana' | 'vencidas';
export type PeriodoGp = 'semana' | 'mes' | 'trimestre' | 'anio';
export type TipoActividad = 'tarea' | 'proyecto' | 'comentario' | 'nota' | 'reunion' | 'llamada' | 'correo';
export type TipoSeguimiento = 'avance' | 'reunion' | 'decision' | 'bloqueo';
export type AccionGp =
  | 'tareas-ver' | 'tareas-crear' | 'tareas-editar' | 'tareas-eliminar'
  | 'config-ver' | 'config-crear' | 'config-editar' | 'config-eliminar';

export interface UsuarioGp {
  id: number;
  name: string;
  email?: string;
  cargo?: string | null;
}

export interface CargueProyectoGp {
  nombre: string;
  existe: boolean;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  tareas: number;
  subtareas: number;
}

export interface CarguePlanGp {
  hojas?: string[];
  hoja?: string;
  proyectos?: CargueProyectoGp[];
  tareas?: number;
  subtareas?: number;
  sin_fecha?: number;
  avisos?: string[];
}

export interface ResultadoCargueGp {
  hoja: string;
  proyectos: number;
  tareas: number;
  subtareas: number;
  omitidas: number;
  avisos: string[];
}

export interface ProyectoGp {
  id: number;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  estado: EstadoProyecto;
  color: string;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  id_responsable?: number | null;
  responsable?: string | null;
  tareas: number;
  tareas_abiertas: number;
  hechas: number;
  vencidas: number;
  avance: number;
  puede_editar?: boolean;
  puede_eliminar?: boolean;
}

export interface TareaGp {
  id: number;
  codigo: string;
  titulo: string;
  descripcion: string | null;
  estado: EstadoTarea;
  prioridad: PrioridadTarea;
  progreso: number;
  estimacion_horas: number | null;
  fecha_inicio: string | null;
  fecha_vencimiento: string | null;
  vencida: boolean;
  id_proyecto: number;
  proyecto: string | null;
  proyecto_codigo: string | null;
  proyecto_color: string | null;
  id_tarea_padre: number | null;
  padre: string | null;
  subtareas: number;
  subtareas_hechas: number;
  id_responsables: number[];
  /** Nombres en el mismo orden que id_responsables. */
  responsables: string[];
  /** Nombres unidos por comas, para mostrar, buscar y ordenar. */
  asignado: string | null;
  asignado_cargo: string | null;
  /** Fecha que dejó el último seguimiento. Nula si la tarea está hecha o no hay compromiso. */
  proximo_seguimiento: string | null;
  seguimiento_vencido: boolean;
  puede_editar: boolean;
  puede_eliminar: boolean;
  created_at: string;
  updated_at: string;
}

export interface ListaTareasGp {
  items: TareaGp[];
  total: number;
  pagina: number;
  ultima: number;
}

export interface SeguimientoGp {
  id: number;
  tipo: TipoSeguimiento;
  detalle: string;
  proximo_en: string | null;
  id_usuario: number | null;
  usuario: string | null;
  usuario_cargo: string | null;
  /** El autor puede corregirlo durante 24 horas. */
  editable: boolean;
  editado: boolean;
  created_at: string;
}

export interface SeguimientoAgendaGp {
  id_tarea: number;
  codigo: string;
  titulo: string;
  proyecto_color: string | null;
  asignado: string | null;
  proximo_en: string;
  vencido: boolean;
}

export interface ActividadGp {
  id: number;
  tipo: TipoActividad;
  titulo: string;
  detalle: string | null;
  usuario: string | null;
  usuario_cargo: string | null;
  id_tarea: number | null;
  tarea: string | null;
  tarea_codigo: string | null;
  proyecto: string | null;
  proyecto_color: string | null;
  created_at: string;
}

export interface DetalleTareaGp {
  tarea: TareaGp;
  subtareas: TareaGp[];
  actividades: ActividadGp[];
  seguimientos: SeguimientoGp[];
}

export type VistasGp = Record<'asignadas' | 'activas' | 'semana' | 'vencidas', number>;

export interface CatalogosGp {
  id_usuario: number;
  estados_tarea: EstadoTarea[];
  prioridades: PrioridadTarea[];
  estados_proyecto: EstadoProyecto[];
  proyectos: Array<Pick<ProyectoGp, 'id' | 'codigo' | 'nombre' | 'estado' | 'color'>>;
  usuarios: UsuarioGp[];
  vistas: VistasGp;
  ver_todo: boolean;
  puede: Record<AccionGp, boolean>;
}

export interface TramoGp {
  etiqueta: string;
  creadas: number;
  completadas: number;
  abiertas: number;
  vencidas: number;
  a_tiempo: number | null;
}

export interface DashboardGp {
  periodo: PeriodoGp;
  kpis: {
    completadas: number;
    completadas_variacion: number | null;
    completadas_diferencia: number;
    abiertas: number;
    abiertas_diferencia: number;
    en_progreso: number;
    vencidas: number;
    vencidas_diferencia: number;
    a_tiempo: number | null;
    a_tiempo_diferencia: number | null;
  };
  serie: TramoGp[];
  carga: {
    proyectos: Array<{ id: number; nombre: string; color: string }>;
    barras: Array<{ etiqueta: string; valores: number[] }>;
  };
  cola: TareaGp[];
  /** Tareas abiertas con fecha, incluidas las subtareas, para la agenda del día. */
  agenda: TareaGp[];
  seguimientos: SeguimientoAgendaGp[];
}

export interface PersonaReporteGp {
  id_asignado: number | null;
  nombre: string;
  total: number;
  hechas: number;
  vencidas: number;
  horas_abiertas: number;
}

export interface ReportesGp {
  periodo: PeriodoGp;
  resumen: Record<'creadas' | 'completadas' | 'abiertas' | 'vencidas', { valor: number; variacion: number | null }>;
  serie: TramoGp[];
  por_estado: Partial<Record<EstadoTarea, number>>;
  por_prioridad: Partial<Record<PrioridadTarea, number>>;
  por_proyecto: ProyectoGp[];
  por_asignado: PersonaReporteGp[];
}

export interface SerieGrafico {
  nombre: string;
  color: string;
  valores: number[];
  punteada?: boolean;
}

export const ESTADOS: EstadoTarea[] = ['pendiente', 'en_progreso', 'en_revision', 'bloqueada', 'hecha'];
export const PRIORIDADES: PrioridadTarea[] = ['critica', 'alta', 'media', 'baja'];

export const ETIQUETA_ESTADO: Record<EstadoTarea, string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  en_revision: 'En revisión',
  bloqueada: 'Bloqueada',
  hecha: 'Hecha'
};

export const COLOR_ESTADO: Record<EstadoTarea, string> = {
  pendiente: '#64748b',
  en_progreso: '#f59e0b',
  en_revision: '#8b5cf6',
  bloqueada: '#ef4444',
  hecha: '#10b981'
};

export const ETIQUETA_PRIORIDAD: Record<PrioridadTarea, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica'
};

export const TIPOS_SEGUIMIENTO: TipoSeguimiento[] = ['avance', 'reunion', 'decision', 'bloqueo'];

export const ETIQUETA_SEGUIMIENTO: Record<TipoSeguimiento, string> = {
  avance: 'Avance',
  reunion: 'Reunión',
  decision: 'Decisión',
  bloqueo: 'Bloqueo'
};

export const COLOR_SEGUIMIENTO: Record<TipoSeguimiento, string> = {
  avance: '#0ea5e9',
  reunion: '#10b981',
  decision: '#8b5cf6',
  bloqueo: '#ef4444'
};

export const ETIQUETA_PROYECTO: Record<EstadoProyecto, string> = {
  activo: 'Activo',
  pausado: 'Pausado',
  cerrado: 'Cerrado'
};

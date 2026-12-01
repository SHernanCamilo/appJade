import { timeToMinutes } from './horario.util';

/** Franja del dia en la que transcurre la mayor parte de un turno. */
export type ClaveFranja = 'dia' | 'tarde' | 'noche' | 'descanso';

export interface FranjaInfo {
  clave: ClaveFranja;
  etiqueta: string;
  /** Clase de Bootstrap Icons (el proyecto ya carga la fuente de iconos). */
  icono: string;
  /** Color de acento de la franja (borde del dia en el calendario). */
  acento: string;
}

export const FRANJAS: Record<ClaveFranja, FranjaInfo> = {
  dia:      { clave: 'dia',      etiqueta: 'Día',      icono: 'bi-sun-fill',        acento: '#f59e0b' },
  tarde:    { clave: 'tarde',    etiqueta: 'Tarde',    icono: 'bi-sunset-fill',     acento: '#f97316' },
  noche:    { clave: 'noche',    etiqueta: 'Noche',    icono: 'bi-moon-stars-fill', acento: '#6366f1' },
  descanso: { clave: 'descanso', etiqueta: 'Descanso', icono: 'bi-cup-hot-fill',    acento: '#10b981' }
};

export interface RangoHora {
  inicio: string;
  fin: string;
}

const MIN_DIA = 24 * 60;
const INICIO_DIA = 6 * 60;   // 06:00
const INICIO_TARDE = 12 * 60; // 12:00

/**
 * Franja dominante de un turno: la que acumula mas minutos.
 *
 * - Dia:   06:00 hasta las 12:00
 * - Tarde: 12:00 hasta el inicio de la jornada nocturna
 * - Noche: desde el inicio nocturno hasta las 06:00
 *
 * El inicio nocturno viene de los parametros de jornada (por defecto 19:00, Ley 2466 de 2025).
 */
export function franjaDeRangos(rangos: RangoHora[], nocturnoInicio = '19:00'): FranjaInfo {
  const inicioNoche = timeToMinutes(nocturnoInicio) || 19 * 60;
  const acumulado: Record<'dia' | 'tarde' | 'noche', number> = { dia: 0, tarde: 0, noche: 0 };

  for (const r of rangos) {
    if (!r?.inicio || !r?.fin) continue;
    const ini = timeToMinutes(r.inicio);
    let fin = timeToMinutes(r.fin);
    if (fin <= ini) fin += MIN_DIA;

    for (let m = ini; m < fin; m++) {
      const h = m % MIN_DIA;
      if (h >= INICIO_DIA && h < INICIO_TARDE) acumulado.dia++;
      else if (h >= INICIO_TARDE && h < inicioNoche) acumulado.tarde++;
      else acumulado.noche++;
    }
  }

  const ganador = (Object.keys(acumulado) as Array<'dia' | 'tarde' | 'noche'>)
    .reduce((a, b) => (acumulado[b] > acumulado[a] ? b : a), 'dia');

  return FRANJAS[ganador];
}

/** Oscurece un color hexadecimal (0-1) para el degradado de los chips. */
export function oscurecerHex(hex: string, factor = 0.2): string {
  const h = (hex || '#6366f1').replace('#', '');
  if (h.length < 6) return hex;
  const canal = (i: number) => Math.max(0, Math.round(parseInt(h.substring(i, i + 2), 16) * (1 - factor)));
  return `#${[0, 2, 4].map(i => canal(i).toString(16).padStart(2, '0')).join('')}`;
}

/** "07:00–15:00" o "07:00–12:00 · 14:00–17:00" para jornadas partidas. */
export function etiquetaHorario(rangos: RangoHora[]): string {
  return (rangos || [])
    .filter(r => r?.inicio && r?.fin)
    .map(r => `${r.inicio.substring(0, 5)}–${r.fin.substring(0, 5)}`)
    .join(' · ');
}

// ───────────────────────── Helpers para pintar un turno ─────────────────────────

export interface TurnoVisual {
  es_descanso?: boolean;
  rangos?: RangoHora[] | null;
  hora_inicio?: string | null;
  hora_fin?: string | null;
}

/** Rangos horarios de un turno (usa `rangos` o, si no vienen, hora_inicio/hora_fin). */
export function rangosDeTurno(turno: TurnoVisual | null | undefined): RangoHora[] {
  if (!turno) return [];
  if (turno.rangos?.length) return turno.rangos;
  return turno.hora_inicio && turno.hora_fin ? [{ inicio: turno.hora_inicio, fin: turno.hora_fin }] : [];
}

const cacheFranja = new Map<string, FranjaInfo>();

/** Franja (dia/tarde/noche/descanso) de un turno, con cache para no recalcular en cada ciclo de deteccion. */
export function franjaDeTurno(turno: TurnoVisual | null | undefined, nocturnoInicio = '19:00'): FranjaInfo {
  if (turno?.es_descanso) return FRANJAS['descanso'];
  const rangos = rangosDeTurno(turno);
  const clave = rangos.map(r => r.inicio + r.fin).join('|') + '@' + nocturnoInicio;
  let franja = cacheFranja.get(clave);
  if (!franja) {
    franja = franjaDeRangos(rangos, nocturnoInicio);
    cacheFranja.set(clave, franja);
  }
  return franja;
}

/** Iniciales para el avatar (maximo dos letras). */
export function iniciales(nombre: string | null | undefined): string {
  const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase() || '?';
}

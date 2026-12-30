/** Fechas sin hora en formato AAAA-MM-DD, siempre en horario local. */
export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
export const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export function aFecha(iso: string): Date {
  const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  return new Date(anio, mes - 1, dia);
}

export function aIso(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

export function hoyIso(): string {
  return aIso(new Date());
}

export function sumarDias(iso: string, dias: number): string {
  const fecha = aFecha(iso);
  fecha.setDate(fecha.getDate() + dias);
  return aIso(fecha);
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86_400_000);
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const fecha = aFecha(iso);
  const anio = fecha.getFullYear() === new Date().getFullYear() ? '' : ` ${fecha.getFullYear()}`;
  return `${fecha.getDate()} ${MESES[fecha.getMonth()]}${anio}`;
}

/** Lunes de la semana a la que pertenece la fecha. */
export function lunesDe(iso: string): string {
  return sumarDias(iso, -((aFecha(iso).getDay() + 6) % 7));
}

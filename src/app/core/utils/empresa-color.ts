/**
 * Color fijo por empresa. La misma empresa se ve siempre con el mismo color en el selector
 * y en la barra superior, para que el usuario reconozca de un vistazo en qué empresa está
 * registrando información. Tonos con contraste AA sobre su fondo claro.
 */
export interface ColorEmpresa {
  fondo: string;
  texto: string;
}

const PALETA: ColorEmpresa[] = [
  { fondo: '#e3ecfb', texto: '#1d4ba8' }, // azul
  { fondo: '#dcf1ea', texto: '#13684d' }, // verde
  { fondo: '#f6e7d8', texto: '#8a4a12' }, // ámbar
  { fondo: '#ece4f7', texto: '#5b3596' }, // violeta
  { fondo: '#f7e1e4', texto: '#9b2c3d' }, // granate
  { fondo: '#dff0f4', texto: '#145f72' }, // petróleo
  { fondo: '#ecebe0', texto: '#5c5a1d' }, // oliva
  { fondo: '#e6e8ec', texto: '#3a4556' }, // pizarra
];

export function colorEmpresa(id: number): ColorEmpresa {
  return PALETA[Math.abs(id) % PALETA.length];
}

/** Sigla corta para el distintivo: el prefijo de la empresa o las iniciales del nombre. */
export function siglaEmpresa(prefijo: string | null | undefined, nombre: string): string {
  const p = (prefijo ?? '').trim();
  if (p !== '') {
    return p.slice(0, 4).toUpperCase();
  }
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
}

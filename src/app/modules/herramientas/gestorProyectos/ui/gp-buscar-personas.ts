import { UsuarioGp } from '../gestor-proyectos.models';

/** Las empresas pueden tener más de mil usuarios: se pinta solo el comienzo de la lista. */
const MAX_RESULTADOS = 30;

const normalizar = (texto: string): string => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Busca por nombre o correo, sin distinguir tildes ni mayúsculas. */
export function filtrarPersonas(usuarios: UsuarioGp[], texto: string): UsuarioGp[] {
  const buscar = normalizar(texto);
  return usuarios.filter(u => normalizar(`${u.name} ${u.email ?? ''}`).includes(buscar)).slice(0, MAX_RESULTADOS);
}

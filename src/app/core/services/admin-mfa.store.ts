/**
 * Prueba de la verificación en dos pasos del panel Administrador.
 * Vive en sessionStorage: se pierde al cerrar la pestaña y no se comparte entre pestañas.
 * Lo usan el interceptor HTTP (sin inyección, para no crear dependencias circulares) y el guard.
 */
export const CLAVE_ADMIN_MFA = 'admin_mfa';

interface PruebaGuardada {
  prueba: string;
  vence: string;
}

export function guardarPruebaMfa(prueba: string, vence: string): void {
  sessionStorage.setItem(CLAVE_ADMIN_MFA, JSON.stringify({ prueba, vence }));
}

/** La prueba si sigue vigente (con un margen de 15 s), o null. */
export function pruebaMfaVigente(): PruebaGuardada | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE_ADMIN_MFA) ?? 'null') as PruebaGuardada | null;
    if (v && typeof v.prueba === 'string' && Date.parse(v.vence) - 15000 > Date.now()) {
      return v;
    }
  } catch {
    // dato dañado
  }
  sessionStorage.removeItem(CLAVE_ADMIN_MFA);
  return null;
}

export function limpiarPruebaMfa(): void {
  sessionStorage.removeItem(CLAVE_ADMIN_MFA);
}

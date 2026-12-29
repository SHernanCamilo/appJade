import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';
import { esRutaInterna } from '../../core/utils/url-app';

/**
 * Página de inicio de sesión: si ya hay una sesión viva, se continúa adentro en lugar de pedir de nuevo
 * las credenciales. "Viva" lo confirma el servidor: un token sin vencer pudo cerrarse en otra pestaña
 * o invalidarse al renovarse. Si está muerta se limpia y se muestra el formulario.
 */
export const invitadoGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    // Token vencido o dañado: no sirve de nada conservarlo
    if (auth.token) {
      auth.descartarSesionLocal();
    }
    return true;
  }

  return auth.sesionViva().pipe(
    map(viva => {
      if (!viva) {
        auth.descartarSesionLocal();
        return true;
      }
      const pedido = route.queryParamMap.get('returnUrl');
      return router.parseUrl(auth.destinoTrasLogin(destinoInicial(pedido)));
    }),
  );
};

/** A dónde va un usuario con sesión: el tablero si ese es su rol, la ruta pedida si es interna, o el dashboard. */
function destinoInicial(pedido: string | null): string {
  try {
    const roles: string[] = JSON.parse(localStorage.getItem('user') ?? 'null')?.roles ?? [];
    if (roles.some(r => String(r).toLowerCase() === 'tablero')) {
      return '/tableroUrgencias';
    }
  } catch {
    // dato dañado: se ignora
  }
  return esRutaInterna(pedido) ? pedido : '/dashboard';
}

import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { limpiarPruebaMfa, pruebaMfaVigente } from '../services/admin-mfa.store';
import { environment } from '../../environments/environment';

/** Rutas del panel que no exigen la verificación (sirven justamente para hacerla). */
const SIN_MFA = /\/control\/(yo|mfa\/)/;

/**
 * Envía la prueba de verificación en dos pasos en las llamadas al panel Administrador (/control/*)
 * y, si el servidor la pide o la rechaza, lleva a la pantalla de verificación.
 */
export const adminMfaInterceptor: HttpInterceptorFn = (req, next) => {
  // Solo a la API propia (authInterceptor ya convirtió la ruta relativa en absoluta)
  if (!req.url.startsWith(`${environment.URL_SERVICIOS}/control/`)) {
    return next(req);
  }
  const router = inject(Router);
  const p = pruebaMfaVigente();
  const conPrueba = p ? req.clone({ setHeaders: { 'X-Admin-Mfa': p.prueba } }) : req;

  return next(conPrueba).pipe(
    catchError((error: HttpErrorResponse) => {
      const codigo = (error.error as { codigo?: string } | null)?.codigo;
      if (error.status === 403 && (codigo === 'MFA_REQUERIDO' || codigo === 'MFA_CONFIGURAR') && !SIN_MFA.test(req.url)) {
        limpiarPruebaMfa();
        const actual = router.url.startsWith('/administrador') ? router.url : '/administrador';
        void router.navigate(['/administrador/verificacion'], { queryParams: { r: actual } });
      }
      return throwError(() => error);
    }),
  );
};

import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { TokenService } from '../services/token.service';

const AUTH_REINTENTO = new HttpContextToken<boolean>(() => false);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const tokenService = inject(TokenService);

  const baseServicios = environment.URL_SERVICIOS;
  const yaTieneBase = req.url === baseServicios || req.url.startsWith(`${baseServicios}/`);
  if (req.url.startsWith('/') && !yaTieneBase) {
    req = req.clone({ url: `${baseServicios}${req.url}` });
  }

  const esLogin = req.url.includes('/auth/login') || req.url.includes('/auth/microsoft');
  const esRenovacion = req.url.includes('/auth/refresh');
  const esTableroPublico = req.url.includes('/public/tableros/');

  const token = localStorage.getItem('token');
  if (token) {
    req = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }

  if (token && !esLogin && !esRenovacion && !esTableroPublico) {
    tokenService.marcarActividad();
  }

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || esLogin || esRenovacion || esTableroPublico) {
        return throwError(() => error);
      }

      const pendiente = tokenService.esperarRefresh();
      if (pendiente && !req.context.get(AUTH_REINTENTO)) {
        return from(pendiente).pipe(
          switchMap((nuevo) => {
            if (!nuevo) {
              return throwError(() => error);
            }
            return next(req.clone({
              setHeaders: { Authorization: `Bearer ${nuevo}` },
              context: req.context.set(AUTH_REINTENTO, true)
            }));
          })
        );
      }

      const vigente = localStorage.getItem('token');
      if (vigente && token && vigente !== token && !req.context.get(AUTH_REINTENTO)) {
        return next(req.clone({
          setHeaders: { Authorization: `Bearer ${vigente}` },
          context: req.context.set(AUTH_REINTENTO, true)
        }));
      }

      if (tokenService.hayCierreRegistrado()) {
        tokenService.solicitarCierre();
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('sidebar_modules');
        router.navigate(['/login'], {
          queryParams: { returnUrl: router.url, reason: 'session_expired' }
        });
      }

      return throwError(() => error);
    })
  );
};

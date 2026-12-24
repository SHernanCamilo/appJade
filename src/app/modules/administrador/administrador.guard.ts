import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AdministradorService } from './administrador.service';
import { pruebaMfaVigente } from '../../core/services/admin-mfa.store';

/** Secciones del Administrador en orden de prioridad, con el permiso que exige cada una. */
export const SECCIONES: { ruta: string; permiso: string }[] = [
  { ruta: 'resumen', permiso: 'admin.resumen.ver' },
  { ruta: 'empresas', permiso: 'admin.empresas.ver' },
  { ruta: 'accesos', permiso: 'admin.accesos.ver' },
  { ruta: 'roles', permiso: 'admin.roles.ver' },
  { ruta: 'configuracion', permiso: 'admin.config.ver' },
  { ruta: 'auditoria', permiso: 'admin.auditoria.ver' },
];

/** Entra al Administrador quien tenga al menos un permiso. La API vuelve a validar cada petición. */
export const administradorGuard: CanActivateFn = () => {
  const router = inject(Router);
  const admin = inject(AdministradorService);
  return admin.cargarAcceso().pipe(
    map(() => admin.permisos().size > 0 ? true : router.createUrlTree(['/dashboard'])),
  );
};

/** Protege una sección concreta: `canActivate: [permisoGuard('admin.empresas.ver')]`. Respeta la vista previa de rol. */
export function permisoGuard(codigo: string): CanActivateFn {
  return () => {
    const router = inject(Router);
    const admin = inject(AdministradorService);
    return admin.cargarAcceso().pipe(
      map(() => admin.permisos().has(codigo) ? true : router.createUrlTree(['/administrador'])),
    );
  };
}

/** La ruta vacía lleva a la primera sección que el usuario (o el rol en vista previa) puede ver. */
export const inicioGuard: CanActivateFn = () => {
  const router = inject(Router);
  const admin = inject(AdministradorService);
  return admin.cargarAcceso().pipe(
    map(() => {
      const s = SECCIONES.find(x => admin.permisos().has(x.permiso));
      return s ? router.createUrlTree(['/administrador', s.ruta]) : router.createUrlTree(['/dashboard']);
    }),
  );
};

/**
 * Exige la verificación en dos pasos vigente antes de entrar a una sección.
 * Si falta, lleva a /administrador/verificacion y vuelve a la sección al terminar.
 */
export const mfaGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(AdministradorService).cargarAcceso().pipe(
    map(a => {
      if (!a.mfa?.requerido || pruebaMfaVigente() !== null) {
        return true;
      }
      return router.createUrlTree(['/administrador/verificacion'], { queryParams: { r: state.url } });
    }),
  );
};
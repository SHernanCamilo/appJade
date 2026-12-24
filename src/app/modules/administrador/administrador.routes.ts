import { Routes } from '@angular/router';
import { administradorGuard, inicioGuard, mfaGuard, permisoGuard } from './administrador.guard';

/** Sección protegida: verificación en dos pasos vigente y el permiso indicado. */
const seccion = (path: string, permiso: string, cargar: Routes[number]['loadComponent']): Routes[number] => ({
  path, canActivate: [mfaGuard, permisoGuard(permiso)], loadComponent: cargar,
});

export const ADMINISTRADOR_ROUTES: Routes = [
  {
    path: '',
    canActivate: [administradorGuard],
    loadComponent: () => import('./administrador-shell/administrador-shell.component').then(m => m.AdministradorShellComponent),
    children: [
      { path: '', pathMatch: 'full', canActivate: [mfaGuard, inicioGuard], children: [] },
      { path: 'verificacion', loadComponent: () => import('./verificacion/verificacion.component').then(m => m.VerificacionComponent) },
      seccion('resumen', 'admin.resumen.ver', () => import('./resumen/resumen.component').then(m => m.ResumenComponent)),
      seccion('empresas', 'admin.empresas.ver', () => import('./empresas/empresas.component').then(m => m.EmpresasComponent)),
      seccion('accesos', 'admin.accesos.ver', () => import('./accesos/accesos.component').then(m => m.AccesosComponent)),
      seccion('roles', 'admin.roles.ver', () => import('./roles/roles.component').then(m => m.RolesComponent)),
      seccion('configuracion', 'admin.config.ver', () => import('./configuracion/configuracion-global.component').then(m => m.ConfiguracionGlobalComponent)),
      seccion('auditoria', 'admin.auditoria.ver', () => import('./auditoria/auditoria.component').then(m => m.AuditoriaComponent)),
    ],
  },
];
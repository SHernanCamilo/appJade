import { Injectable, inject } from '@angular/core';

import { PermissionService } from '../../../../core/services/permission.service';

/**
 * Permisos del módulo Fichas Técnicas (solo para UX: el backend es el guardián real).
 *
 * El backend deja pasar a cualquier rol con `es_admin`, pero ese rol no siempre
 * trae cada código de `fichas-*` en su lista de permisos; por eso aquí también se
 * trata como autorizado al usuario con un rol administrador.
 */
@Injectable({ providedIn: 'root' })
export class FichasPermisosService {
  private readonly permisos = inject(PermissionService);

  /** true si el usuario tiene al menos uno de los códigos (o es administrador). */
  puede(...codigos: string[]): boolean {
    return this.esAdmin() || this.permisos.hasAnyPermission(codigos);
  }

  private esAdmin(): boolean {
    try {
      const crudo = localStorage.getItem('user');
      if (!crudo) {
        return false;
      }
      const usuario = JSON.parse(crudo) as { roles?: unknown };
      return (
        Array.isArray(usuario.roles) &&
        usuario.roles.some((rol) => typeof rol === 'object' && rol !== null && (rol as { es_admin?: unknown }).es_admin === true)
      );
    } catch {
      return false;
    }
  }
}

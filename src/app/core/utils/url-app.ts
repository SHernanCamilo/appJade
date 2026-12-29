/**
 * URLs de la aplicación respetando el <base href> con que se compiló.
 *
 * En producción la aplicación vive en https://jade.medilaser.com.co/plataform/ y la raíz del dominio
 * pertenece a otra aplicación. Una recarga completa a '/dashboard' terminaría fuera de Jade One:
 * toda navegación con window.location debe pasar por aquí. Las del Router de Angular ya lo respetan.
 */

/** URL absoluta dentro de la aplicación: urlApp('/dashboard') → https://.../plataform/dashboard */
export function urlApp(ruta: string): string {
  const relativa = (ruta || '').replace(/^\/+/, '');
  return new URL(relativa, document.baseURI).href;
}

/**
 * ¿La ruta es interna y segura para volver a ella tras iniciar sesión?
 * Evita redirecciones abiertas (//otro-sitio, https://...) y bucles hacia el login.
 */
export function esRutaInterna(ruta: string | null | undefined): ruta is string {
  if (!ruta || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.startsWith('/\\')) {
    return false;
  }
  const camino = ruta.split(/[?#]/)[0];
  return camino !== '/login' && !camino.startsWith('/auth/');
}

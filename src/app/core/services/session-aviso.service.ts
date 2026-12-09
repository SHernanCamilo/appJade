import { Injectable, signal } from '@angular/core';

/** Aviso de cierre de sesión. El formulario sigue montado hasta que la persona acepta. */
@Injectable({ providedIn: 'root' })
export class SessionAvisoService {
  readonly visible = signal(false);
  readonly titulo = signal('Sesión cerrada');
  readonly mensaje = signal('');

  private alAceptar: (() => void) | null = null;

  mostrar(titulo: string, mensaje: string, alAceptar: () => void): void {
    if (this.visible()) {
      return;
    }
    this.titulo.set(titulo);
    this.mensaje.set(mensaje);
    this.alAceptar = alAceptar;
    this.visible.set(true);
  }

  aceptar(): void {
    const continuar = this.alAceptar;
    this.alAceptar = null;
    this.visible.set(false);
    continuar?.();
  }

  ocultar(): void {
    this.alAceptar = null;
    this.visible.set(false);
  }
}

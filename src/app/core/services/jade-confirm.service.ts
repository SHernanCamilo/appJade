import { Injectable, signal } from '@angular/core';

export type ConfirmTone = 'danger' | 'warning' | 'info' | 'success';

export interface ConfirmOptions {
  titulo: string;
  mensaje: string;
  detalle?: string;
  tono?: ConfirmTone;
  labelAceptar?: string;
  labelCancelar?: string;
  icono?: string;
}

interface ConfirmState extends ConfirmOptions {
  visible: boolean;
  resolve: ((v: boolean) => void) | null;
}

/**
 * Servicio de confirmación personalizado.
 * Reemplaza window.confirm() con un diálogo visual consistente con el diseño Jade.
 *
 * Uso:
 *   const ok = await this.confirm.pedir({ titulo: '...', mensaje: '...', tono: 'danger' });
 *   if (!ok) return;
 */
@Injectable({ providedIn: 'root' })
export class JadeConfirmService {
  readonly estado = signal<ConfirmState>({
    visible: false,
    titulo: '',
    mensaje: '',
    tono: 'warning',
    resolve: null,
  });

  pedir(opts: ConfirmOptions): Promise<boolean> {
    return new Promise(resolve => {
      this.estado.set({
        visible: true,
        titulo: opts.titulo,
        mensaje: opts.mensaje,
        detalle: opts.detalle,
        tono: opts.tono ?? 'warning',
        labelAceptar: opts.labelAceptar ?? 'Confirmar',
        labelCancelar: opts.labelCancelar ?? 'Cancelar',
        icono: opts.icono,
        resolve,
      });
    });
  }

  responder(valor: boolean): void {
    const s = this.estado();
    if (s.resolve) s.resolve(valor);
    this.estado.set({ ...s, visible: false, resolve: null });
  }
}

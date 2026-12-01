import { Injectable } from '@angular/core';
import { driver, Driver, DriveStep } from 'driver.js';

/** Un paso de una guia. Sin `selector`, el paso se muestra centrado (introduccion o cierre). */
export interface PasoGuia {
  /** Selector CSS del elemento a resaltar. Se recomienda `[data-tour="nombre"]`. */
  selector?: string;
  titulo: string;
  descripcion: string;
  lado?: 'top' | 'right' | 'bottom' | 'left';
  alinear?: 'start' | 'center' | 'end';
}

/**
 * Guias interactivas (Driver.js) para todos los modulos.
 *
 * Uso en un componente:
 *   private readonly tour = inject(TourService);
 *   iniciarGuia()  { this.tour.iniciar(PASOS); }                       // desde un boton "Guia"
 *   ngAfterViewInit() { this.tour.iniciarSiPrimeraVez('mi-modulo-v1', PASOS); }  // solo la primera vez
 *
 * Buenas practicas:
 *   - Marca los elementos con `data-tour="nombre"` en lugar de usar clases de estilo.
 *   - Si cambias el contenido de una guia, sube el sufijo de su id (-v2) para que vuelva a mostrarse.
 *   - Los pasos cuyo elemento no esta visible se omiten solos, asi una guia sirve para varias vistas.
 */
@Injectable({ providedIn: 'root' })
export class TourService {
  private activo: Driver | null = null;

  /** Inicia la guia. Devuelve false si no habia ningun paso aplicable. */
  iniciar(pasos: PasoGuia[], opciones: { id?: string } = {}): boolean {
    this.detener();

    const aplicables = pasos.filter(p => !p.selector || this.esVisible(p.selector));
    if (!aplicables.length) return false;

    const steps: DriveStep[] = aplicables.map(p => ({
      element: p.selector,
      popover: {
        title: p.titulo,
        description: p.descripcion,
        side: p.lado ?? 'bottom',
        align: p.alinear ?? 'center'
      }
    }));

    this.activo = driver({
      steps,
      showProgress: true,
      progressText: '{{current}} de {{total}}',
      nextBtnText: 'Siguiente',
      prevBtnText: 'Anterior',
      doneBtnText: 'Entendido',
      popoverClass: 'jade-tour',
      overlayOpacity: 0.55,
      stagePadding: 6,
      stageRadius: 10,
      smoothScroll: true,
      allowClose: true,
      onDestroyed: () => {
        if (opciones.id) this.marcarVisto(opciones.id);
        this.activo = null;
      }
    });

    this.activo.drive();
    return true;
  }

  /** Inicia la guia solo si la persona aun no la ha visto. */
  iniciarSiPrimeraVez(id: string, pasos: PasoGuia[]): boolean {
    if (this.yaVisto(id)) return false;
    return this.iniciar(pasos, { id });
  }

  detener(): void {
    this.activo?.destroy();
    this.activo = null;
  }

  yaVisto(id: string): boolean {
    return localStorage.getItem(this.clave(id)) === '1';
  }

  marcarVisto(id: string): void {
    localStorage.setItem(this.clave(id), '1');
  }

  /** Permite volver a mostrar una guia automaticamente. */
  reiniciar(id: string): void {
    localStorage.removeItem(this.clave(id));
  }

  private clave(id: string): string {
    let usuario = 'anon';
    try {
      usuario = String(JSON.parse(localStorage.getItem('user') ?? '{}')?.id ?? 'anon');
    } catch { /* sin usuario valido: se usa la clave generica */ }
    return `jade_guia_${usuario}_${id}`;
  }

  private esVisible(selector: string): boolean {
    const el = document.querySelector<HTMLElement>(selector);
    return !!el && el.getClientRects().length > 0;
  }
}

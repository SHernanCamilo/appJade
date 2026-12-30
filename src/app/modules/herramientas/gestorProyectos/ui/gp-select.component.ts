import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';

export interface OpcionSelectGp {
  valor: string | number | null;
  nombre: string;
  deshabilitada?: boolean;
  color?: string;
}

/** Desplegable propio: el menú nativo del navegador no sigue el estilo del gestor. */
@Component({
  selector: 'gp-select',
  standalone: true,
  template: `
    <button type="button" class="gp-control gp-select-boton" aria-haspopup="listbox" [attr.aria-expanded]="abierto()"
      [attr.aria-label]="etiqueta() || null" [disabled]="deshabilitado()" (click)="alternar()">
      @if (elegida()?.color) { <i class="gp-punto" [style.background]="elegida()!.color"></i> }
      <span class="gp-corta" [class.gp-suave]="!elegida() || elegida()?.deshabilitada">{{ elegida()?.nombre || marcador() }}</span>
      <i class="bi bi-chevron-down gp-flecha"></i>
    </button>
    @if (abierto()) {
      <div class="gp-select-menu" role="listbox" [style.left.px]="menu().left" [style.top.px]="menu().top" [style.width.px]="menu().width">
        @for (o of opciones(); track o.valor) {
          <button type="button" role="option" [attr.aria-selected]="o.valor === valor()" [disabled]="!!o.deshabilitada"
            [class.activo]="o.valor === valor()" (click)="elegir(o)">
            @if (o.color) { <i class="gp-punto" [style.background]="o.color"></i> }
            <span class="gp-corta">{{ o.nombre }}</span>
            @if (o.valor === valor()) { <i class="bi bi-check2"></i> }
          </button>
        }
      </div>
    }
  `
})
export class GpSelectComponent {
  readonly valor = model<string | number | null>(null);
  readonly opciones = input<OpcionSelectGp[]>([]);
  readonly deshabilitado = input(false);
  readonly marcador = input('Seleccionar');
  readonly etiqueta = input('');

  readonly abierto = signal(false);
  readonly menu = signal({ left: 0, top: 0, width: 0 });
  readonly elegida = computed(() => this.opciones().find(o => o.valor === this.valor()) ?? null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly alDesplazar = (evento: Event) => {
    if (!this.host.nativeElement.contains(evento.target as Node)) {
      this.cerrar();
    }
  };

  alternar(): void {
    if (this.deshabilitado()) {
      return;
    }
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    this.ubicar();
    this.abierto.set(true);
    document.addEventListener('scroll', this.alDesplazar, true);
  }

  elegir(opcion: OpcionSelectGp): void {
    if (opcion.deshabilitada) {
      return;
    }
    this.valor.set(opcion.valor);
    this.cerrar();
    this.host.nativeElement.querySelector('button')?.focus();
  }

  cerrar(): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    document.removeEventListener('scroll', this.alDesplazar, true);
  }

  @HostListener('document:mousedown', ['$event.target'])
  cerrarFuera(destino: EventTarget | null): void {
    if (!this.host.nativeElement.contains(destino as Node)) {
      this.cerrar();
    }
  }

  @HostListener('window:resize')
  alRedimensionar(): void {
    this.cerrar();
  }

  /** Escape cierra la lista y no el panel que la contiene. */
  @HostListener('document:keydown.escape', ['$event'])
  alEscapar(evento: Event): void {
    if (this.abierto()) {
      evento.stopPropagation();
      this.cerrar();
    }
  }

  private ubicar(): void {
    const boton = this.host.nativeElement.querySelector('button');
    if (!boton) {
      return;
    }
    const caja = boton.getBoundingClientRect();
    const alto = Math.min(240, this.opciones().length * 34 + 12);
    const cabeAbajo = window.innerHeight - caja.bottom >= alto + 8;
    this.menu.set({
      left: caja.left,
      width: Math.max(caja.width, 160),
      top: cabeAbajo ? caja.bottom + 4 : Math.max(8, caja.top - alto - 4)
    });
  }
}

import { Component, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';
import {
  COLOR_ESTADO,
  ESTADOS,
  ETIQUETA_ESTADO,
  ETIQUETA_PRIORIDAD,
  EstadoTarea,
  PrioridadTarea
} from '../gestor-proyectos.models';

/** Estado de una tarea. Si es editable, la propia insignia permite cambiarlo. */
@Component({
  selector: 'gp-estado',
  standalone: true,
  template: `
    <span class="gp-insignia" [class.gp-insignia-boton]="editable()" [attr.data-estado]="valor()" (click)="alternar($event)">
      <i class="gp-punto"></i>{{ etiquetas[valor()] }}
      @if (editable()) { <i class="bi bi-chevron-down gp-insignia-flecha"></i> }
    </span>
    @if (abierto()) {
      <div class="gp-select-menu" role="listbox" [style.left.px]="menu().left" [style.top.px]="menu().top" [style.width.px]="menu().width">
        @for (e of estados; track e) {
          <button type="button" role="option" [attr.aria-selected]="e === valor()" [class.activo]="e === valor()" (click)="elegir(e, $event)">
            <i class="gp-punto" [style.background]="colores[e]"></i>
            <span class="gp-corta">{{ etiquetas[e] }}</span>
            @if (e === valor()) { <i class="bi bi-check2"></i> }
          </button>
        }
      </div>
    }
  `
})
export class GpEstadoComponent {
  readonly valor = input.required<EstadoTarea>();
  readonly editable = input(false);
  readonly cambio = output<EstadoTarea>();
  readonly estados = ESTADOS;
  readonly etiquetas = ETIQUETA_ESTADO;
  readonly colores = COLOR_ESTADO;
  readonly abierto = signal(false);
  readonly menu = signal({ left: 0, top: 0, width: 168 });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly alDesplazar = (evento: Event) => {
    if (!this.host.nativeElement.contains(evento.target as Node)) {
      this.cerrar();
    }
  };

  alternar(evento: Event): void {
    evento.stopPropagation();
    if (!this.editable()) {
      return;
    }
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    const caja = this.host.nativeElement.getBoundingClientRect();
    const alto = this.estados.length * 34 + 12;
    const cabeAbajo = window.innerHeight - caja.bottom >= alto + 8;
    this.menu.set({
      left: caja.left,
      width: 168,
      top: cabeAbajo ? caja.bottom + 4 : Math.max(8, caja.top - alto - 4)
    });
    this.abierto.set(true);
    document.addEventListener('scroll', this.alDesplazar, true);
  }

  elegir(estado: EstadoTarea, evento: Event): void {
    evento.stopPropagation();
    this.cerrar();
    if (estado !== this.valor()) {
      this.cambio.emit(estado);
    }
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

  @HostListener('document:keydown.escape', ['$event'])
  alEscapar(evento: Event): void {
    if (this.abierto()) {
      evento.stopPropagation();
      this.cerrar();
    }
  }
}

@Component({
  selector: 'gp-prioridad',
  standalone: true,
  template: `<span class="gp-insignia gp-insignia-plana" [attr.data-prioridad]="valor()">{{ etiquetas[valor()] }}</span>`
})
export class GpPrioridadComponent {
  readonly valor = input.required<PrioridadTarea>();
  readonly etiquetas = ETIQUETA_PRIORIDAD;
}

/** Anillo de avance. */
@Component({
  selector: 'gp-anillo',
  standalone: true,
  template: `
    <svg class="gp-anillo" viewBox="0 0 20 20" [attr.width]="tam()" [attr.height]="tam()" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="7.5" class="gp-anillo-valor" [style.stroke]="color()" [attr.stroke-dasharray]="arco()" />
    </svg>
  `
})
export class GpAnilloComponent {
  readonly valor = input.required<number>();
  readonly tam = input(16);
  readonly arco = computed(() => `${(this.valor() / 100) * 47.12} 47.12`);
  readonly color = computed(() => (this.valor() >= 75 ? '#10b981' : this.valor() >= 40 ? '#f59e0b' : '#f43f5e'));
}

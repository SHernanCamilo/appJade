import { Component, computed, input } from '@angular/core';
import { GpAvatarComponent } from './gp-avatar.component';

/** Avatares superpuestos de los responsables; los que no caben se resumen en +N. */
@Component({
  selector: 'gp-avatares',
  standalone: true,
  imports: [GpAvatarComponent],
  template: `
    <span class="gp-avatares" [title]="nombres().join(', ') || 'Sin asignar'">
      @for (nombre of visibles(); track $index) {
        <gp-avatar [nombre]="nombre" [tam]="tam()" />
      } @empty {
        <gp-avatar [tam]="tam()" />
      }
      @if (resto()) {
        <b [style.height.px]="tam()" [style.min-width.px]="tam()">+{{ resto() }}</b>
      }
    </span>
  `
})
export class GpAvataresComponent {
  readonly nombres = input<string[]>([]);
  readonly tam = input(22);
  readonly max = input(3);

  readonly visibles = computed(() =>
    this.nombres().slice(0, this.nombres().length > this.max() ? this.max() - 1 : this.max()));
  readonly resto = computed(() => this.nombres().length - this.visibles().length);
}

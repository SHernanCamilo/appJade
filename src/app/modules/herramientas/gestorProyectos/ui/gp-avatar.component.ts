import { Component, computed, input } from '@angular/core';

/** Círculo con las iniciales de la persona; punteado si no hay nadie asignado. */
@Component({
  selector: 'gp-avatar',
  standalone: true,
  template: `
    <span
      class="gp-avatar"
      [class.gp-avatar-vacio]="!nombre()"
      [style.width.px]="tam()"
      [style.height.px]="tam()"
      [style.font-size.px]="tam() * 0.38"
      [style.background]="fondo()"
      [title]="nombre() || 'Sin asignar'"
    >{{ iniciales() }}</span>
  `
})
export class GpAvatarComponent {
  readonly nombre = input<string | null | undefined>(null);
  readonly tam = input(26);

  readonly iniciales = computed(() =>
    (this.nombre() ?? '').trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0)).join('').toUpperCase()
  );

  readonly fondo = computed(() => {
    const nombre = this.nombre();
    if (!nombre) {
      return null;
    }
    let suma = 0;
    for (const letra of nombre) {
      suma = (suma * 31 + letra.charCodeAt(0)) % 360;
    }
    return `linear-gradient(135deg, hsl(${suma} 60% 48%), hsl(${(suma + 40) % 360} 60% 38%))`;
  });
}

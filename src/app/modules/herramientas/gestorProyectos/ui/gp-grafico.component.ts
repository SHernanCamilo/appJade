import { Component, computed, input, signal } from '@angular/core';
import { SerieGrafico } from '../gestor-proyectos.models';

const ANCHO = 1000;
const ALTO = 240;
let siguienteId = 0;

function trazo(valores: number[], maximo: number, alto: number, margen: number): string {
  if (!valores.length) {
    return '';
  }
  const x = (i: number) => (valores.length > 1 ? (i / (valores.length - 1)) * ANCHO : ANCHO / 2);
  const y = (v: number) => alto - margen - (v / maximo) * (alto - margen * 2);
  let camino = `M${x(0)},${y(valores[0])}`;
  for (let i = 1; i < valores.length; i++) {
    const medio = (x(i - 1) + x(i)) / 2;
    camino += ` C${medio},${y(valores[i - 1])} ${medio},${y(valores[i])} ${x(i)},${y(valores[i])}`;
  }
  return camino;
}

/** Gráfico de áreas con detalle al pasar el cursor. */
@Component({
  selector: 'gp-grafico',
  standalone: true,
  template: `
    <div class="gp-grafico" (pointermove)="mover($event)" (pointerleave)="indice.set(null)">
      <span class="gp-grafico-max">{{ maximo() }}</span>
      <svg [attr.viewBox]="'0 0 ${ANCHO} ${ALTO}'" preserveAspectRatio="none" role="img" [attr.aria-label]="descripcion()">
        <defs>
          @for (s of series(); track s.nombre; let i = $index) {
            <linearGradient [attr.id]="id + '-' + i" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" [attr.stop-color]="s.color" stop-opacity="0.32" />
              <stop offset="100%" [attr.stop-color]="s.color" stop-opacity="0.02" />
            </linearGradient>
          }
        </defs>
        @for (linea of [10, 65, 120, 175, 230]; track linea) {
          <line x1="0" [attr.x2]="${ANCHO}" [attr.y1]="linea" [attr.y2]="linea" class="gp-grafico-guia" />
        }
        @for (s of trazos(); track s.nombre; let i = $index) {
          @if (!s.punteada) {
            <path [attr.d]="s.area" [attr.fill]="'url(#' + id + '-' + i + ')'" />
          }
          <path [attr.d]="s.linea" fill="none" [attr.stroke]="s.color" stroke-width="2"
            [attr.stroke-dasharray]="s.punteada ? '4 4' : null" vector-effect="non-scaling-stroke" />
        }
        @if (indice() !== null) {
          <line class="gp-grafico-cursor" y1="0" [attr.y2]="${ALTO}" [attr.x1]="posicion() * ${ANCHO / 100}" [attr.x2]="posicion() * ${ANCHO / 100}" vector-effect="non-scaling-stroke" />
        }
      </svg>
      @if (indice() !== null) {
        <div class="gp-tooltip" [style.left.%]="posicion()" [class.gp-tooltip-izq]="posicion() > 60">
          <strong>{{ etiquetas()[indice()!] }}</strong>
          @for (s of series(); track s.nombre) {
            <span><i [style.background]="s.color"></i>{{ s.nombre }} <b>{{ s.valores[indice()!] }}</b></span>
          }
        </div>
      }
      <div class="gp-grafico-ejes">
        @for (e of marcas(); track $index) { <span>{{ e }}</span> }
      </div>
    </div>
  `
})
export class GpGraficoComponent {
  readonly series = input.required<SerieGrafico[]>();
  readonly etiquetas = input.required<string[]>();

  readonly id = `gp-grafico-${siguienteId++}`;
  readonly indice = signal<number | null>(null);

  readonly maximo = computed(() => Math.max(1, ...this.series().flatMap(s => s.valores)));

  readonly trazos = computed(() =>
    this.series().map(s => {
      const linea = trazo(s.valores, this.maximo(), ALTO, 10);
      return { ...s, linea, area: linea ? `${linea} L${ANCHO},${ALTO} L0,${ALTO} Z` : '' };
    })
  );

  /** Hasta siete etiquetas repartidas de extremo a extremo. */
  readonly marcas = computed(() => {
    const todas = this.etiquetas();
    if (todas.length <= 7) {
      return todas;
    }
    return Array.from({ length: 7 }, (_, i) => todas[Math.round((i * (todas.length - 1)) / 6)]);
  });

  readonly posicion = computed(() => {
    const total = this.etiquetas().length;
    return total > 1 ? ((this.indice() ?? 0) / (total - 1)) * 100 : 50;
  });

  readonly descripcion = computed(() =>
    this.series().map(s => `${s.nombre}: ${s.valores.join(', ')}`).join('. ')
  );

  mover(evento: PointerEvent): void {
    const caja = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const total = this.etiquetas().length;
    const indice = Math.round(((evento.clientX - caja.left) / caja.width) * (total - 1));
    this.indice.set(total ? Math.max(0, Math.min(total - 1, indice)) : null);
  }
}

/** Línea de tendencia en miniatura para los indicadores. */
@Component({
  selector: 'gp-tendencia',
  standalone: true,
  template: `
    <svg class="gp-tendencia" viewBox="0 0 ${ANCHO} 60" preserveAspectRatio="none" aria-hidden="true">
      <path [attr.d]="linea()" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" />
    </svg>
  `
})
export class GpTendenciaComponent {
  readonly valores = input.required<number[]>();
  readonly linea = computed(() => trazo(this.valores(), Math.max(1, ...this.valores()), 60, 6));
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IndicadorKpi } from '../../models/cuadro-turnos.models';

/** Franja de indicadores del cuadro (personas, horas, cobertura, alertas). */
@Component({
  selector: 'app-cuadro-kpis',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <ul class="kpis" role="list">
        @for (k of items(); track k.etiqueta) {
          <li class="kpi" [class]="'tono-' + (k.tono ?? 'neutro')">
            <span class="kpi-icono"><i [class]="k.icono" aria-hidden="true"></i></span>
            <span class="kpi-texto">
              <span class="kpi-etiqueta">{{ k.etiqueta }}</span>
              <span class="kpi-valor">{{ k.valor }}</span>
              @if (k.detalle) { <span class="kpi-detalle">{{ k.detalle }}</span> }
            </span>
          </li>
        }
      </ul>
    }
  `,
  styles: [`
    :host { display: block; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.75rem; margin: 0 0 1rem; padding: 0; list-style: none; }
    .kpi { display: flex; align-items: center; gap: 0.8rem; padding: 0.85rem 1rem; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04); }
    .kpi-icono { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 11px; font-size: 1.1rem; background: #f3f4f6; color: #4b5563; }
    .kpi-texto { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .kpi-etiqueta { font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280; }
    .kpi-valor { font-size: 1.35rem; font-weight: 800; color: #111827; }
    .kpi-detalle { font-size: 0.72rem; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tono-info .kpi-icono { background: #e0e7ff; color: #4338ca; }
    .tono-ok .kpi-icono { background: #d1fae5; color: #047857; }
    .tono-aviso .kpi-icono { background: #fef3c7; color: #b45309; }
    .tono-alerta .kpi-icono { background: #fee2e2; color: #b91c1c; }
    .tono-alerta .kpi-valor { color: #b91c1c; }
  `]
})
export class CuadroKpisComponent {
  readonly items = input<IndicadorKpi[]>([]);
}

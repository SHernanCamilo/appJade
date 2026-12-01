import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { iniciales } from '../../utils/franja-turno.util';

export interface MiembroEquipo {
  id: number;
  nombre: string;
  email?: string | null;
  es_responsable?: number | boolean;
}

/** Panel lateral del calendario: elige hasta N personas para ver y asignar sus turnos. */
@Component({
  selector: 'app-equipo-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <aside class="eq" aria-label="Equipo">
      <header class="eq-cab">
        <h3>Equipo</h3>
        <span class="eq-cuenta">{{ miembros().length }}</span>
      </header>

      @if (seleccionados().length) {
        <div class="eq-seleccion">
          <span><i class="pi pi-users" aria-hidden="true"></i> {{ seleccionados().length }}/{{ max() }} seleccionados</span>
          <button type="button" (click)="limpiar.emit()" aria-label="Quitar selección"><i class="pi pi-times"></i></button>
        </div>
      }

      <label class="eq-buscar">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input type="search" placeholder="Buscar miembro" aria-label="Buscar miembro"
               [ngModel]="busqueda()" (ngModelChange)="busqueda.set($event)">
      </label>

      <ul class="eq-lista">
        @for (m of filtrados(); track m.id) {
          <li>
            <button type="button" class="eq-item"
                    [class.activo]="estaSeleccionado(m.id)"
                    [disabled]="!estaSeleccionado(m.id) && seleccionados().length >= max()"
                    (click)="alternar.emit(m)">
              <span class="eq-check" [class.on]="estaSeleccionado(m.id)">
                @if (estaSeleccionado(m.id)) { <i class="pi pi-check" aria-hidden="true"></i> }
              </span>
              <span class="eq-avatar" [class.jefe]="!!m.es_responsable">{{ iniciales(m.nombre) }}</span>
              <span class="eq-datos">
                <span class="eq-nombre">{{ m.nombre }}</span>
                <span class="eq-sub">{{ m.es_responsable ? 'Responsable' : (m.email || '') }}</span>
              </span>
            </button>
          </li>
        } @empty {
          <li class="eq-vacio">
            <i class="pi pi-users" aria-hidden="true"></i>
            {{ miembros().length ? 'Sin coincidencias' : 'La unidad no tiene personal' }}
          </li>
        }
      </ul>

      @if (seleccionados().length > 1) {
        <p class="eq-aviso"><i class="pi pi-bolt" aria-hidden="true"></i> Al guardar, el turno se asigna a las {{ seleccionados().length }} personas.</p>
      } @else if (miembros().length) {
        <p class="eq-pista"><i class="pi pi-info-circle" aria-hidden="true"></i> Elige hasta {{ max() }} personas.</p>
      }
    </aside>
  `,
  styles: [`
    :host { display: block; }
    .eq { display: flex; flex-direction: column; gap: 0.6rem; padding: 0.9rem; background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; box-shadow: 0 1px 3px rgba(17, 24, 39, 0.05); }
    .eq-cab { display: flex; align-items: center; justify-content: space-between; }
    .eq-cab h3 { margin: 0; font-size: 0.95rem; font-weight: 700; color: #111827; }
    .eq-cuenta { padding: 0.1rem 0.55rem; border-radius: 999px; background: #e0e7ff; color: #3730a3; font-size: 0.72rem; font-weight: 700; }
    .eq-seleccion { display: flex; align-items: center; justify-content: space-between; padding: 0.4rem 0.6rem; border-radius: 9px; background: #eef2ff; color: #3730a3; font-size: 0.78rem; font-weight: 600; }
    .eq-seleccion button { border: 0; background: transparent; color: #6366f1; cursor: pointer; border-radius: 6px; width: 24px; height: 24px; }
    .eq-seleccion button:hover { background: #e0e7ff; }
    .eq-buscar { position: relative; display: flex; align-items: center; }
    .eq-buscar i { position: absolute; left: 0.65rem; color: #9ca3af; font-size: 0.8rem; pointer-events: none; }
    .eq-buscar input { width: 100%; padding: 0.45rem 0.7rem 0.45rem 2rem; border: 1px solid #e5e7eb; border-radius: 9px; font-size: 0.82rem; }
    .eq-buscar input:focus { outline: none; border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.12); }
    .eq-lista { display: flex; flex-direction: column; gap: 3px; max-height: 420px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
    .eq-item { display: flex; align-items: center; gap: 0.6rem; width: 100%; padding: 0.45rem 0.5rem; border: 1px solid transparent; border-radius: 10px; background: transparent; text-align: left; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
    .eq-item:hover:not(:disabled) { background: #f9fafb; }
    .eq-item.activo { background: #eef2ff; border-color: #c7d2fe; }
    .eq-item:disabled { opacity: 0.45; cursor: not-allowed; }
    .eq-check { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1.5px solid #d1d5db; border-radius: 5px; background: #fff; color: #fff; font-size: 0.6rem; }
    .eq-check.on { border-color: #4f46e5; background: #4f46e5; }
    .eq-avatar { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, #818cf8, #6366f1); color: #fff; font-size: 0.7rem; font-weight: 700; }
    .eq-avatar.jefe { background: linear-gradient(135deg, #f59e0b, #d97706); }
    .eq-datos { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .eq-nombre { font-size: 0.82rem; font-weight: 600; color: #111827; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .eq-sub { font-size: 0.7rem; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .eq-vacio { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; padding: 1.5rem 0.5rem; color: #9ca3af; font-size: 0.82rem; }
    .eq-vacio i { font-size: 1.4rem; }
    .eq-pista, .eq-aviso { display: flex; align-items: center; gap: 0.4rem; margin: 0; font-size: 0.74rem; color: #6b7280; }
    .eq-aviso { padding: 0.4rem 0.6rem; border-radius: 8px; background: #fef3c7; color: #92400e; }
  `]
})
export class EquipoPanelComponent {
  readonly miembros = input<MiembroEquipo[]>([]);
  readonly seleccionados = input<number[]>([]);
  readonly max = input(3);

  readonly alternar = output<MiembroEquipo>();
  readonly limpiar = output<void>();

  readonly busqueda = signal('');
  readonly filtrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    return q ? this.miembros().filter(m => m.nombre.toLowerCase().includes(q)) : this.miembros();
  });

  estaSeleccionado(id: number): boolean {
    return this.seleccionados().includes(id);
  }

  iniciales(nombre: string): string {
    return iniciales(nombre);
  }
}

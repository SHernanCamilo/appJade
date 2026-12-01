import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';

export interface SucursalUsuario {
  id: number;
  nombre: string;
  empresa: string;
  total: number;
}

/**
 * Elige la unidad funcional. Si el usuario tiene mas de una sucursal a su cargo,
 * primero se elige la sucursal y despues una de sus unidades.
 */
@Component({
  selector: 'app-unidad-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DialogModule, DropdownModule],
  template: `
    <p-dialog [visible]="visible()" (visibleChange)="visible.set($event)" header="Unidad funcional"
              [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '34rem', maxWidth: '95vw' }">
      <div class="us">
        @if (multiSucursal()) {
          <div class="us-campo">
            <label for="us-sucursal"><i class="pi pi-building" aria-hidden="true"></i> Sucursal</label>
            <p-dropdown inputId="us-sucursal" [options]="opcionesSucursal()" optionLabel="label" optionValue="value"
                        [ngModel]="sucursalId()" (ngModelChange)="cambioSucursal.emit($event); busqueda.set('')"
                        placeholder="Selecciona una sucursal" appendTo="body" [style]="{ width: '100%' }" />
          </div>
        } @else if (sucursalActual()) {
          <span class="us-fija"><i class="pi pi-building" aria-hidden="true"></i> {{ sucursalActual()!.nombre }}</span>
        }

        @if (!multiSucursal() || sucursalId()) {
          <label class="us-buscar">
            <i class="pi pi-search" aria-hidden="true"></i>
            <input type="search" placeholder="Buscar unidad funcional" aria-label="Buscar unidad funcional"
                   [ngModel]="busqueda()" (ngModelChange)="busqueda.set($event)">
          </label>

          <ul class="us-lista">
            @for (u of filtradas(); track u.id) {
              <li>
                <button type="button" class="us-item" [class.activo]="u.id === unidadId()" (click)="seleccionar.emit(u)">
                  <span class="us-icono"><i class="pi pi-sitemap" aria-hidden="true"></i></span>
                  <span class="us-datos">
                    <span class="us-nombre">{{ u.nombre }}</span>
                    <span class="us-sub">{{ u.codigo }}@if (u.sede?.nombre) { · {{ u.sede.nombre }} }</span>
                  </span>
                  @if (u.id === unidadId()) { <i class="pi pi-check us-ok" aria-label="Seleccionada"></i> }
                </button>
              </li>
            } @empty {
              <li class="us-vacio">No hay unidades que coincidan.</li>
            }
          </ul>
        } @else {
          <p class="us-vacio"><i class="pi pi-info-circle" aria-hidden="true"></i> Selecciona una sucursal para ver sus unidades.</p>
        }
      </div>
    </p-dialog>
  `,
  styles: [`
    .us { display: flex; flex-direction: column; gap: 0.85rem; }
    .us-campo { display: flex; flex-direction: column; gap: 0.3rem; }
    .us-campo label { display: flex; align-items: center; gap: 0.4rem; font-size: 0.78rem; font-weight: 600; color: #374151; }
    .us-fija { align-self: flex-start; display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.75rem; border-radius: 999px; background: #eef2ff; color: #3730a3; font-size: 0.8rem; font-weight: 600; }
    .us-buscar { position: relative; display: flex; align-items: center; }
    .us-buscar i { position: absolute; left: 0.75rem; color: #9ca3af; pointer-events: none; }
    .us-buscar input { width: 100%; padding: 0.55rem 0.8rem 0.55rem 2.2rem; border: 1px solid #e5e7eb; border-radius: 10px; font-size: 0.88rem; }
    .us-buscar input:focus { outline: none; border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.12); }
    .us-lista { display: flex; flex-direction: column; gap: 4px; max-height: 340px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
    .us-item { display: flex; align-items: center; gap: 0.7rem; width: 100%; padding: 0.55rem 0.65rem; border: 1px solid transparent; border-radius: 10px; background: transparent; text-align: left; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
    .us-item:hover { background: #f9fafb; }
    .us-item.activo { background: #eef2ff; border-color: #c7d2fe; }
    .us-icono { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 9px; background: #f3f4f6; color: #6b7280; }
    .us-item.activo .us-icono { background: #e0e7ff; color: #4338ca; }
    .us-datos { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; flex: 1; }
    .us-nombre { font-size: 0.88rem; font-weight: 600; color: #111827; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .us-sub { font-size: 0.74rem; color: #6b7280; }
    .us-ok { color: #4f46e5; }
    .us-vacio { display: flex; align-items: center; gap: 0.4rem; margin: 0; padding: 1.25rem 0.5rem; color: #6b7280; font-size: 0.85rem; list-style: none; }
  `]
})
export class UnidadSelectorComponent {
  readonly visible = model(false);
  readonly unidades = input<any[]>([]);
  readonly sucursales = input<SucursalUsuario[]>([]);
  readonly sucursalId = input<number | null>(null);
  readonly unidadId = input<number | null>(null);

  readonly cambioSucursal = output<number | null>();
  readonly seleccionar = output<any>();

  readonly busqueda = signal('');

  readonly multiSucursal = computed(() => this.sucursales().length > 1);
  readonly opcionesSucursal = computed(() => this.sucursales().map(s => ({ label: `${s.nombre} (${s.total})`, value: s.id })));
  readonly sucursalActual = computed(() => this.sucursales().find(s => s.id === this.sucursalId()) ?? this.sucursales()[0] ?? null);

  readonly filtradas = computed(() => {
    const sid = this.sucursalId();
    const base = sid ? this.unidades().filter(u => (u.sucursal?.id ?? u.id_sucursal) === sid) : this.unidades();
    const q = this.busqueda().trim().toLowerCase();
    return q ? base.filter(u => `${u.nombre} ${u.codigo ?? ''} ${u.sede?.nombre ?? ''}`.toLowerCase().includes(q)) : base;
  });
}

import {
  ChangeDetectionStrategy, Component, ElementRef,
  EventEmitter, HostListener, Input, Output
} from '@angular/core';
import { CommonModule } from '@angular/common';

export type AccionContexto = 'editar' | 'novedad' | 'cambio';

export interface ItemMenuContexto {
  accion: AccionContexto;
  icono: string;
  label: string;
  descripcion: string;
  color: string;   // clase CSS o hex
  disponible: boolean;
}

/**
 * Menú contextual flotante que se muestra al hacer clic derecho sobre un turno.
 * Se posiciona junto al cursor y se cierra al hacer clic fuera o presionar Escape.
 */
@Component({
  selector: 'app-menu-contextual-turno',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (visible) {
      <div class="ctx-backdrop" (click)="cerrar()"></div>
      <div class="ctx-menu"
           [style.top.px]="posY"
           [style.left.px]="posX"
           role="menu"
           aria-label="Opciones del turno">
        <div class="ctx-info">
          <span class="ctx-info-nombre">{{ nombreEmpleado }}</span>
          <span class="ctx-info-fecha">{{ fecha }}</span>
          @if (turnoLabel) { <span class="ctx-info-turno">{{ turnoLabel }}</span> }
        </div>
        <div class="ctx-sep"></div>
        @for (item of items; track item.accion) {
          @if (item.disponible) {
            <button type="button" class="ctx-item" role="menuitem"
                    (click)="seleccionar(item.accion)">
              <span class="ctx-item-icono" [style.background]="item.color + '22'" [style.color]="item.color">
                <i [class]="item.icono" aria-hidden="true"></i>
              </span>
              <span class="ctx-item-texto">
                <span class="ctx-item-label">{{ item.label }}</span>
                <small class="ctx-item-desc">{{ item.descripcion }}</small>
              </span>
            </button>
          }
        }
      </div>
    }
  `,
  styles: [`
    .ctx-backdrop {
      position: fixed; inset: 0; z-index: 9998;
      background: transparent;
    }
    .ctx-menu {
      position: fixed; z-index: 9999;
      min-width: 240px;
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      box-shadow: 0 10px 40px rgba(0,0,0,.14), 0 2px 8px rgba(0,0,0,.08);
      padding: .4rem 0 .5rem;
      animation: ctx-pop .15s cubic-bezier(.34,1.56,.64,1);
      overflow: hidden;
    }
    @keyframes ctx-pop { from { opacity:0; transform:scale(.92) } to { opacity:1; transform:scale(1) } }

    .ctx-info {
      display: flex; flex-direction: column; padding: .55rem .9rem .45rem;
    }
    .ctx-info-nombre { font-size: .82rem; font-weight: 700; color: #111827; }
    .ctx-info-fecha  { font-size: .74rem; color: #6b7280; }
    .ctx-info-turno  { font-size: .72rem; color: #4f46e5; font-weight: 600; margin-top: .1rem; }

    .ctx-sep { height: 1px; background: #f3f4f6; margin: .3rem 0; }

    .ctx-item {
      display: flex; align-items: center; gap: .7rem;
      width: 100%; padding: .55rem .9rem;
      border: 0; background: transparent; cursor: pointer;
      text-align: left; transition: background .1s;
    }
    .ctx-item:hover { background: #f9fafb; }
    .ctx-item:active { background: #f3f4f6; }

    .ctx-item-icono {
      flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
      width: 34px; height: 34px; border-radius: 9px; font-size: .95rem;
    }
    .ctx-item-texto { display: flex; flex-direction: column; }
    .ctx-item-label { font-size: .86rem; font-weight: 600; color: #111827; }
    .ctx-item-desc  { font-size: .73rem; color: #6b7280; }
  `]
})
export class MenuContextualTurnoComponent {
  @Input() visible = false;
  @Input() posX = 0;
  @Input() posY = 0;
  @Input() nombreEmpleado = '';
  @Input() fecha = '';
  @Input() turnoLabel = '';
  @Input() tieneTurno = false;
  @Input() soloLectura = false;

  @Output() accion  = new EventEmitter<AccionContexto>();
  @Output() cerrado = new EventEmitter<void>();

  get items(): ItemMenuContexto[] {
    return [
      {
        accion: 'editar',
        icono: 'pi pi-pencil',
        label: 'Editar turno',
        descripcion: 'Cambiar plantilla, horario o marcarlo como descanso',
        color: '#4f46e5',
        disponible: !this.soloLectura,
      },
      {
        accion: 'novedad',
        icono: 'pi pi-flag',
        label: 'Registrar novedad',
        descripcion: 'Ausencia, permiso, vacaciones u otro motivo',
        color: '#d97706',
        disponible: this.tieneTurno && !this.soloLectura,
      },
      {
        accion: 'cambio',
        icono: 'pi pi-arrow-right-arrow-left',
        label: 'Cambio de turno',
        descripcion: 'Intercambio o cobertura con otro compañero',
        color: '#0891b2',
        disponible: this.tieneTurno && !this.soloLectura,
      },
    ];
  }

  seleccionar(a: AccionContexto): void {
    this.accion.emit(a);
    this.cerrar();
  }

  cerrar(): void {
    this.visible = false;
    this.cerrado.emit();
  }

  @HostListener('document:keydown.escape')
  onEsc(): void { if (this.visible) this.cerrar(); }
}

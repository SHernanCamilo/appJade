import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { JadeConfirmService } from '../../services/jade-confirm.service';

/** Diálogo de confirmación global — incluirlo UNA vez en AppComponent. */
@Component({
  selector: 'app-jade-confirm',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (svc.estado().visible) {
      <div class="jc-backdrop" (click)="svc.responder(false)" role="dialog" aria-modal="true"
           [attr.aria-labelledby]="'jc-titulo'" (keydown.escape)="svc.responder(false)">
        <div class="jc-panel" [class]="'tono-' + (svc.estado().tono ?? 'warning')"
             (click)="$event.stopPropagation()" tabindex="-1">
          <div class="jc-icono-wrap">
            <i [class]="iconoTono()" aria-hidden="true"></i>
          </div>
          <div class="jc-cuerpo">
            <h3 class="jc-titulo" id="jc-titulo">{{ svc.estado().titulo }}</h3>
            <p class="jc-mensaje">{{ svc.estado().mensaje }}</p>
            @if (svc.estado().detalle) {
              <p class="jc-detalle">{{ svc.estado().detalle }}</p>
            }
          </div>
          <div class="jc-pie">
            <button type="button" class="jc-btn-sec" (click)="svc.responder(false)">
              {{ svc.estado().labelCancelar ?? 'Cancelar' }}
            </button>
            <button type="button" class="jc-btn-pri" [class]="'jc-btn-' + (svc.estado().tono ?? 'warning')"
                    (click)="svc.responder(true)" cdkFocusInitial>
              {{ svc.estado().labelAceptar ?? 'Confirmar' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .jc-backdrop {
      position: fixed; inset: 0; z-index: 10000;
      background: rgba(0,0,0,.45); backdrop-filter: blur(2px);
      display: flex; align-items: center; justify-content: center;
      animation: jc-fade-in .15s ease;
    }
    @keyframes jc-fade-in { from { opacity: 0 } to { opacity: 1 } }

    .jc-panel {
      display: flex; flex-direction: column; gap: 0;
      width: 100%; max-width: 420px; margin: 1rem;
      background: #fff; border-radius: 18px;
      box-shadow: 0 20px 60px rgba(0,0,0,.18), 0 4px 16px rgba(0,0,0,.08);
      overflow: hidden; outline: none;
      animation: jc-pop .2s cubic-bezier(.34,1.56,.64,1);
    }
    @keyframes jc-pop { from { transform: scale(.9); opacity: 0 } to { transform: scale(1); opacity: 1 } }

    .jc-icono-wrap {
      display: flex; align-items: center; justify-content: center;
      padding: 1.6rem 1.5rem .8rem;
    }
    .jc-icono-wrap i {
      display: inline-flex; align-items: center; justify-content: center;
      width: 56px; height: 56px; border-radius: 50%; font-size: 1.6rem;
    }

    /* Tonos */
    .tono-danger  .jc-icono-wrap i { background: #fee2e2; color: #dc2626; }
    .tono-warning .jc-icono-wrap i { background: #fef3c7; color: #d97706; }
    .tono-info    .jc-icono-wrap i { background: #dbeafe; color: #2563eb; }
    .tono-success .jc-icono-wrap i { background: #d1fae5; color: #059669; }

    .jc-cuerpo { padding: .4rem 1.5rem 1.2rem; text-align: center; }
    .jc-titulo { margin: 0 0 .4rem; font-size: 1.1rem; font-weight: 800; color: #111827; }
    .jc-mensaje { margin: 0; font-size: .92rem; color: #374151; line-height: 1.55; }
    .jc-detalle { margin: .5rem 0 0; font-size: .8rem; color: #6b7280; line-height: 1.4;
                  padding: .5rem .75rem; background: #f9fafb; border-radius: 8px; text-align: left; }

    .jc-pie {
      display: flex; gap: .6rem; justify-content: flex-end;
      padding: .9rem 1.5rem 1.3rem; border-top: 1px solid #f3f4f6;
    }
    .jc-btn-sec {
      padding: .55rem 1.1rem; border: 1px solid #e5e7eb; border-radius: 10px;
      background: #fff; color: #374151; font-size: .88rem; font-weight: 600;
      cursor: pointer; transition: all .15s;
    }
    .jc-btn-sec:hover { background: #f3f4f6; border-color: #d1d5db; }
    .jc-btn-pri {
      padding: .55rem 1.3rem; border: 0; border-radius: 10px;
      font-size: .88rem; font-weight: 700; cursor: pointer; transition: all .15s;
      color: #fff;
    }
    .jc-btn-danger  { background: #dc2626; }  .jc-btn-danger:hover  { background: #b91c1c; }
    .jc-btn-warning { background: #d97706; }  .jc-btn-warning:hover { background: #b45309; }
    .jc-btn-info    { background: #2563eb; }  .jc-btn-info:hover    { background: #1d4ed8; }
    .jc-btn-success { background: #059669; }  .jc-btn-success:hover { background: #047857; }
  `]
})
export class JadeConfirmComponent {
  readonly svc = inject(JadeConfirmService);

  iconoTono(): string {
    const icons: Record<string, string> = {
      danger:  'pi pi-exclamation-triangle',
      warning: 'pi pi-exclamation-circle',
      info:    'pi pi-info-circle',
      success: 'pi pi-check-circle',
    };
    return icons[this.svc.estado().tono ?? 'warning'];
  }
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SessionAvisoService } from '../../services/session-aviso.service';

/** Modal de cierre de sesión. Va una sola vez en el componente raíz. */
@Component({
  selector: 'app-session-aviso',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (aviso.visible()) {
      <div class="sa-backdrop" role="dialog" aria-modal="true" aria-labelledby="sa-titulo">
        <div class="sa-panel">
          <div class="sa-icono">
            <i class="pi pi-clock" aria-hidden="true"></i>
          </div>
          <h3 id="sa-titulo">{{ aviso.titulo() }}</h3>
          <p>{{ aviso.mensaje() }}</p>
          <button type="button" class="sa-btn" (click)="aviso.aceptar()">Aceptar</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .sa-backdrop {
      position: fixed;
      inset: 0;
      z-index: 11000;
      background: rgba(15, 23, 42, .48);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .sa-panel {
      width: 100%;
      max-width: 420px;
      background: #fff;
      border-radius: 18px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, .18);
      padding: 1.6rem 1.5rem 1.3rem;
      text-align: center;
    }
    .sa-icono {
      display: flex;
      justify-content: center;
      margin-bottom: .8rem;
    }
    .sa-icono i {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: #fef3c7;
      color: #d97706;
      font-size: 1.5rem;
    }
    h3 {
      margin: 0 0 .45rem;
      font-size: 1.1rem;
      font-weight: 800;
      color: #111827;
    }
    p {
      margin: 0 0 1.2rem;
      font-size: .94rem;
      line-height: 1.55;
      color: #374151;
    }
    .sa-btn {
      min-width: 8rem;
      padding: .6rem 1.4rem;
      border: 0;
      border-radius: 10px;
      background: #d97706;
      color: #fff;
      font-size: .9rem;
      font-weight: 700;
      cursor: pointer;
    }
    .sa-btn:hover { background: #b45309; }
  `]
})
export class SessionAvisoComponent {
  readonly aviso = inject(SessionAvisoService);
}

import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { Observable, forkJoin } from 'rxjs';

import {
  AccionesFicha,
  AccionValidacion,
  EstadoValidacionAgremiacion,
  Ficha,
} from '../../models/ficha.model';
import { FichasTecnicasService } from '../../services/fichas-tecnicas.service';
import { EstadoBadgeComponent } from '../../shared/estado-badge.component';
import { interpretarErrorFicha } from '../../shared/ficha-error.util';

/** Resultado de una acción de validación completada con éxito. */
export interface ValidacionCompletada {
  idFicha: number;
  accion: AccionValidacion | 'reenviar_agremiacion';
}

/**
 * Panel de validación de una ficha (diálogo reutilizable).
 *
 * Carga la ficha, las acciones que el backend habilita para el usuario
 * (`/acciones`) y, si la ficha espera a la agremiación, el estado del enlace
 * (`/agremiacion`). El front no replica la matriz de estados y roles: solo
 * muestra los botones cuyo flag viene en `true`.
 *
 * Trae su propio `MessageService`/`ConfirmationService` y su `p-toast`, de modo
 * que funciona igual en la bandeja y en el detalle y el aviso de éxito sigue
 * visible después de cerrar el diálogo.
 */
@Component({
  selector: 'app-validacion-ficha-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DialogModule,
    ButtonModule,
    TagModule,
    TextareaModule,
    SkeletonModule,
    ToastModule,
    ConfirmDialogModule,
    EstadoBadgeComponent,
  ],
  providers: [MessageService, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-toast position="top-right" />
    <p-confirmDialog />

    <p-dialog
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closable]="!procesando()"
      [closeOnEscape]="!procesando()"
      [style]="{ width: '46rem', maxWidth: '96vw' }"
      [header]="titulo()"
      styleClass="ft-val"
    >
      @if (cargando()) {
        <p-skeleton height="2rem" styleClass="mb-3" />
        <p-skeleton height="12rem" />
      } @else if (errorCarga()) {
        <div class="ft-val__error" role="alert">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ errorCarga() }}</span>
        </div>
      } @else {
       @if (ficha(); as f) {
        <div class="ft-val__estado">
          <app-estado-badge [estado]="f.estado" [vigencia]="f.vigencia_estado" [diasRestantes]="f.dias_restantes" />
          @if (f.id_padre) {
            <small>Actualización v{{ f.version }}</small>
          }
        </div>

        <dl class="ft-val__grid">
          <div><dt>Consecutivo</dt><dd>{{ f.consecutivo ?? 'Borrador #' + f.id }}</dd></div>
          <div><dt>Agremiación</dt><dd>{{ f.agremiacion?.nombre ?? '—' }}</dd></div>
          <div><dt>Especialidad</dt><dd>{{ f.especialidad?.descripcion ?? '—' }}</dd></div>
          <div><dt>Objeto</dt><dd>{{ f.objetoContrato?.descripcion ?? '—' }}</dd></div>
          <div>
            <dt>Vigencia</dt>
            <dd>{{ f.fecha_ini | date: 'dd/MM/yyyy' }} — {{ f.fecha_fin | date: 'dd/MM/yyyy' }}</dd>
          </div>
          <div><dt>Valor</dt><dd>{{ f.vlr_contrato | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</dd></div>
          <div class="ft-val__ancho"><dt>Alcance</dt><dd>{{ alcance() }}</dd></div>
          <div><dt>Profesionales</dt><dd>{{ f.total_profesionales }}</dd></div>
          <div><dt>Servicios</dt><dd>{{ f.total_detalles }}</dd></div>
        </dl>

        <div class="ft-val__pdf">
          <p-button
            label="Ver PDF"
            icon="pi pi-file-pdf"
            severity="danger"
            [outlined]="true"
            size="small"
            (onClick)="verPdf.emit(f.id)"
          />
        </div>

        <!-- Estado de la validación de la agremiación -->
        @if (acciones()?.pendiente_agremiacion) {
          <section class="ft-val__agremiacion" aria-labelledby="ft-val-agr-titulo">
            <h3 id="ft-val-agr-titulo">Validación de la agremiación</h3>
            @if (agremiacion(); as a) {
              <dl class="ft-val__grid ft-val__grid--compacto">
                <div>
                  <dt>Enlace</dt>
                  <dd><p-tag [value]="etiquetaEnlace(a)" [severity]="severidadEnlace(a)" /></dd>
                </div>
                <div><dt>Correo destino</dt><dd>{{ a.correo_destino ?? 'Sin registrar' }}</dd></div>
                <div><dt>Enviado</dt><dd>{{ a.enviado_en ? (a.enviado_en | date: 'dd/MM/yyyy HH:mm') : '—' }}</dd></div>
                <div><dt>Expira</dt><dd>{{ a.expira_en ? (a.expira_en | date: 'dd/MM/yyyy HH:mm') : '—' }}</dd></div>
                <div><dt>Reenvíos</dt><dd>{{ a.reenvios }}</dd></div>
              </dl>
              @if (a.estado === 'expirado') {
                <p class="ft-val__nota ft-val__nota--aviso">
                  El enlace venció. Reenvíe el enlace para que la agremiación pueda validar la ficha.
                </p>
              }
            } @else if (errorAgremiacion()) {
              <p class="ft-val__nota ft-val__nota--aviso">{{ errorAgremiacion() }}</p>
            } @else {
              <p-skeleton height="4rem" />
            }
          </section>
        }

        <!-- Aprobación: consecutivo sugerido -->
        @if (acciones()?.aprobar) {
          <div class="ft-val__campo">
            <label for="ft-val-consecutivo">Consecutivo</label>
            <input
              id="ft-val-consecutivo"
              type="text"
              class="ft-val__input"
              maxlength="60"
              autocomplete="off"
              [ngModel]="consecutivo()"
              (ngModelChange)="consecutivo.set($event)"
              [disabled]="procesando()"
              aria-describedby="ft-val-consecutivo-ayuda"
            />
            <small id="ft-val-consecutivo-ayuda">
              Sugerido por el sistema; puede modificarlo. Al aprobar se asigna este consecutivo y se envía por
              correo el enlace de validación a la agremiación.
            </small>
            @if (f.agremiacion?.correo === null || f.agremiacion?.correo === '') {
              <small class="ft-val__nota--aviso">
                La agremiación no tiene correo registrado. Regístrelo en Parámetros → Agremiaciones antes de aprobar.
              </small>
            }
          </div>
        }

        <!-- Observación -->
        @if (hayAccionesDeFlujo()) {
          <div class="ft-val__campo">
            <label for="ft-val-observacion">
              Observación
              <span class="ft-val__req">(obligatoria para autorizar y rechazar)</span>
            </label>
            <textarea
              id="ft-val-observacion"
              pTextarea
              rows="4"
              maxlength="2000"
              [ngModel]="observacion()"
              (ngModelChange)="observacion.set($event)"
              [disabled]="procesando()"
              [attr.aria-invalid]="faltaObservacion() ? 'true' : null"
              aria-describedby="ft-val-observacion-error"
              placeholder="Escriba el comentario de la validación…"
            ></textarea>
            @if (faltaObservacion()) {
              <small id="ft-val-observacion-error" class="ft-val__invalido" role="alert">
                Debe escribir una observación para autorizar o rechazar la ficha.
              </small>
            }
          </div>
        }

        @if (errorAccion(); as mensajeAccion) {
          <div class="ft-val__error" role="alert">
            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
            <span>
              {{ mensajeAccion }}
              @if (sugerirRegistrarCorreo()) {
                <br />Registre el correo de la agremiación en Parámetros → Agremiaciones y vuelva a intentarlo.
              }
            </span>
          </div>
        }

        @if (!hayAcciones()) {
          <p class="ft-val__nota">No hay acciones de validación disponibles para usted sobre esta ficha.</p>
        }
        @if (acciones()?.ventana_envio && !acciones()!.ventana_envio.abierta && esEditable()) {
          <p class="ft-val__nota ft-val__nota--aviso">La ventana de envío de fichas está cerrada en este momento.</p>
        }
       }
      }

      <ng-template pTemplate="footer">
        <p-button label="Cerrar" severity="secondary" [text]="true" [disabled]="procesando()" (onClick)="cerrar()" />

        @if (acciones(); as ac) {
          @if (ac.rechazar) {
            <p-button
              label="Rechazar"
              icon="pi pi-times"
              severity="danger"
              [outlined]="true"
              [loading]="procesando()"
              (onClick)="rechazar()"
            />
          }
          @if (ac.enviar) {
            <p-button
              label="Enviar a validación"
              icon="pi pi-send"
              [loading]="procesando()"
              (onClick)="enviar()"
            />
          }
          @if (ac.autorizar) {
            <p-button
              label="Autorizar (Dirección Médica)"
              icon="pi pi-check"
              severity="success"
              [loading]="procesando()"
              (onClick)="autorizar()"
            />
          }
          @if (ac.aprobar) {
            <p-button
              label="Aprobar y enviar a la agremiación"
              icon="pi pi-send"
              severity="success"
              [loading]="procesando()"
              (onClick)="aprobar()"
            />
          }
          @if (ac.reenviar_agremiacion) {
            <p-button
              label="Reenviar enlace a la agremiación"
              icon="pi pi-envelope"
              severity="warn"
              [loading]="procesando()"
              (onClick)="reenviarAgremiacion()"
            />
          }
        }
      </ng-template>
    </p-dialog>
  `,
  styles: [
    `
      .ft-val__estado {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.75rem;
      }

      .ft-val__grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
        gap: 0.65rem 1.25rem;
        margin: 0 0 0.75rem;
      }

      .ft-val__grid--compacto {
        margin-bottom: 0;
      }

      .ft-val__grid dt {
        font-size: 0.72rem;
        color: #6c757d;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      .ft-val__grid dd {
        margin: 0.1rem 0 0;
        font-weight: 600;
        color: #212529;
        overflow-wrap: anywhere;
      }

      .ft-val__ancho {
        grid-column: 1 / -1;
      }

      .ft-val__pdf {
        margin-bottom: 0.9rem;
      }

      .ft-val__agremiacion {
        padding: 0.8rem 1rem;
        margin-bottom: 0.9rem;
        border: 1px solid #fed8b1;
        border-left: 4px solid #fd7e14;
        background: #fff8f1;
        border-radius: 0.5rem;
      }

      .ft-val__agremiacion h3 {
        margin: 0 0 0.5rem;
        font-size: 0.95rem;
        color: #7a3d00;
      }

      .ft-val__campo {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        margin-bottom: 0.9rem;
      }

      .ft-val__campo label {
        font-weight: 600;
        font-size: 0.88rem;
      }

      .ft-val__campo small {
        color: #6c757d;
      }

      .ft-val__req {
        font-weight: 400;
        color: #6c757d;
      }

      .ft-val__input {
        width: 100%;
        padding: 0.5rem 0.65rem;
        border: 1px solid #ced4da;
        border-radius: 0.4rem;
        font: inherit;
      }

      .ft-val__input:focus-visible {
        outline: 2px solid #4c8dff;
        outline-offset: 1px;
      }

      textarea[pTextarea] {
        width: 100%;
        resize: vertical;
      }

      .ft-val__invalido {
        color: #dc3545 !important;
      }

      .ft-val__error {
        display: flex;
        gap: 0.6rem;
        align-items: flex-start;
        padding: 0.7rem 0.9rem;
        margin-bottom: 0.9rem;
        background: #fff5f5;
        border: 1px solid #f1aeb5;
        color: #842029;
        border-radius: 0.5rem;
      }

      .ft-val__nota {
        margin: 0 0 0.5rem;
        color: #6c757d;
        font-size: 0.88rem;
      }

      .ft-val__nota--aviso {
        color: #8a4b00 !important;
      }
    `,
  ],
})
export class ValidacionFichaDialogComponent {
  private readonly fichaService = inject(FichasTecnicasService);
  private readonly mensajes = inject(MessageService);
  private readonly confirmacion = inject(ConfirmationService);

  /** Id de la ficha a validar. */
  readonly fichaId = input<number | null>(null);
  /** Visibilidad (enlace bidireccional con `[(visible)]`). */
  readonly visible = model<boolean>(false);

  /** Se emitió una acción con éxito: el contenedor debe recargar listados y KPIs. */
  readonly completado = output<ValidacionCompletada>();
  /** El usuario pidió ver el PDF; el contenedor abre el PDF con su propia lógica. */
  readonly verPdf = output<number>();

  protected readonly ficha = signal<Ficha | null>(null);
  protected readonly acciones = signal<AccionesFicha | null>(null);
  protected readonly agremiacion = signal<EstadoValidacionAgremiacion | null>(null);
  protected readonly cargando = signal<boolean>(false);
  protected readonly procesando = signal<boolean>(false);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly errorAgremiacion = signal<string | null>(null);
  protected readonly errorAccion = signal<string | null>(null);
  protected readonly sugerirRegistrarCorreo = signal<boolean>(false);

  protected readonly observacion = signal<string>('');
  protected readonly consecutivo = signal<string>('');
  /** Se activa al intentar autorizar/rechazar sin observación. */
  protected readonly intentoSinObservacion = signal<boolean>(false);

  /** Evita que una respuesta tardía de una ficha anterior pise la actual. */
  private secuencia = 0;

  protected readonly titulo = computed<string>(() => {
    const f = this.ficha();
    return f ? `Validación de ficha · ${f.consecutivo ?? 'Borrador #' + f.id}` : 'Validación de ficha';
  });

  protected readonly alcance = computed<string>(() => {
    const f = this.ficha();
    if (!f) {
      return '—';
    }
    const nombres = (lista?: { nombre: string }[]): string => (lista ?? []).map((i) => i.nombre).join(', ');

    switch (f.tipo_alcance) {
      case 'nacional':
        return 'Nacional (todas las sucursales)';
      case 'sucursal':
        return `Sucursal(es): ${nombres(f.sucursales) || '—'}`;
      case 'sede':
        return `Sede(s): ${nombres(f.sedes) || '—'}`;
      default:
        return nombres(f.sucursales) || '—';
    }
  });

  protected readonly hayAccionesDeFlujo = computed<boolean>(() => {
    const a = this.acciones();
    return !!a && (a.autorizar || a.aprobar || a.rechazar || a.enviar);
  });

  protected readonly hayAcciones = computed<boolean>(() => {
    const a = this.acciones();
    return !!a && (a.autorizar || a.aprobar || a.rechazar || a.enviar || a.reenviar_agremiacion);
  });

  protected readonly esEditable = computed<boolean>(() => this.ficha()?.estado?.es_editable === true);

  protected readonly faltaObservacion = computed<boolean>(
    () => this.intentoSinObservacion() && this.observacion().trim() === '',
  );

  constructor() {
    effect(() => {
      const abierto = this.visible();
      const id = this.fichaId();

      untracked(() => {
        if (abierto && id) {
          this.cargar(id);
        } else if (!abierto) {
          this.reiniciar();
        }
      });
    });
  }

  protected cerrar(): void {
    this.visible.set(false);
  }

  // ── Acciones ──────────────────────────────────────────────────────────

  protected enviar(): void {
    this.confirmar(
      'Enviar a validación',
      `¿Enviar la ficha ${this.nombreFicha()} a autorización de la Dirección Médica?`,
      'Enviar',
      false,
      () => this.ejecutar('enviar', this.fichaService.enviar(this.idActual(), this.observacionOpcional()), 'Ficha enviada a validación'),
    );
  }

  protected autorizar(): void {
    if (!this.exigirObservacion()) {
      return;
    }
    this.confirmar(
      'Autorizar ficha',
      `¿Autorizar la ficha ${this.nombreFicha()}? Pasará a revisión de la Vicepresidencia Financiera.`,
      'Autorizar',
      false,
      () => this.ejecutar('autorizar', this.fichaService.autorizar(this.idActual(), this.observacion().trim()), 'Ficha autorizada'),
    );
  }

  protected aprobar(): void {
    const consecutivo = this.consecutivo().trim();
    this.confirmar(
      'Aprobar ficha',
      `¿Aprobar la ficha ${this.nombreFicha()}${consecutivo ? ` con el consecutivo «${consecutivo}»` : ''}? ` +
        'Se enviará por correo el enlace de validación a la agremiación y esta acción no se puede deshacer.',
      'Aprobar y enviar',
      false,
      () =>
        this.ejecutar(
          'aprobar',
          this.fichaService.aprobar(this.idActual(), this.observacionOpcional(), consecutivo || undefined),
          'Ficha aprobada. Se envió el enlace de validación a la agremiación',
        ),
    );
  }

  protected rechazar(): void {
    if (!this.exigirObservacion()) {
      return;
    }
    this.confirmar(
      'Rechazar ficha',
      `¿Rechazar la ficha ${this.nombreFicha()}? Se devolverá al generador con su observación para que la corrija.`,
      'Sí, rechazar',
      true,
      () => this.ejecutar('rechazar', this.fichaService.rechazar(this.idActual(), this.observacion().trim()), 'Ficha rechazada y devuelta al generador'),
    );
  }

  protected reenviarAgremiacion(): void {
    this.confirmar(
      'Reenviar enlace',
      'Se generará un enlace nuevo y se enviará por correo a la agremiación. El enlace anterior dejará de funcionar. ¿Continuar?',
      'Reenviar',
      false,
      () => {
        this.iniciarProceso();
        this.fichaService.reenviarAgremiacion(this.idActual()).subscribe({
          next: (r) => this.exito('reenviar_agremiacion', r.mensaje || 'Se reenvió el enlace a la agremiación'),
          error: (e: unknown) => this.falla(e),
        });
      },
    );
  }

  protected etiquetaEnlace(a: EstadoValidacionAgremiacion): string {
    switch (a.estado) {
      case 'pendiente':
        return 'Vigente, esperando respuesta';
      case 'expirado':
        return 'Vencido';
      case 'usado':
        return 'Utilizado';
      default:
        return 'Sin enviar';
    }
  }

  protected severidadEnlace(a: EstadoValidacionAgremiacion): 'info' | 'danger' | 'success' | 'secondary' {
    switch (a.estado) {
      case 'pendiente':
        return 'info';
      case 'expirado':
        return 'danger';
      case 'usado':
        return 'success';
      default:
        return 'secondary';
    }
  }

  // ── Internos ──────────────────────────────────────────────────────────

  private exigirObservacion(): boolean {
    if (this.observacion().trim() === '') {
      this.intentoSinObservacion.set(true);
      document.getElementById('ft-val-observacion')?.focus();
      return false;
    }
    return true;
  }

  private observacionOpcional(): string | undefined {
    return this.observacion().trim() || undefined;
  }

  private idActual(): number {
    return this.fichaId() ?? 0;
  }

  private nombreFicha(): string {
    const f = this.ficha();
    return f?.consecutivo ? `«${f.consecutivo}»` : `(borrador #${f?.id ?? ''})`;
  }

  private confirmar(header: string, message: string, acceptLabel: string, peligro: boolean, accion: () => void): void {
    this.confirmacion.confirm({
      header,
      message,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel,
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: peligro ? 'p-button-danger' : 'p-button-success',
      accept: accion,
    });
  }

  private ejecutar(accion: AccionValidacion, peticion: Observable<Ficha>, detalle: string): void {
    this.iniciarProceso();
    peticion.subscribe({
      next: () => this.exito(accion, detalle),
      error: (e: unknown) => this.falla(e),
    });
  }

  private iniciarProceso(): void {
    this.errorAccion.set(null);
    this.sugerirRegistrarCorreo.set(false);
    this.procesando.set(true);
  }

  private exito(accion: ValidacionCompletada['accion'], detalle: string): void {
    const idFicha = this.idActual();
    this.procesando.set(false);
    this.mensajes.add({ severity: 'success', summary: 'Validación registrada', detail: detalle, life: 5000 });
    this.visible.set(false);
    this.completado.emit({ idFicha, accion });
  }

  private falla(error: unknown): void {
    const { mensaje, status } = interpretarErrorFicha(error);
    this.procesando.set(false);
    this.errorAccion.set(mensaje);
    this.sugerirRegistrarCorreo.set(status === 422 && /correo|e-?mail/i.test(mensaje));
    this.mensajes.add({
      severity: 'error',
      summary: status === 403 ? 'Sin permiso' : 'No se pudo completar la acción',
      detail: mensaje,
      life: 7000,
    });
  }

  private reiniciar(): void {
    this.secuencia++;
    this.ficha.set(null);
    this.acciones.set(null);
    this.agremiacion.set(null);
    this.cargando.set(false);
    this.procesando.set(false);
    this.errorCarga.set(null);
    this.errorAgremiacion.set(null);
    this.errorAccion.set(null);
    this.sugerirRegistrarCorreo.set(false);
    this.observacion.set('');
    this.consecutivo.set('');
    this.intentoSinObservacion.set(false);
  }

  private cargar(id: number): void {
    this.reiniciar();
    const turno = this.secuencia;
    this.cargando.set(true);

    forkJoin({
      ficha: this.fichaService.obtener(id),
      acciones: this.fichaService.acciones(id),
    }).subscribe({
      next: ({ ficha, acciones }) => {
        if (turno !== this.secuencia) {
          return;
        }
        this.ficha.set(ficha);
        this.acciones.set(acciones.acciones);
        this.cargando.set(false);

        if (acciones.acciones.pendiente_agremiacion) {
          this.cargarAgremiacion(id, turno);
        }
        if (acciones.acciones.aprobar) {
          this.cargarConsecutivo(id, turno);
        }
      },
      error: (e: unknown) => {
        if (turno !== this.secuencia) {
          return;
        }
        this.cargando.set(false);
        this.errorCarga.set(interpretarErrorFicha(e).mensaje);
      },
    });
  }

  private cargarAgremiacion(id: number, turno: number): void {
    this.fichaService.estadoAgremiacion(id).subscribe({
      next: (estado) => {
        if (turno === this.secuencia) {
          this.agremiacion.set(estado);
        }
      },
      error: (e: unknown) => {
        if (turno === this.secuencia) {
          this.errorAgremiacion.set(interpretarErrorFicha(e).mensaje);
        }
      },
    });
  }

  private cargarConsecutivo(id: number, turno: number): void {
    // El backend devuelve el consecutivo vigente si la ficha ya lo tiene (devuelta por la agremiación).
    this.fichaService.consecutivoSugerido(id).subscribe({
      next: (sugerido) => {
        if (turno === this.secuencia) {
          this.consecutivo.set(sugerido ?? '');
        }
      },
      // Si falla, el campo queda vacío y el backend calcula el consecutivo al aprobar.
      error: () => undefined,
    });
  }
}

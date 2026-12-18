import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';

import { DecisionAgremiacionRespuesta, ResumenPublicoFicha } from '../models/ficha.model';
import { ValidacionAgremiacionPublicaService } from '../services/validacion-agremiacion-publica.service';

type Fase = 'cargando' | 'listo' | 'enviando' | 'finalizado' | 'invalida' | 'expirada' | 'error';
type Decision = 'aceptar' | 'rechazar';

interface CuerpoErrorPublico {
  message?: string;
  errors?: Record<string, string[]>;
}

const NOMBRE_MINIMO = 3;

/**
 * Pantalla PÚBLICA (sin login) a la que llega la agremiación desde el enlace del
 * correo para aceptar o rechazar la ficha técnica aprobada por Vicepresidencia
 * Financiera. El acceso lo da el token del enlace (un solo uso, con vencimiento).
 *
 * Misma convención que el consentimiento de cambio de turno: ruta fuera del
 * layout autenticado, servicio con URL absoluta y `?e=` (empresa) reenviado.
 */
@Component({
  selector: 'app-validacion-ficha-publica',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './validacion-ficha-publica.component.html',
  styleUrls: ['./validacion-ficha-publica.component.css'],
})
export class ValidacionFichaPublicaComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ValidacionAgremiacionPublicaService);
  private readonly titulo = inject(Title);

  readonly nombreMinimo = NOMBRE_MINIMO;

  token = '';
  /** Empresa del enlace (?e=): indica en qué base de datos buscar la ficha. */
  private empresa: string | null = null;

  readonly fase = signal<Fase>('cargando');
  readonly ficha = signal<ResumenPublicoFicha | null>(null);
  /** Decisión que espera confirmación del usuario. */
  readonly confirmando = signal<Decision | null>(null);
  /** Mensaje de error al enviar (el formulario se conserva para reintentar). */
  readonly errorEnvio = signal<string>('');
  readonly intentado = signal<boolean>(false);

  readonly resultado = signal<{ datos: DecisionAgremiacionRespuesta; mensaje: string; fecha: Date } | null>(null);

  // Campos del formulario
  nombre = '';
  documento = '';
  observacion = '';
  declaracion = false;

  readonly totalServicios = computed<number>(() =>
    (this.ficha()?.servicios ?? []).reduce((suma, s) => suma + Number(s.valor || 0), 0),
  );

  readonly urlPdf = computed<string>(() => this.api.urlPdf(this.token, this.empresa));

  readonly alcanceTexto = computed<string>(() => {
    const a = this.ficha()?.alcance;
    if (!a) {
      return '—';
    }
    const partes: string[] = [];
    if (a.tipo === 'nacional') {
      partes.push('Nacional (todas las sucursales)');
    }
    if (a.sucursales.length > 0) {
      partes.push(`Sucursales: ${a.sucursales.join(', ')}`);
    }
    if (a.sedes.length > 0) {
      partes.push(`Sedes: ${a.sedes.join(', ')}`);
    }
    return partes.length > 0 ? partes.join(' · ') : '—';
  });

  ngOnInit(): void {
    this.titulo.setTitle('Validación de ficha técnica');
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    this.empresa = this.route.snapshot.queryParamMap.get('e');

    if (!this.token) {
      this.fase.set('invalida');
      return;
    }
    this.cargar();
  }

  cargar(): void {
    this.fase.set('cargando');
    this.api.resumen(this.token, this.empresa).subscribe({
      next: (resumen) => {
        this.ficha.set(resumen);
        // Prefill con el representante legal de la agremiación (la persona puede cambiarlo).
        if (!this.nombre.trim()) {
          this.nombre = resumen.agremiacion?.rep_legal ?? '';
        }
        this.fase.set('listo');
      },
      error: (err: HttpErrorResponse) => this.fase.set(this.faseDeError(err.status)),
    });
  }

  // ── Validaciones del formulario ───────────────────────────────────────

  get nombreInvalido(): boolean {
    return this.nombre.trim().length < NOMBRE_MINIMO;
  }

  get observacionFaltante(): boolean {
    return this.observacion.trim().length === 0;
  }

  /** Mensaje de lo que falta para la decisión indicada, o '' si todo está completo. */
  private faltante(decision: Decision): string {
    if (this.nombreInvalido) {
      return `Indique el nombre de quien valida (mínimo ${NOMBRE_MINIMO} caracteres).`;
    }
    if (decision === 'aceptar' && !this.declaracion) {
      return 'Debe marcar la declaración de que revisó la ficha técnica y que la información es correcta.';
    }
    if (decision === 'rechazar' && this.observacionFaltante) {
      return 'Debe indicar en observaciones el motivo del rechazo.';
    }
    return '';
  }

  // ── Acciones ──────────────────────────────────────────────────────────

  pedirConfirmacion(decision: Decision): void {
    this.intentado.set(true);
    this.errorEnvio.set(this.faltante(decision));
    if (this.errorEnvio()) {
      return;
    }
    this.confirmando.set(decision);
  }

  volver(): void {
    this.confirmando.set(null);
  }

  confirmar(): void {
    const decision = this.confirmando();
    if (!decision) {
      return;
    }
    this.confirmando.set(null);
    this.fase.set('enviando');
    this.errorEnvio.set('');

    this.api
      .decidir(
        this.token,
        {
          decision,
          nombre: this.nombre.trim(),
          documento: this.documento.trim() || null,
          observacion: this.observacion.trim() || null,
        },
        this.empresa,
      )
      .subscribe({
        next: ({ datos, mensaje }) => {
          this.resultado.set({ datos, mensaje, fecha: new Date() });
          this.fase.set('finalizado');
        },
        error: (err: HttpErrorResponse) => {
          const fase = this.faseDeError(err.status);
          if (fase === 'invalida' || fase === 'expirada') {
            this.fase.set(fase);
            return;
          }
          // 422, 5xx o sin conexión: se conserva lo escrito para reintentar.
          this.errorEnvio.set(this.mensajeDeError(err));
          this.fase.set('listo');
        },
      });
  }

  private faseDeError(status?: number): Fase {
    if (status === 404) return 'invalida';
    if (status === 410) return 'expirada';
    return 'error';
  }

  private mensajeDeError(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return 'No hay conexión con el servidor. Revise su internet e intente de nuevo.';
    }
    const cuerpo = (err.error ?? {}) as CuerpoErrorPublico;
    if (err.status === 422 && cuerpo.errors) {
      const primero = Object.values(cuerpo.errors)[0]?.[0];
      if (primero) {
        return primero;
      }
    }
    return cuerpo.message ?? 'No pudimos registrar su respuesta. Intente de nuevo en unos minutos.';
  }

  get fueAceptada(): boolean {
    return this.resultado()?.datos.decision === 'aceptada';
  }
}

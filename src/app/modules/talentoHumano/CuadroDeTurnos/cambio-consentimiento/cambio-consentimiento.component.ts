import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  CambioConsentimientoService,
  EstadoSolicitud,
  RespuestaParte,
  SolicitudConsentimiento,
} from '../services/cambio-consentimiento.service';

type Fase =
  | 'cargando' | 'pendiente' | 'enviando' | 'finalizado'
  | 'ya_respondio' | 'cerrada' | 'expirada' | 'invalida' | 'error';

interface ErrorHttp { status?: number; error?: { message?: string } }

const MOTIVO_MINIMO = 5;

/**
 * Pantalla PÚBLICA (sin login) a la que llega cada persona desde el enlace del correo.
 * El acceso lo da el token de un solo uso y vigencia limitada.
 */
@Component({
  selector: 'app-cambio-consentimiento',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cambio-consentimiento.component.html',
  styleUrls: ['./cambio-consentimiento.component.css'],
})
export class CambioConsentimientoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly svc = inject(CambioConsentimientoService);

  readonly motivoMinimo = MOTIVO_MINIMO;

  token = '';
  /** Empresa del enlace (?e=), para buscar la solicitud en su base de datos. */
  private empresa: string | null = null;
  readonly fase = signal<Fase>('cargando');
  readonly solicitud = signal<SolicitudConsentimiento | null>(null);
  readonly parte = signal<'origen' | 'destino' | null>(null);

  mostrarRechazo = false;
  motivoRechazo = '';

  // Resultado
  respuestaFinal: RespuestaParte | '' = '';
  estadoFinal: EstadoSolicitud | '' = '';
  aplicado = false;
  mensajeFinal = '';
  mensajeError = '';

  ngOnInit(): void {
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
    this.svc.ver(this.token, this.empresa).subscribe({
      next: r => {
        if (!r.success) {
          this.fase.set('invalida');
        } else if (r.ya_respondio) {
          this.respuestaFinal = r.respuesta ?? '';
          this.fase.set('ya_respondio');
        } else if (r.cerrada) {
          this.estadoFinal = r.estado ?? '';
          this.fase.set('cerrada');
        } else {
          this.solicitud.set(r.solicitud ?? null);
          this.parte.set(r.parte ?? null);
          this.fase.set('pendiente');
        }
      },
      error: (err: ErrorHttp) => this.fase.set(this.faseDeError(err.status)),
    });
  }

  aceptar(): void {
    this.enviar('aceptado');
  }

  confirmarRechazo(): void {
    if (!this.motivoValido) return;
    this.enviar('rechazado', this.motivoRechazo.trim());
  }

  cancelarRechazo(): void {
    this.mostrarRechazo = false;
    this.motivoRechazo = '';
  }

  private enviar(respuesta: 'aceptado' | 'rechazado', motivo?: string): void {
    this.fase.set('enviando');
    this.svc.responder(this.token, { respuesta, motivo_rechazo: motivo }, this.empresa).subscribe({
      next: r => {
        this.respuestaFinal = r.respuesta;
        this.estadoFinal = r.estado;
        this.aplicado = r.aplicado;
        this.mensajeFinal = r.message;
        this.fase.set('finalizado');
      },
      error: (err: ErrorHttp) => {
        this.mensajeError = err.error?.message ?? '';
        this.fase.set(this.faseDeError(err.status));
      },
    });
  }

  private faseDeError(status?: number): Fase {
    if (status === 404) return 'invalida';
    if (status === 410) return 'expirada';
    if (status === 422) return 'cerrada';
    return 'error';
  }

  get motivoValido(): boolean {
    return this.motivoRechazo.trim().length >= MOTIVO_MINIMO;
  }

  get tipoLabel(): string {
    return this.solicitud()?.tipo === 'intercambio' ? 'intercambio de turno' : 'cobertura de turno';
  }

  /** "Jueves, 10 de diciembre de 2026". Nunca devuelve "Invalid Date". */
  get fechaFormateada(): string {
    const crudo = (this.solicitud()?.fecha ?? '').slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(crudo);
    if (!m) return crudo;

    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return crudo;

    const texto = d.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  get nombreMio(): string {
    const s = this.solicitud();
    if (!s) return '';
    return this.parte() === 'origen' ? s.persona_origen : s.persona_destino;
  }

  get nombreContraparte(): string {
    const s = this.solicitud();
    if (!s) return '';
    return this.parte() === 'origen' ? s.persona_destino : s.persona_origen;
  }

  /** Explica qué ocurriría con el turno si ambas personas aceptan. */
  get explicacion(): string {
    const s = this.solicitud();
    if (!s) return '';
    const origen = s.persona_origen;
    const destino = s.persona_destino;
    return s.tipo === 'intercambio'
      ? `${origen} y ${destino} se intercambiarían los turnos que tienen asignados ese día.`
      : `${destino} cubriría el turno de ${origen}, quien quedaría en descanso ese día.`;
  }

  get tituloFinal(): string {
    if (this.respuestaFinal === 'rechazado') return 'Rechazo registrado';
    if (this.estadoFinal === 'aprobada') return this.aplicado ? 'Cambio aprobado y aplicado' : 'Cambio aprobado';
    return 'Aceptación registrada';
  }

  get textoCerrada(): string {
    switch (this.estadoFinal) {
      case 'rechazada': return 'La otra persona rechazó esta solicitud, por lo que su turno no se modificó.';
      case 'aprobada':  return 'Esta solicitud ya fue aprobada por ambas personas.';
      case 'cancelada': return 'El encargado del cuadro de turnos canceló esta solicitud.';
      default:          return this.mensajeError || 'Esta solicitud ya no admite respuestas.';
    }
  }
}

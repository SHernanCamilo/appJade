import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  CambioConsentimientoService,
  SolicitudConsentimiento,
} from '../services/cambio-consentimiento.service';

type Fase = 'cargando' | 'pendiente' | 'ya_respondio' | 'expirada' | 'invalida' | 'enviando' | 'finalizado' | 'error';

@Component({
  selector: 'app-cambio-consentimiento',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cambio-consentimiento.component.html',
  styleUrls: ['./cambio-consentimiento.component.css'],
})
export class CambioConsentimientoComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private svc = inject(CambioConsentimientoService);

  token = '';
  fase = signal<Fase>('cargando');
  solicitud = signal<SolicitudConsentimiento | null>(null);
  parte = signal<'origen' | 'destino' | null>(null);

  // Rechazo
  mostrarRechazo = false;
  motivoRechazo = '';

  // Resultado final
  mensajeFinal = '';
  respuestaFinal = '';
  estadoFinal = '';

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.token) { this.fase.set('invalida'); return; }
    this.cargar();
  }

  cargar(): void {
    this.fase.set('cargando');
    this.svc.ver(this.token).subscribe({
      next: r => {
        if (!r.success) {
          this.fase.set('invalida');
          return;
        }
        if (r.ya_respondio) {
          this.respuestaFinal = r.respuesta ?? '';
          this.fase.set('ya_respondio');
          return;
        }
        this.solicitud.set(r.solicitud ?? null);
        this.parte.set(r.parte ?? null);
        this.fase.set('pendiente');
      },
      error: (err: { status?: number; error?: { message?: string } }) => {
        const status = err.status;
        if (status === 404) this.fase.set('invalida');
        else if (status === 410) this.fase.set('expirada');
        else this.fase.set('error');
      },
    });
  }

  aceptar(): void {
    this.enviar('aceptado');
  }

  confirmarRechazo(): void {
    if (this.motivoRechazo.trim().length < 5) return;
    this.enviar('rechazado', this.motivoRechazo.trim());
  }

  private enviar(respuesta: 'aceptado' | 'rechazado', motivo?: string): void {
    this.fase.set('enviando');
    this.svc.responder(this.token, {
      respuesta,
      motivo_rechazo: motivo,
    }).subscribe({
      next: r => {
        this.mensajeFinal = r.message;
        this.respuestaFinal = r.respuesta;
        this.estadoFinal = r.estado;
        this.fase.set('finalizado');
      },
      error: (err: { error?: { message?: string } }) => {
        this.mensajeFinal = err?.error?.message ?? 'No se pudo registrar la respuesta.';
        this.fase.set('error');
      },
    });
  }

  get tipoLabel(): string {
    return this.solicitud()?.tipo === 'intercambio' ? 'Intercambio' : 'Cobertura';
  }

  get fechaFormateada(): string {
    const f = this.solicitud()?.fecha;
    if (!f) return '';
    const d = new Date(f + 'T00:00:00');
    return d.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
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
}

import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  ElementRef,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import { ActivosFijosService, OcrPlacaResultado, OcrRoi } from '../services/activos-fijos.service';

/**
 * Cámara en vivo para leer la placa de un activo con OCR.
 *
 * Flujo:
 *   1. Abre la cámara trasera del móvil/tablet (getUserMedia).
 *   2. Muestra un recuadro guía (ROI) donde el usuario encuadra la placa.
 *   3. Cada ~700 ms captura un frame, lo recorta al ROI y lo manda al OCR
 *      con el MISMO `sid`. El OCR vota entre frames del lado del servidor.
 *   4. Cuando el backend devuelve `confirmado=true`, toma `estable`, detiene
 *      la captura y emite el código. El usuario igual puede corregirlo luego.
 *
 * La cámara del navegador solo funciona en https o en localhost.
 */
@Component({
  selector: 'app-placa-camera',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './placa-camera.component.html',
  styleUrl: './placa-camera.component.css'
})
export class PlacaCameraComponent implements OnDestroy {
  private readonly service = inject(ActivosFijosService);
  private readonly cdr = inject(ChangeDetectorRef);

  /** ROI (recuadro guía) en fracción 0..1 del frame. Coincide con el overlay. */
  @Input() roi: OcrRoi = { x: 0.1, y: 0.38, w: 0.8, h: 0.24 };

  /** Intervalo entre frames enviados al OCR (ms). */
  @Input() intervaloMs = 700;

  /** Emite el código leído y confirmado por el OCR. */
  @Output() detectado = new EventEmitter<string>();

  /** Emite cuando el usuario cierra la cámara sin confirmar. */
  @Output() cerrar = new EventEmitter<void>();

  @ViewChild('video', { static: false }) videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('canvas', { static: false }) canvasRef?: ElementRef<HTMLCanvasElement>;

  abierta = false;
  procesando = false;
  error: string | null = null;

  /** Último código leído en un frame puntual (feedback en vivo). */
  lecturaActual: string | null = null;
  /** Mejor candidato estable acumulado por la votación del servidor. */
  estable: string | null = null;
  votos = 0;
  confirmado = false;

  // protected: el template lo lee (*ngIf="!error || stream"); private no compila.
  protected stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private sid = '';
  private enviando = false;

  // =========================================================================
  // CICLO DE VIDA
  // =========================================================================

  async abrir(): Promise<void> {
    this.reiniciarEstado();
    this.abierta = true;
    this.error = null;

    if (!navigator.mediaDevices?.getUserMedia) {
      this.error = 'Este dispositivo o navegador no permite acceder a la cámara.';
      this.cdr.markForCheck();
      return;
    }

    this.sid = this.nuevoSid();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' }, // cámara trasera en móvil/tablet
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      // Esperar a que el <video> esté en el DOM.
      setTimeout(() => this.conectarVideo(), 0);
    } catch (e) {
      this.error = this.mensajeErrorCamara(e);
      this.cdr.markForCheck();
    }
  }

  private conectarVideo(): void {
    const video = this.videoRef?.nativeElement;
    if (!video || !this.stream) {
      return;
    }
    video.srcObject = this.stream;
    video.play().catch(() => { /* algunos navegadores piden gesto; el usuario ya tocó el botón */ });

    // Reinicia la votación del servidor por si quedó estado de una sesión previa.
    this.service.ocrPlacaReset(this.sid).subscribe({ error: () => { /* no bloquea */ } });

    this.timer = setInterval(() => this.capturarYEnviar(), this.intervaloMs);
  }

  cerrarCamara(): void {
    this.detener();
    this.abierta = false;
    this.cerrar.emit();
  }

  ngOnDestroy(): void {
    this.detener();
  }

  // =========================================================================
  // CAPTURA Y OCR
  // =========================================================================

  private capturarYEnviar(): void {
    if (this.enviando || this.confirmado) {
      return;
    }
    const video = this.videoRef?.nativeElement;
    const canvas = this.canvasRef?.nativeElement;
    if (!video || !canvas || video.readyState < 2) {
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      return;
    }

    // Dibuja el frame completo en el canvas y lo exporta a JPEG base64.
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, vw, vh);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

    this.enviando = true;
    this.procesando = true;
    this.cdr.markForCheck();

    this.service.ocrPlacaFrame(dataUrl, this.sid, this.roi).subscribe({
      next: respuesta => {
        this.enviando = false;
        this.procesando = false;
        this.aplicarResultado(respuesta.data);
        this.cdr.markForCheck();
      },
      error: (err: HttpErrorResponse) => {
        this.enviando = false;
        this.procesando = false;
        // Un frame fallido no corta la captura; solo se muestra el aviso.
        this.error = err.error?.message ?? 'No se pudo contactar el OCR.';
        this.cdr.markForCheck();
      }
    });
  }

  private aplicarResultado(data?: OcrPlacaResultado): void {
    if (!data) {
      return;
    }
    this.lecturaActual = data.frame_code ?? this.lecturaActual;
    this.estable = data.estable ?? this.estable;
    this.votos = data.votos ?? this.votos;

    if (data.confirmado && this.estable) {
      this.confirmado = true;
      this.detener();
      this.detectado.emit(this.estable);
    }
  }

  /** Permite al usuario aceptar manualmente el mejor candidato sin esperar. */
  usarActual(): void {
    const codigo = this.estable ?? this.lecturaActual;
    if (codigo) {
      this.detener();
      this.detectado.emit(codigo);
    }
  }

  reintentar(): void {
    this.detener();
    this.abrir();
  }

  // =========================================================================
  // HELPERS
  // =========================================================================

  private detener(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
  }

  private reiniciarEstado(): void {
    this.lecturaActual = null;
    this.estable = null;
    this.votos = 0;
    this.confirmado = false;
    this.enviando = false;
    this.procesando = false;
  }

  private nuevoSid(): string {
    const rnd = Math.random().toString(36).slice(2, 8);
    return `placa-${Date.now()}-${rnd}`;
  }

  private mensajeErrorCamara(e: unknown): string {
    const name = (e as { name?: string })?.name ?? '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Permiso de cámara denegado. Habilítalo en el navegador e intenta de nuevo.';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      return 'No se encontró una cámara disponible en este dispositivo.';
    }
    if (name === 'NotReadableError') {
      return 'La cámara está siendo usada por otra aplicación.';
    }
    return 'No se pudo abrir la cámara. Recuerda que solo funciona en https o localhost.';
  }
}

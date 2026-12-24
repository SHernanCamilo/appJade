import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { toDataURL } from 'qrcode';
import { AdministradorService } from '../administrador.service';
import { EstadoMfa, InicioMfa, PruebaMfa } from '../administrador.models';
import { guardarPruebaMfa, pruebaMfaVigente } from '../../../core/services/admin-mfa.store';

type Fase = 'cargando' | 'configurar' | 'respaldo' | 'verificar' | 'listo' | 'error';

/**
 * Verificación en dos pasos del Administrador.
 * - Sin configurar: muestra el QR, pide el primer código y entrega los códigos de respaldo.
 * - Configurada: pide el código de la aplicación (o uno de respaldo) cuando vence la verificación.
 * - Verificada: muestra hasta cuándo y permite cambiar de teléfono.
 */
@Component({
  selector: 'app-verificacion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verificacion.component.html',
  styleUrls: ['../administrador.shared.css', './verificacion.component.css'],
})
export class VerificacionComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly fase = signal<Fase>('cargando');
  readonly estado = signal<EstadoMfa | null>(null);
  readonly inicio = signal<InicioMfa | null>(null);
  readonly qr = signal<string | null>(null);
  readonly codigos = signal<string[]>([]);
  readonly guardados = signal(false);
  readonly conRespaldo = signal(false);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly vence = signal<string | null>(null);
  /** true mientras se cambia de teléfono (ya había una configuración) */
  readonly cambiando = signal(false);

  readonly secretoAgrupado = computed(() => (this.inicio()?.secreto ?? '').replace(/(.{4})/g, '$1 ').trim());
  readonly venceTexto = computed(() => {
    const v = this.vence();
    return v ? new Date(v).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) : '';
  });

  private destino = '/administrador';

  ngOnInit(): void {
    const r = this.route.snapshot.queryParamMap.get('r') ?? '';
    this.destino = r.startsWith('/administrador') && !r.startsWith('/administrador/verificacion') ? r : '/administrador';
    this.cargar();
  }

  cargar(): void {
    this.fase.set('cargando');
    this.error.set(null);
    this.api.estadoMfa().subscribe({
      next: e => {
        this.estado.set(e);
        const vigente = pruebaMfaVigente();
        if (vigente && e.configurado) {
          this.vence.set(vigente.vence);
          this.fase.set('listo');
        } else if (e.configurado) {
          this.fase.set('verificar');
        } else {
          this.empezarConfiguracion();
        }
      },
      error: () => this.fase.set('error'),
    });
  }

  /** Genera el QR (primera vez o cambio de teléfono). */
  empezarConfiguracion(cambio = false): void {
    this.cambiando.set(cambio);
    this.error.set(null);
    this.enviando.set(true);
    this.api.iniciarMfa().subscribe({
      next: async ini => {
        this.inicio.set(ini);
        this.qr.set(await toDataURL(ini.uri, { margin: 1, width: 216, errorCorrectionLevel: 'M', color: { dark: '#142033', light: '#ffffff' } }));
        this.enviando.set(false);
        this.fase.set('configurar');
      },
      error: (e: HttpErrorResponse) => { this.enviando.set(false); this.mostrarError(e); this.fase.set(this.estado()?.configurado ? 'listo' : 'error'); },
    });
  }

  confirmar(codigo: string): void {
    if (!this.codigoValido(codigo, false) || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    this.api.confirmarMfa(codigo.trim(), this.cambiando() ? this.inicio()?.secreto : undefined).subscribe({
      next: r => {
        this.enviando.set(false);
        this.aplicarPrueba(r);
        this.codigos.set(r.codigos_respaldo);
        this.guardados.set(false);
        this.fase.set('respaldo');
      },
      error: (e: HttpErrorResponse) => { this.enviando.set(false); this.mostrarError(e); },
    });
  }

  verificar(codigo: string): void {
    if (!this.codigoValido(codigo, this.conRespaldo()) || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    this.api.verificarMfa(codigo.trim()).subscribe({
      next: r => {
        this.aplicarPrueba(r);
        if (r.respaldo_usado && r.codigos_restantes <= 2) {
          // Quedan pocos: se avisa antes de continuar
          this.enviando.set(false);
          this.error.set(`Usaste un código de respaldo. Te quedan ${r.codigos_restantes}. Cambia de teléfono para generar códigos nuevos.`);
          this.fase.set('listo');
          return;
        }
        this.continuar();
      },
      error: (e: HttpErrorResponse) => { this.enviando.set(false); this.mostrarError(e); },
    });
  }

  alternarRespaldo(): void {
    this.conRespaldo.update(v => !v);
    this.error.set(null);
  }

  marcarGuardados(valor: boolean): void {
    this.guardados.set(valor);
  }

  async copiarCodigos(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codigos().join('\n'));
      this.guardados.set(true);
    } catch {
      this.error.set('No se pudo copiar. Anota los códigos o descárgalos.');
    }
  }

  descargarCodigos(): void {
    const texto = `Códigos de respaldo de Jade One (${this.inicio()?.cuenta ?? ''})\nCada código sirve una sola vez.\n\n${this.codigos().join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jade-one-codigos-respaldo.txt';
    a.click();
    URL.revokeObjectURL(url);
    this.guardados.set(true);
  }

  continuar(): void {
    this.api.cargarAcceso(true).subscribe(() => void this.router.navigateByUrl(this.destino));
  }

  cancelarCambio(): void {
    this.inicio.set(null);
    this.qr.set(null);
    this.cambiando.set(false);
    this.fase.set('listo');
  }

  private aplicarPrueba(p: PruebaMfa): void {
    guardarPruebaMfa(p.prueba, p.vence);
    this.vence.set(p.vence);
  }

  private codigoValido(codigo: string, respaldo: boolean): boolean {
    const limpio = codigo.replace(/[\s-]/g, '');
    const ok = respaldo ? /^[A-Za-z0-9]{8}$/.test(limpio) : /^\d{6}$/.test(limpio);
    if (!ok) {
      this.error.set(respaldo ? 'El código de respaldo tiene 8 caracteres, por ejemplo ABCD-2345.' : 'Escribe los 6 números que muestra la aplicación.');
    }
    return ok;
  }

  private mostrarError(e: HttpErrorResponse): void {
    const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
    this.error.set(e.status === 429 && !e.error?.message ? 'Demasiados intentos. Espera un minuto.' : (primero ?? e.error?.message ?? 'No se pudo completar. Intenta de nuevo.'));
  }
}

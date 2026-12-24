import { Injectable, NgZone } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class TokenService {
  /** Solo en estos segundos finales se mira si hubo actividad para renovar. */
  private readonly ventanaSegundos = 10 * 60;

  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private quitarEscucha: (() => void) | null = null;
  private ultimoEvento = 0;
  private avisoEnviadoPara: string | null = null;
  private refresco: Promise<string | null> | null = null;
  private alActividad: (() => void) | null = null;
  private alExpirar: (() => void) | null = null;

  constructor(private ngZone: NgZone) {}

  /**
   * Decodifica un token JWT y retorna el payload
   */
  decodeToken(token: string): any {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (error) {
      console.error('Error decodificando token:', error);
      return null;
    }
  }

  /**
   * Verifica si el token ha expirado
   */
  isTokenExpired(token: string): boolean {
    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) {
      return true;
    }

    const expirationDate = new Date(decoded.exp * 1000);
    const now = new Date();

    return expirationDate <= now;
  }

  /**
   * Obtiene el tiempo restante hasta la expiración en segundos
   */
  getTimeUntilExpiration(token: string): number {
    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) {
      return 0;
    }

    const expirationDate = new Date(decoded.exp * 1000);
    const now = new Date();
    const timeRemaining = Math.floor((expirationDate.getTime() - now.getTime()) / 1000);

    return timeRemaining > 0 ? timeRemaining : 0;
  }

  /** Hay actividad dentro de los 10 minutos previos al vencimiento. */
  estaEnVentanaDeRenovacion(token: string): boolean {
    if (!token || this.isTokenExpired(token)) {
      return false;
    }
    const restante = this.getTimeUntilExpiration(token);
    return restante > 0 && restante <= this.ventanaSegundos;
  }

  registrarActividadEnVentana(fn: () => void): void {
    this.alActividad = fn;
  }

  registrarCierre(fn: () => void): void {
    this.alExpirar = fn;
  }

  hayCierreRegistrado(): boolean {
    return this.alExpirar !== null;
  }

  /**
   * Teclado, mouse o una llamada al API. Solo dispara la renovación
   * si el token ya entró en sus últimos 10 minutos.
   */
  marcarActividad(): void {
    const token = localStorage.getItem('token');
    if (!token || !this.estaEnVentanaDeRenovacion(token)) {
      return;
    }
    if (this.avisoEnviadoPara === token) {
      return;
    }
    this.avisoEnviadoPara = token;
    this.ngZone.run(() => this.alActividad?.());
  }

  liberarAviso(token: string): void {
    if (this.avisoEnviadoPara === token) {
      this.avisoEnviadoPara = null;
    }
  }

  ejecutarRefresh(tarea: () => Promise<string | null>): void {
    if (this.refresco) {
      return;
    }
    this.refresco = tarea().finally(() => {
      this.refresco = null;
    });
  }

  esperarRefresh(): Promise<string | null> | null {
    return this.refresco;
  }

  solicitarCierre(): void {
    if (!this.alExpirar) {
      return;
    }
    this.ngZone.run(() => this.alExpirar?.());
  }

  /**
   * Inicia la verificación periódica del token
   */
  startTokenCheck(onExpired: () => void, checkIntervalMs: number = 60000): void {
    this.stopTokenCheck();
    this.iniciarEscucha();

    this.checkInterval = setInterval(() => {
      const token = localStorage.getItem('token');

      if (!token) {
        this.stopTokenCheck();
        return;
      }

      if (this.isTokenExpired(token)) {
        console.warn('Token expirado detectado');
        this.stopTokenCheck();
        onExpired();
        return;
      }

      const timeRemaining = this.getTimeUntilExpiration(token);
      if (timeRemaining < 300 && timeRemaining > 0) {
        console.warn(`El token expirará en ${Math.floor(timeRemaining / 60)} minutos`);
      }
    }, checkIntervalMs);
  }

  /**
   * Detiene la verificación periódica del token
   */
  stopTokenCheck(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.quitarEscucha?.();
    this.quitarEscucha = null;
    this.avisoEnviadoPara = null;
  }

  /**
   * Obtiene información del token
   */
  getTokenInfo(token: string): {
    isValid: boolean;
    expiresAt?: Date;
    timeRemaining?: number;
    userId?: number;
    email?: string;
  } {
    if (!token) {
      return { isValid: false };
    }

    const decoded = this.decodeToken(token);
    if (!decoded) {
      return { isValid: false };
    }

    const isExpired = this.isTokenExpired(token);
    const timeRemaining = this.getTimeUntilExpiration(token);
    const expiresAt = decoded.exp ? new Date(decoded.exp * 1000) : undefined;

    return {
      isValid: !isExpired,
      expiresAt,
      timeRemaining,
      userId: decoded.sub,
      email: decoded.email
    };
  }

  private iniciarEscucha(): void {
    if (this.quitarEscucha || typeof window === 'undefined') {
      return;
    }

    const onEvento = () => {
      const ahora = Date.now();
      if (ahora - this.ultimoEvento < 1000) {
        return;
      }
      this.ultimoEvento = ahora;
      this.marcarActividad();
    };

    const opciones: AddEventListenerOptions = { passive: true };
    window.addEventListener('mousemove', onEvento, opciones);
    window.addEventListener('keydown', onEvento, opciones);
    window.addEventListener('mousedown', onEvento, opciones);
    window.addEventListener('touchstart', onEvento, opciones);
    window.addEventListener('scroll', onEvento, { passive: true, capture: true });

    this.quitarEscucha = () => {
      window.removeEventListener('mousemove', onEvento);
      window.removeEventListener('keydown', onEvento);
      window.removeEventListener('mousedown', onEvento);
      window.removeEventListener('touchstart', onEvento);
      window.removeEventListener('scroll', onEvento, true);
    };
  }
}

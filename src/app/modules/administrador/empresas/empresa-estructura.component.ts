import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { SlicePipe } from '@angular/common';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { EmpresaDetalle, EstructuraBase } from '../administrador.models';

/** Segundos entre consultas mientras la preparación está en curso. */
const INTERVALO_MS = 4000;
/** Si sigue en cola pasado este tiempo, probablemente no hay trabajador de colas activo. */
const AVISO_COLA_MS = 90000;

/**
 * Estructura de la base propia de la empresa: cuántas tablas y vistas tiene frente a la base principal,
 * y el botón para crear lo que falta. Solo para super administradores (la API también lo exige).
 */
@Component({
  selector: 'app-empresa-estructura',
  standalone: true,
  imports: [SlicePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresa-estructura.component.html',
  styleUrls: ['../administrador.shared.css', './empresa-estructura.component.css'],
})
export class EmpresaEstructuraComponent {
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly detalle = input.required<EmpresaDetalle>();

  readonly estado = signal<EstructuraBase | null>(null);
  readonly cargando = signal(false);
  readonly confirmando = signal(false);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly verSalida = signal(false);

  readonly enCurso = computed(() => {
    const t = this.estado()?.trabajo?.estado;
    return t === 'en_cola' || t === 'ejecutando';
  });
  readonly colaDetenida = computed(() => {
    const t = this.estado()?.trabajo;
    return t?.estado === 'en_cola' && !!t.solicitado_at && Date.now() - Date.parse(t.solicitado_at) > AVISO_COLA_MS;
  });
  readonly puedePreparar = computed(() => {
    const e = this.estado();
    return !!e && e.conecta && !e.es_principal && e.mismo_servidor && e.estado_conexion !== 'inactiva' && !this.enCurso();
  });

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private ultimaEmpresa: number | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detener());
    effect(() => {
      const d = this.detalle();
      if (d.empresa.id === this.ultimaEmpresa) return;
      this.ultimaEmpresa = d.empresa.id;
      this.detener();
      this.estado.set(null);
      this.confirmando.set(false);
      if (d.conexion) this.cargar();
    }, { allowSignalWrites: true });
  }

  cargar(): void {
    const id = this.detalle().empresa.id;
    this.cargando.set(true);
    this.api.estructura(id).subscribe({
      next: e => {
        if (id !== this.detalle().empresa.id) return;
        const antes = this.estado()?.trabajo?.estado;
        this.cargando.set(false);
        this.error.set(null);
        this.estado.set(e);
        this.avisarFin(antes, e);
        this.programar();
      },
      error: (e: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(e.error?.message ?? 'No se pudo consultar la base de la empresa.');
        this.detener();
      },
    });
  }

  preparar(): void {
    if (!this.puedePreparar() || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    this.api.prepararEstructura(this.detalle().empresa.id).subscribe({
      next: () => {
        this.enviando.set(false);
        this.confirmando.set(false);
        this.cargar();
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.error.set(e.error?.message ?? 'No se pudo iniciar la preparación.');
      },
    });
  }

  /** Qué le falta a la base, en una frase. */
  pendiente(e: EstructuraBase): string {
    const partes: string[] = [];
    if (e.faltan_tablas) partes.push(`${e.faltan_tablas} tablas`);
    if (e.faltan_vistas?.length) partes.push(`${e.faltan_vistas.length} vistas`);
    const sinRol = (e.superadmins ?? 0) - (e.superadmins_con_rol ?? 0);
    if (sinRol > 0) partes.push(`${sinRol} super administradores sin rol`);
    return partes.length ? `Faltan ${partes.join(', ')}.` : 'No falta nada.';
  }

  private programar(): void {
    this.detener();
    if (this.enCurso()) {
      this.temporizador = setTimeout(() => this.cargar(), INTERVALO_MS);
    }
  }

  private detener(): void {
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }

  private avisarFin(antes: string | undefined, e: EstructuraBase): void {
    if (antes !== 'en_cola' && antes !== 'ejecutando') return;
    if (e.trabajo?.estado === 'ok') {
      this.toast.add({ severity: 'success', summary: 'Base preparada', detail: `${e.tablas ?? 0} tablas y ${e.vistas ?? 0} vistas en ${e.base_datos}.` });
    } else if (e.trabajo?.estado === 'error') {
      this.toast.add({ severity: 'error', summary: 'La preparación no terminó', detail: 'Revise el detalle de la ejecución.' });
      this.verSalida.set(true);
    }
  }
}

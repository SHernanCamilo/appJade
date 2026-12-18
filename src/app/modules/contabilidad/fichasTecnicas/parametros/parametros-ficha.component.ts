import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputSwitchModule } from 'primeng/inputswitch';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TabViewModule } from 'primeng/tabview';
import { ToastModule } from 'primeng/toast';

import { CatalogoNombre, PaginationMeta } from '../models/ficha.model';
import { FiltrosCatalogo, ParametrosService, RegistroCatalogo } from '../services/parametros.service';
import { interpretarErrorFicha } from '../shared/ficha-error.util';

interface TabConfig {
  catalogo: CatalogoNombre;
  titulo: string;
  columnas: { campo: string; header: string; width?: string; tipo?: 'texto' | 'email' }[];
}

/**
 * CRUD genérico de los catálogos maestros del módulo.
 *
 * Fix de múltiples peticiones: el p-table lazy dispara onLazyLoad al
 * renderizarse, y el constructor también llamaba cargar(). Se controla con
 * la flag `_inicializandoTabla` para absorber el primer disparo automático
 * de la tabla y dejar que la carga real ocurra UNA sola vez por acción del usuario.
 *
 * El flujo correcto es:
 *   ngOnInit → cargar() → 1 petición
 *   onLazyLoad (primer disparo de p-table) → absorbido, sin petición extra
 *   onLazyLoad (paginación real) → cargar()
 *   onCambioTab → resetea buscar, cargar()
 */
@Component({
  selector: 'app-parametros-ficha',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ToastModule,
    TabViewModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputSwitchModule,
    SelectModule,
    SkeletonModule,
  ],
  providers: [MessageService],
  templateUrl: './parametros-ficha.component.html',
  styleUrl: './parametros-ficha.component.css',
})
export class ParametrosFichaComponent implements OnInit {
  private readonly parametros = inject(ParametrosService);
  private readonly mensajes   = inject(MessageService);

  protected readonly tabs: TabConfig[] = [
    {
      catalogo: 'agremiaciones', titulo: 'Agremiaciones',
      columnas: [
        { campo: 'nombre',    header: 'Nombre' },
        { campo: 'nit',       header: 'NIT',               width: '10rem' },
        { campo: 'rep_legal', header: 'Representante legal' },
        { campo: 'telefono',  header: 'Teléfono',           width: '9rem' },
        // A este correo se envía el enlace de validación de la ficha (obligatorio para aprobar).
        { campo: 'correo',    header: 'Correo electrónico', width: '15rem', tipo: 'email' },
      ],
    },
    // Profesionales y Especialidades ya NO se administran aquí:
    // se consumen directamente desde Microsoft Fabric (vistas/dc.VW_AD_*),
    // por lo que su edición manual quedó fuera de este parametrizador.
    {
      catalogo: 'tipos-servicio', titulo: 'Tipos de servicio',
      columnas: [{ campo: 'descripcion', header: 'Descripción' }],
    },
    {
      catalogo: 'objetos-contrato', titulo: 'Objetos de contrato',
      columnas: [{ campo: 'descripcion', header: 'Descripción' }],
    },
    {
      catalogo: 'formas-pago', titulo: 'Formas de pago',
      columnas: [
        { campo: 'descripcion', header: 'Descripción' },
        { campo: 'dias',        header: 'Días', width: '8rem' },
      ],
    },
    {
      catalogo: 'obs-items', titulo: 'Observaciones',
      columnas: [{ campo: 'descripcion', header: 'Descripción' }],
    },
  ];

  protected readonly tabActiva      = signal<number>(0);
  protected readonly registros      = signal<RegistroCatalogo[]>([]);
  protected readonly meta           = signal<PaginationMeta | null>(null);
  protected readonly cargando       = signal<boolean>(false);
  protected          buscar         = '';
  protected          paginaActual   = 1;
  protected          filasPerPage   = 25;

  protected readonly mostrarDialog  = signal<boolean>(false);
  protected readonly registroActual = signal<Partial<RegistroCatalogo>>({});
  protected readonly esEdicion      = signal<boolean>(false);
  protected readonly guardando      = signal<boolean>(false);

  protected readonly catalogoActual = computed<CatalogoNombre>(
    () => this.tabs[this.tabActiva()].catalogo,
  );

  /**
   * El p-table lazy dispara onLazyLoad automáticamente al renderizarse.
   * Esta flag absorbe ese primer disparo para no duplicar la petición
   * que ya lanzó ngOnInit.
   */
  private _absorberPrimerLazyLoad = true;

  // ── Ciclo de vida ────────────────────────────────────────────────────────

  ngOnInit(): void {
    // Una sola petición al entrar por primera vez
    this.cargar();
  }

  // ── Eventos de la UI ─────────────────────────────────────────────────────

  protected onCambioTab(indice: number): void {
    if (this.tabActiva() === indice) return; // sin cambio real

    this.tabActiva.set(indice);
    this.buscar          = '';
    this.paginaActual    = 1;
    // El p-table de la nueva pestaña va a disparar onLazyLoad al renderizarse.
    // Lo absorbemos y llamamos cargar() directamente aquí.
    this._absorberPrimerLazyLoad = true;
    this.cargar();
  }

  protected onBuscar(): void {
    this.paginaActual = 1;
    this.cargar();
  }

  protected onLazyLoad(evento: TableLazyLoadEvent): void {
    // Absorber el primer disparo automático de p-table (al montar el componente)
    if (this._absorberPrimerLazyLoad) {
      this._absorberPrimerLazyLoad = false;
      return;
    }

    const filas   = evento.rows ?? 25;
    const pagina  = Math.floor((evento.first ?? 0) / filas) + 1;

    this.filasPerPage = filas;
    this.paginaActual = pagina;
    this.cargar({ page: pagina, per_page: filas });
  }

  // ── Dialog CRUD ───────────────────────────────────────────────────────────

  protected nuevoRegistro(): void {
    this.registroActual.set({ estado: true });
    this.esEdicion.set(false);
    this.mostrarDialog.set(true);
  }

  protected editarRegistro(registro: RegistroCatalogo): void {
    this.registroActual.set({ ...registro });
    this.esEdicion.set(true);
    this.mostrarDialog.set(true);
  }

  protected toggleEstado(registro: RegistroCatalogo): void {
    const nuevoEstado = !registro.estado;
    this.parametros.cambiarEstado(this.catalogoActual(), registro.id, nuevoEstado).subscribe({
      next: () => {
        registro.estado = nuevoEstado;
        this.mensajes.add({
          severity: nuevoEstado ? 'success' : 'warn',
          summary: nuevoEstado ? 'Activado' : 'Desactivado',
          life: 2000,
        });
      },
      error: (e: unknown) => this.mostrarError(e),
    });
  }

  /** Correo con formato inválido (se acepta vacío: el backend lo trata como opcional). */
  protected correoInvalido(col: { campo: string; tipo?: 'texto' | 'email' }): boolean {
    if (col.tipo !== 'email') {
      return false;
    }
    const valor = String(this.registroActual()[col.campo] ?? '').trim();
    return valor !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  }

  protected guardar(): void {
    const invalida = this.tabs[this.tabActiva()].columnas.find((c) => this.correoInvalido(c));
    if (invalida) {
      this.mensajes.add({
        severity: 'warn',
        summary: 'Correo inválido',
        detail: 'Escriba un correo electrónico válido, por ejemplo nombre@dominio.com.',
        life: 5000,
      });
      return;
    }

    this.guardando.set(true);
    const data     = this.registroActual();
    const catalogo = this.catalogoActual();

    const op = this.esEdicion()
      ? this.parametros.actualizar(catalogo, data.id!, data)
      : this.parametros.crear(catalogo, data);

    op.subscribe({
      next: () => {
        this.guardando.set(false);
        this.mostrarDialog.set(false);
        this.mensajes.add({
          severity: 'success',
          summary: this.esEdicion() ? 'Actualizado' : 'Creado',
          life: 3000,
        });
        this.cargar();
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        this.mostrarError(e);
      },
    });
  }

  // ── Carga ─────────────────────────────────────────────────────────────────

  private cargar(paginacion?: { page?: number; per_page?: number }): void {
    this.cargando.set(true);

    const filtros: FiltrosCatalogo = {
      buscar:   this.buscar.trim() || undefined,
      page:     paginacion?.page     ?? this.paginaActual,
      per_page: paginacion?.per_page ?? this.filasPerPage,
    };

    this.parametros.listar(this.catalogoActual(), filtros).subscribe({
      next: (resp) => {
        this.registros.set(resp.data);
        this.meta.set(resp.meta);
        this.cargando.set(false);
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        this.mostrarError(e);
      },
    });
  }

  private mostrarError(e: unknown): void {
    this.mensajes.add({
      severity: 'error',
      summary: 'Error',
      detail: interpretarErrorFicha(e).mensaje,
      life: 6000,
    });
  }
}

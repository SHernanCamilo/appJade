import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DividerModule } from 'primeng/divider';
import { PanelModule } from 'primeng/panel';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TabViewModule } from 'primeng/tabview';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { ToastModule } from 'primeng/toast';

import { ValidacionFichaDialogComponent } from '../bandeja/components/validacion-ficha-dialog.component';
import { AccionesFicha, Ficha, HistorialEstado } from '../models/ficha.model';
import { FichasTecnicasService } from '../services/fichas-tecnicas.service';
import { EstadoBadgeComponent } from '../shared/estado-badge.component';
import { FichasPermisosService } from '../shared/fichas-permisos.service';
import { interpretarErrorFicha } from '../shared/ficha-error.util';

/**
 * Vista de detalle completa de una ficha técnica.
 *
 * Reemplaza la visualización que en el legacy se hacía abriendo directamente
 * el PDF (`ficha_pdf.php`). Aquí el PDF se puede descargar desde el botón
 * correspondiente, pero la pantalla ofrece navegación interactiva por pestañas,
 * historial en timeline y acciones contextuales.
 */
@Component({
  selector: 'app-detalle-ficha',
  standalone: true,
  imports: [
    CommonModule,
    ToastModule,
    CardModule,
    PanelModule,
    TableModule,
    TabViewModule,
    TimelineModule,
    TagModule,
    ButtonModule,
    DividerModule,
    SkeletonModule,
    EstadoBadgeComponent,
    ValidacionFichaDialogComponent,
  ],
  providers: [MessageService],
  templateUrl: './detalle-ficha.component.html',
  styleUrl: './detalle-ficha.component.css',
})
export class DetalleFichaComponent {
  private readonly fichaService = inject(FichasTecnicasService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  protected readonly permisos = inject(FichasPermisosService);

  protected readonly ficha = signal<Ficha | null>(null);
  /** Acciones que el backend habilita para el usuario sobre esta ficha. */
  protected readonly acciones = signal<AccionesFicha | null>(null);
  protected readonly validacionVisible = signal<boolean>(false);
  protected readonly historial = signal<HistorialEstado[]>([]);
  protected readonly cargando = signal<boolean>(true);

  /** El botón se muestra según los flags de /acciones, no según el estado editable. */
  protected readonly etiquetaValidar = computed<string | null>(() => {
    const a = this.acciones();
    if (!a) {
      return null;
    }
    if (a.autorizar || a.aprobar || a.rechazar) {
      return 'Validar';
    }
    if (a.enviar) {
      return 'Enviar a validación';
    }
    if (a.pendiente_agremiacion && a.reenviar_agremiacion) {
      return 'Validación de la agremiación';
    }
    return null;
  });

  constructor() {
    const id = Number(this.ruta.snapshot.paramMap.get('id'));
    this.cargar(id);
  }

  protected get totalServicios(): number {
    return (this.ficha()?.detalles ?? []).reduce((s, d) => s + Number(d.valor), 0);
  }

  protected abrirPdf(): void {
    const id = this.ficha()?.id;
    if (!id) return;

    this.fichaService.descargarPdf(id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e: unknown) => {
        this.mensajes.add({ severity: 'error', summary: 'Error al generar PDF', detail: interpretarErrorFicha(e).mensaje, life: 6000 });
      },
    });
  }

  protected irAValidar(): void {
    this.validacionVisible.set(true);
  }

  /** Tras una acción de validación se recarga la ficha, sus acciones y el historial. */
  protected onValidacionCompletada(): void {
    const id = this.ficha()?.id;
    if (id) {
      this.cargar(id);
    }
  }

  protected crearActualizacion(): void {
    void this.router.navigate(['/contabilidad/fichas-tecnicas/formulario', this.ficha()!.id], { queryParams: { os: 1 } });
  }

  private cargar(id: number): void {
    this.fichaService.obtener(id).subscribe({
      next: (ficha) => {
        this.ficha.set(ficha);
        this.cargando.set(false);

        this.fichaService.historial(id).subscribe((h) => this.historial.set(h));
        this.fichaService.acciones(id).subscribe({
          next: (r) => this.acciones.set(r.acciones),
          // Sin acciones no se muestra el botón; el resto de la pantalla sigue funcionando.
          error: () => this.acciones.set(null),
        });
      },
      error: (e: unknown) => {
        this.cargando.set(false);
        this.mensajes.add({ severity: 'error', summary: 'No se pudo cargar', detail: interpretarErrorFicha(e).mensaje, life: 6000 });
      },
    });
  }
}

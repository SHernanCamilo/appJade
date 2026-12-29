import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SkeletonModule } from 'primeng/skeleton';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { EmpresaDetalle } from '../administrador.models';
import { EmpresaConexionComponent } from './empresa-conexion.component';
import { EmpresaAzureComponent } from './empresa-azure.component';
import { EmpresaEstructuraComponent } from './empresa-estructura.component';
import { EmpresaDominiosComponent } from './empresa-dominios.component';
import { ConfigEditorComponent } from '../configuracion/config-editor.component';

type Seccion = 'general' | 'conexion' | 'azure' | 'dominios' | 'config';

@Component({
  selector: 'app-empresa-detalle',
  standalone: true,
  imports: [SkeletonModule, EmpresaConexionComponent, EmpresaAzureComponent, EmpresaEstructuraComponent, EmpresaDominiosComponent, ConfigEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresa-detalle.component.html',
  styleUrls: ['../administrador.shared.css', './empresa-detalle.component.css'],
})
export class EmpresaDetalleComponent {
  private readonly api = inject(AdministradorService);
  readonly puedeEditar = computed(() => this.api.permisos().has('admin.empresas.editar'));
  readonly puedeConexion = computed(() => this.api.permisos().has('admin.conexiones.editar'));
  readonly puedeAzure = computed(() => this.api.permisos().has('admin.azure.editar'));
  readonly puedeVerConfig = computed(() => this.api.permisos().has('admin.config.ver'));
  readonly puedeEditarConfig = computed(() => this.api.permisos().has('admin.config.editar'));
  /** Preparar la base de la empresa es exclusivo del super administrador (y no en vista previa de otro rol). */
  readonly actuaComoSuper = this.api.actuaComoSuper;
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly empresaId = input.required<number>();
  readonly cambio = output<void>();

  readonly detalle = signal<EmpresaDetalle | null>(null);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly seccion = signal<Seccion>('general');
  readonly guardando = signal(false);

  constructor() {
    effect(() => {
      const id = this.empresaId();
      this.seccion.set('general');
      this.cargar(id);
    }, { allowSignalWrites: true });
  }

  cargar(id: number): void {
    this.cargando.set(true);
    this.error.set(false);
    this.api.empresa(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: d => { this.detalle.set(d); this.cargando.set(false); },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }

  /** Recibe el detalle actualizado desde una sección hija. */
  actualizado(d: EmpresaDetalle): void {
    this.detalle.set(d);
    this.cambio.emit();
  }

  alternarEstado(): void {
    const d = this.detalle();
    if (!d) return;
    this.guardando.set(true);
    this.api.actualizarEmpresa(d.empresa.id, { estado: !d.empresa.estado }).subscribe({
      next: nuevo => {
        this.guardando.set(false);
        this.actualizado(nuevo);
        this.toast.add({ severity: 'success', summary: 'Empresa actualizada', detail: nuevo.empresa.estado ? 'La empresa quedó activa.' : 'La empresa quedó inactiva.' });
      },
      error: () => {
        this.guardando.set(false);
        this.toast.add({ severity: 'error', summary: 'No se pudo actualizar', detail: 'Intente de nuevo.' });
      },
    });
  }
}
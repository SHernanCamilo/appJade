import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { AdministradorService } from '../administrador.service';
import { ConfiguracionItem } from '../administrador.models';
import { ConfigEditorComponent } from './config-editor.component';

@Component({
  selector: 'app-configuracion-global',
  standalone: true,
  imports: [SkeletonModule, ConfigEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <h2 class="card-title">Configuración global</h2>
      <p class="card-sub">Correo, Fabric, almacenamiento de archivos y otros parámetros compartidos. Los secretos se guardan cifrados.</p>
      @if (cargando()) {
        <p-skeleton width="100%" height="200px" borderRadius="12px" />
      } @else if (error()) {
        <div class="empty"><i class="bi bi-exclamation-triangle"></i> No se pudo cargar. <button class="btn-x ghost sm" (click)="cargar()">Reintentar</button></div>
      } @else {
        <app-config-editor [empresaId]="null" [items]="items()" [lectura]="!puedeEditar()" (guardado)="cargar()" />
      }
    </section>
  `,
  styleUrls: ['../administrador.shared.css'],
})
export class ConfiguracionGlobalComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  readonly puedeEditar = computed(() => this.api.permisos().has('admin.config.editar'));

  readonly items = signal<ConfiguracionItem[]>([]);
  readonly cargando = signal(true);
  readonly error = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.api.configuracionGlobal().subscribe({
      next: i => { this.items.set(i); this.cargando.set(false); this.error.set(false); },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }
}
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { AdministradorService } from '../administrador.service';
import { EmpresaListado, EstadoConexion } from '../administrador.models';
import { EmpresaDetalleComponent } from './empresa-detalle.component';
import { NuevaEmpresaDialogComponent } from './nueva-empresa-dialog.component';

@Component({
  selector: 'app-empresas',
  standalone: true,
  imports: [SkeletonModule, EmpresaDetalleComponent, NuevaEmpresaDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresas.component.html',
  styleUrls: ['../administrador.shared.css', './empresas.component.css'],
})
export class EmpresasComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  readonly puedeCrear = computed(() => this.api.permisos().has('admin.empresas.crear'));

  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly empresas = signal<EmpresaListado[]>([]);
  readonly busqueda = signal('');
  readonly seleccionId = signal<number | null>(null);
  readonly dialogoNueva = signal(false);

  readonly filtradas = computed(() => {
    const t = this.busqueda().trim().toLowerCase();
    return t === '' ? this.empresas() : this.empresas().filter(e =>
      e.nombre.toLowerCase().includes(t) || e.prefijo.toLowerCase().includes(t));
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(seleccionar?: number): void {
    this.cargando.set(true);
    this.api.empresas().subscribe({
      next: lista => {
        this.empresas.set(lista);
        this.cargando.set(false);
        this.error.set(false);
        this.seleccionId.set(seleccionar ?? this.seleccionId() ?? lista[0]?.id ?? null);
      },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }

  iniciales(nombre: string): string {
    return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  claseEstado(estado: EstadoConexion | undefined): string {
    return estado === 'activa' ? 'ok' : estado === 'mantenimiento' ? 'warn' : estado === 'inactiva' ? 'bad' : '';
  }

  textoEstado(estado: EstadoConexion | undefined): string {
    return estado === 'activa' ? 'Activa' : estado === 'mantenimiento' ? 'Mantenimiento' : estado === 'inactiva' ? 'Inactiva' : 'Sin base de datos';
  }

  alCrear(id: number): void {
    this.dialogoNueva.set(false);
    this.cargar(id);
  }
}
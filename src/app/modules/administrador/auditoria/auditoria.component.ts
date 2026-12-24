import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SkeletonModule } from 'primeng/skeleton';
import { AdministradorService } from '../administrador.service';
import { EmpresaListado, FiltroAuditoria, Paginacion, RegistroAuditoria } from '../administrador.models';

const ETIQUETAS: Record<string, string> = {
  crear_empresa: 'Empresa creada',
  actualizar_empresa: 'Empresa actualizada',
  guardar_conexion: 'Conexión guardada',
  probar_conexion: 'Conexión probada',
  guardar_azure_app: 'App de Azure guardada',
  guardar_configuracion: 'Parámetro guardado',
  otorgar_acceso: 'Acceso otorgado o modificado',
  revocar_acceso: 'Acceso retirado',
  otorgar_superadmin: 'Super administrador otorgado',
  quitar_superadmin: 'Super administrador retirado',
  importar_configuracion: 'Configuración importada',
  crear_rol: 'Rol creado',
  actualizar_rol: 'Rol actualizado',
  eliminar_rol: 'Rol eliminado',
  asignar_roles: 'Roles asignados a un usuario',
};

@Component({
  selector: 'app-auditoria',
  standalone: true,
  imports: [DatePipe, SkeletonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auditoria.component.html',
  styleUrls: ['../administrador.shared.css', './auditoria.component.css'],
})
export class AuditoriaComponent implements OnInit {
  private readonly api = inject(AdministradorService);

  readonly registros = signal<RegistroAuditoria[]>([]);
  readonly empresas = signal<EmpresaListado[]>([]);
  readonly meta = signal<Paginacion | null>(null);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly accion = signal('');
  readonly empresaId = signal<number | null>(null);
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly abierto = signal<number | null>(null);

  readonly acciones = Object.entries(ETIQUETAS).map(([valor, texto]) => ({ valor, texto }));
  readonly nombresEmpresa = computed(() => new Map(this.empresas().map(e => [e.id, e.nombre])));

  ngOnInit(): void {
    this.api.empresas().subscribe(e => this.empresas.set(e));
    this.cargar(1);
  }

  cargar(pagina: number): void {
    this.cargando.set(true);
    this.error.set(false);
    const f: FiltroAuditoria = { accion: this.accion(), empresa_id: this.empresaId(), desde: this.desde(), hasta: this.hasta(), page: pagina };
    this.api.auditoria(f).subscribe({
      next: r => { this.registros.set(r.data); this.meta.set(r.meta); this.cargando.set(false); },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }

  etiqueta(accion: string): string {
    return ETIQUETAS[accion] ?? accion.replaceAll('_', ' ');
  }

  limpiar(): void {
    this.accion.set('');
    this.empresaId.set(null);
    this.desde.set('');
    this.hasta.set('');
    this.cargar(1);
  }

  alternar(id: number): void {
    this.abierto.update(a => a === id ? null : id);
  }

  detalleTexto(r: RegistroAuditoria): string {
    return r.detalle ? Object.entries(r.detalle).map(([k, v]) => `${k}: ${v}`).join(', ') : '';
  }
}
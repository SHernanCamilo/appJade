import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { AccesoEmpresa, EmpresaListado, RolAdmin, UsuarioAcceso } from '../administrador.models';

@Component({
  selector: 'app-usuario-acceso',
  standalone: true,
  imports: [ConfirmDialogModule, SkeletonModule],
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './usuario-acceso.component.html',
  styleUrls: ['../administrador.shared.css', './usuario-acceso.component.css'],
})
export class UsuarioAccesoComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);
  private readonly confirmar = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly usuarioId = input.required<number>();
  readonly empresas = input.required<EmpresaListado[]>();
  readonly actualizado = output<UsuarioAcceso>();

  readonly usuario = signal<UsuarioAcceso | null>(null);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly trabajando = signal(false);
  readonly nuevaEmpresa = signal<number | null>(null);
  readonly rolesCatalogo = signal<RolAdmin[]>([]);

  readonly puedeEditarAcceso = computed(() => this.api.permisos().has('admin.accesos.editar'));
  readonly puedeVerRoles = computed(() => this.api.permisos().has('admin.roles.ver'));
  readonly puedeEditarRoles = computed(() => this.api.permisos().has('admin.roles.editar'));
  /** Falso durante la vista previa de otro rol, para ver los controles como los vería ese rol. */
  readonly esSuperadminActor = this.api.actuaComoSuper;

  /** Empresas a las que el usuario todavía no tiene acceso. */
  readonly disponibles = computed(() => {
    const tiene = new Set((this.usuario()?.empresas ?? []).map(e => e.empresa_id));
    return this.empresas().filter(e => e.estado && !tiene.has(e.id));
  });

  constructor() {
    effect(() => this.cargar(this.usuarioId()), { allowSignalWrites: true });
  }

  ngOnInit(): void {
    if (this.puedeVerRoles()) {
      this.api.roles().subscribe({ next: r => this.rolesCatalogo.set(r.filter(x => x.activo)), error: () => this.rolesCatalogo.set([]) });
    }
  }

  tieneRol(id: number): boolean {
    return this.usuario()?.roles.some(r => r.id === id) ?? false;
  }

  /** Marca o quita un rol. Quien asigna solo puede dar roles cuyos permisos ya tiene (la API lo vuelve a validar). */
  alternarRol(rol: RolAdmin): void {
    const u = this.usuario();
    if (!u || !this.puedeEditarRoles()) return;
    const ids = new Set(u.roles.map(r => r.id));
    ids.has(rol.id) ? ids.delete(rol.id) : ids.add(rol.id);
    this.ejecutar(this.api.asignarRoles(u.id, [...ids]), 'Roles actualizados');
  }

  rolSinAlcance(rol: RolAdmin): boolean {
    return !this.esSuperadminActor() && rol.permisos.some(p => !this.api.permisos().has(p));
  }

  cargar(id: number): void {
    this.cargando.set(true);
    this.error.set(false);
    this.nuevaEmpresa.set(null);
    this.api.usuario(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: u => { this.usuario.set(u); this.cargando.set(false); },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }

  iniciales(nombre: string): string {
    return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  otorgar(): void {
    const u = this.usuario();
    const empresaId = this.nuevaEmpresa();
    if (!u || empresaId === null) return;
    const primera = u.empresas.filter(e => e.activo).length === 0;
    this.ejecutar(this.api.otorgarAcceso(u.id, empresaId, true, primera), 'Acceso otorgado');
  }

  alternarActivo(a: AccesoEmpresa): void {
    const u = this.usuario();
    if (!u) return;
    this.ejecutar(this.api.otorgarAcceso(u.id, a.empresa_id, !a.activo, a.predeterminada), a.activo ? 'Acceso suspendido' : 'Acceso reactivado');
  }

  hacerPredeterminada(a: AccesoEmpresa): void {
    const u = this.usuario();
    if (!u || a.predeterminada || !a.activo) return;
    this.ejecutar(this.api.otorgarAcceso(u.id, a.empresa_id, true, true), 'Empresa predeterminada actualizada');
  }

  pedirRevocar(a: AccesoEmpresa): void {
    const u = this.usuario();
    if (!u) return;
    const ultima = u.empresas.length === 1;
    this.confirmar.confirm({
      header: 'Quitar acceso',
      message: ultima
        ? `${u.nombre} se quedará sin ninguna empresa y no podrá entrar a la plataforma. ¿Quitar el acceso a ${a.nombre}?`
        : `¿Quitar a ${u.nombre} el acceso a ${a.nombre}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Quitar acceso',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.ejecutar(this.api.revocarAcceso(u.id, a.empresa_id), 'Acceso retirado'),
    });
  }

  pedirSuperadmin(): void {
    const u = this.usuario();
    if (!u) return;
    const dar = !u.es_superadmin;
    this.confirmar.confirm({
      header: dar ? 'Otorgar super administrador' : 'Quitar super administrador',
      message: dar
        ? `${u.nombre} podrá administrar empresas, bases de datos, accesos y configuración de toda la plataforma.`
        : `${u.nombre} dejará de ver este panel.`,
      icon: 'pi pi-shield',
      acceptLabel: dar ? 'Otorgar' : 'Quitar',
      rejectLabel: 'Cancelar',
      accept: () => this.ejecutar(this.api.definirSuperadmin(u.id, dar), dar ? 'Super administrador otorgado' : 'Super administrador retirado'),
    });
  }

  pedirRestablecerMfa(): void {
    const u = this.usuario();
    if (!u) return;
    this.confirmar.confirm({
      header: 'Restablecer verificación en dos pasos',
      message: `${u.nombre} deberá escanear un código QR nuevo la próxima vez que entre al Administrador. Úsalo si perdió o cambió el teléfono.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Restablecer',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.trabajando.set(true);
        this.api.restablecerMfa(u.id).subscribe({
          next: () => {
            this.trabajando.set(false);
            this.usuario.set({ ...u, mfa_configurado: false });
            this.toast.add({ severity: 'success', summary: 'Verificación restablecida', detail: u.nombre });
          },
          error: (e: HttpErrorResponse) => {
            this.trabajando.set(false);
            this.toast.add({ severity: 'error', summary: 'No se pudo restablecer', detail: e.error?.message ?? 'Intenta de nuevo.' });
          },
        });
      },
    });
  }

  private ejecutar(accion: Observable<UsuarioAcceso>, mensaje: string): void {
    this.trabajando.set(true);
    accion.subscribe({
      next: u => {
        this.trabajando.set(false);
        this.usuario.set(u);
        this.nuevaEmpresa.set(null);
        this.actualizado.emit(u);
        this.toast.add({ severity: 'success', summary: mensaje, detail: u.nombre });
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        this.toast.add({ severity: 'error', summary: 'No se pudo completar', detail: e.error?.message ?? 'Intente de nuevo.' });
      },
    });
  }
}
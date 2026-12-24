import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { PermisoCatalogo, RolAdmin } from '../administrador.models';

interface GrupoPermisos {
  grupo: string;
  permisos: PermisoCatalogo[];
}

/** Borrador en edición: `id` nulo significa rol nuevo. */
interface Borrador {
  id: number | null;
  nombre: string;
  descripcion: string;
  sistema: boolean;
  permisos: Set<string>;
}

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [ConfirmDialogModule, SkeletonModule],
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roles.component.html',
  styleUrls: ['../administrador.shared.css', './roles.component.css'],
})
export class RolesComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);
  private readonly confirmar = inject(ConfirmationService);

  readonly roles = signal<RolAdmin[]>([]);
  readonly catalogo = signal<PermisoCatalogo[]>([]);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly guardando = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly borrador = signal<Borrador | null>(null);

  readonly puedeEditar = computed(() => this.api.permisos().has('admin.roles.editar'));
  readonly grupos = computed<GrupoPermisos[]>(() => {
    const mapa = new Map<string, PermisoCatalogo[]>();
    for (const p of this.catalogo()) {
      mapa.set(p.grupo, [...(mapa.get(p.grupo) ?? []), p]);
    }
    return [...mapa.entries()].map(([grupo, permisos]) => ({ grupo, permisos }));
  });
  /** Un borrador de rol de sistema es de solo lectura. */
  readonly soloLectura = computed(() => !this.puedeEditar() || this.borrador()?.sistema === true);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(seleccionar?: number): void {
    this.cargando.set(true);
    forkJoin({ roles: this.api.roles(), catalogo: this.api.permisosCatalogo() }).subscribe({
      next: ({ roles, catalogo }) => {
        this.roles.set(roles);
        this.catalogo.set(catalogo);
        this.cargando.set(false);
        this.error.set(false);
        const actual = seleccionar ?? this.borrador()?.id ?? roles[0]?.id ?? null;
        const rol = roles.find(r => r.id === actual) ?? roles[0];
        if (rol) this.elegir(rol);
      },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }

  elegir(r: RolAdmin): void {
    this.mensajeError.set(null);
    this.borrador.set({ id: r.id, nombre: r.nombre, descripcion: r.descripcion ?? '', sistema: r.sistema, permisos: new Set(r.permisos) });
  }

  nuevo(): void {
    this.mensajeError.set(null);
    this.borrador.set({ id: null, nombre: '', descripcion: '', sistema: false, permisos: new Set<string>(['admin.resumen.ver']) });
  }

  duplicar(): void {
    const b = this.borrador();
    if (!b) return;
    this.borrador.set({ id: null, nombre: `${b.nombre} (copia)`, descripcion: b.descripcion, sistema: false, permisos: new Set(b.permisos) });
  }

  marcado(codigo: string): boolean {
    return this.borrador()?.permisos.has(codigo) ?? false;
  }

  /** No se pueden otorgar permisos que el propio usuario no tiene. */
  sinAlcance(codigo: string): boolean {
    return !this.api.permisos().has(codigo);
  }

  alternar(codigo: string): void {
    const b = this.borrador();
    if (!b || this.soloLectura()) return;
    const permisos = new Set(b.permisos);
    permisos.has(codigo) ? permisos.delete(codigo) : permisos.add(codigo);
    this.borrador.set({ ...b, permisos });
  }

  alternarGrupo(g: GrupoPermisos): void {
    const b = this.borrador();
    if (!b || this.soloLectura()) return;
    const habilitados = g.permisos.filter(p => !this.sinAlcance(p.codigo));
    const todos = habilitados.every(p => b.permisos.has(p.codigo));
    const permisos = new Set(b.permisos);
    habilitados.forEach(p => (todos ? permisos.delete(p.codigo) : permisos.add(p.codigo)));
    this.borrador.set({ ...b, permisos });
  }

  editarCampo(campo: 'nombre' | 'descripcion', valor: string): void {
    const b = this.borrador();
    if (b) this.borrador.set({ ...b, [campo]: valor });
  }

  guardar(): void {
    const b = this.borrador();
    if (!b || this.guardando() || this.soloLectura()) return;
    if (b.nombre.trim() === '') {
      this.mensajeError.set('Escriba un nombre para el rol.');
      return;
    }
    this.guardando.set(true);
    this.mensajeError.set(null);
    const datos = { nombre: b.nombre.trim(), descripcion: b.descripcion.trim() || null, permisos: [...b.permisos] };
    const peticion = b.id === null ? this.api.crearRol(datos) : this.api.actualizarRol(b.id, datos);
    peticion.subscribe({
      next: rol => {
        this.guardando.set(false);
        this.toast.add({ severity: 'success', summary: 'Rol guardado', detail: rol.nombre });
        this.cargar(rol.id);
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
        this.mensajeError.set(primero ?? e.error?.message ?? 'No se pudo guardar el rol.');
      },
    });
  }

  pedirEliminar(): void {
    const b = this.borrador();
    if (!b || b.id === null || b.sistema) return;
    const id = b.id;
    this.confirmar.confirm({
      header: 'Eliminar rol',
      message: `¿Eliminar el rol «${b.nombre}»? Esta acción no se puede deshacer.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.api.eliminarRol(id).subscribe({
        next: () => {
          this.toast.add({ severity: 'success', summary: 'Rol eliminado', detail: b.nombre });
          this.borrador.set(null);
          this.cargar();
        },
        error: (e: HttpErrorResponse) => this.mensajeError.set(e.error?.message ?? 'No se pudo eliminar el rol.'),
      }),
    });
  }
}
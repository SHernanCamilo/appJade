import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ToastModule } from 'primeng/toast';
import { AdministradorService } from '../administrador.service';
import { SECCIONES } from '../administrador.guard';
import { RolAdmin } from '../administrador.models';
import { AuthService } from '../../auth/auth.service';
import { EmpresaSesionService } from '../../../core/services/empresa-sesion.service';
import { pruebaMfaVigente } from '../../../core/services/admin-mfa.store';
import { colorEmpresa, siglaEmpresa } from '../../../core/utils/empresa-color';

interface Seccion {
  ruta: string;
  etiqueta: string;
  icono: string;
  titulo: string;
  descripcion: string;
}

interface Grupo {
  nombre: string;
  secciones: Seccion[];
}

/** Catálogo de secciones y su grupo. Para agregar parámetros nuevos, se agrega aquí y en SECCIONES. */
const CATALOGO: Record<string, Omit<Seccion, 'ruta'> & { grupo: string }> = {
  resumen: { grupo: 'General', etiqueta: 'Resumen', icono: 'bi-speedometer2', titulo: 'Resumen', descripcion: 'Estado general de la plataforma.' },
  empresas: { grupo: 'Plataforma', etiqueta: 'Empresas', icono: 'bi-buildings', titulo: 'Empresas', descripcion: 'Empresas, bases de datos y aplicaciones de Microsoft.' },
  configuracion: { grupo: 'Plataforma', etiqueta: 'Configuración', icono: 'bi-sliders', titulo: 'Configuración global', descripcion: 'Parámetros que aplican a todas las empresas.' },
  accesos: { grupo: 'Personas', etiqueta: 'Accesos', icono: 'bi-people', titulo: 'Accesos de usuarios', descripcion: 'A qué empresas entra cada persona y con qué permisos.' },
  roles: { grupo: 'Personas', etiqueta: 'Roles y permisos', icono: 'bi-shield-check', titulo: 'Roles y permisos', descripcion: 'Qué puede ver y cambiar cada rol en el Administrador.' },
  auditoria: { grupo: 'Seguridad', etiqueta: 'Auditoría', icono: 'bi-journal-check', titulo: 'Auditoría', descripcion: 'Quién cambió qué y cuándo.' },
};

const VERIFICACION: Seccion = {
  ruta: 'verificacion', etiqueta: 'Verificación en dos pasos', icono: 'bi-phone',
  titulo: 'Verificación en dos pasos', descripcion: 'Código de tu teléfono para entrar al Administrador.',
};

const ORDEN_GRUPOS = ['General', 'Plataforma', 'Personas', 'Seguridad'];

@Component({
  selector: 'app-administrador-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './administrador-shell.component.html',
  styleUrls: ['../administrador.shared.css', './administrador-shell.component.css'],
})
export class AdministradorShellComponent implements OnInit {
  private readonly admin = inject(AdministradorService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly empresaSesion = inject(EmpresaSesionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly esSuperadmin = this.admin.esSuperadmin;
  readonly vistaComo = this.admin.vistaComo;
  readonly rolesVista = signal<RolAdmin[]>([]);
  private rolesCargados = false;

  readonly url = signal(this.router.url);
  readonly nombreUsuario = signal<string>((this.auth.currentUser as { name?: string } | null)?.name ?? '');
  readonly empresa = this.empresaSesion.actual;
  readonly colorEmpresa = computed(() => { const e = this.empresa(); return e ? colorEmpresa(e.id) : null; });
  readonly siglaEmpresa = computed(() => { const e = this.empresa(); return e ? siglaEmpresa(e.prefijo, e.nombre) : ''; });
  readonly mfaRequerido = computed(() => this.admin.acceso()?.mfa?.requerido === true);
  /** Se recalcula al navegar: la prueba vive en sessionStorage */
  readonly verificado = computed(() => { this.url(); return pruebaMfaVigente() !== null; });

  /** Secciones visibles agrupadas, según el permiso del usuario (o del rol en vista previa). */
  readonly grupos = computed<Grupo[]>(() => {
    const permitidas = SECCIONES.filter(s => this.admin.permisos().has(s.permiso)).map(s => ({ ruta: s.ruta, ...CATALOGO[s.ruta] }));
    const grupos = ORDEN_GRUPOS.map(nombre => ({ nombre, secciones: permitidas.filter(s => s.grupo === nombre) as Seccion[] }));
    if (this.mfaRequerido()) {
      grupos.find(g => g.nombre === 'Seguridad')?.secciones.push(VERIFICACION);
    }
    return grupos.filter(g => g.secciones.length > 0);
  });

  /** Título y descripción de la sección abierta. */
  readonly actual = computed<Seccion | null>(() => {
    const ruta = this.url().split('?')[0].split('/')[2] ?? '';
    if (ruta === 'verificacion') return VERIFICACION;
    const c = CATALOGO[ruta];
    return c ? { ruta, ...c } : null;
  });

  ngOnInit(): void {
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(e => this.url.set(e.urlAfterRedirects));
    this.auth.currentUser$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((u: { name?: string } | null) => this.nombreUsuario.set(u?.name ?? ''));
  }

  /** Los roles para la vista previa se piden al abrir el selector (exigen la verificación vigente). */
  cargarRolesVista(): void {
    if (this.rolesCargados || !this.esSuperadmin()) return;
    this.rolesCargados = true;
    this.admin.roles().subscribe({
      next: roles => this.rolesVista.set(roles.filter(r => r.activo && r.permisos.length > 0)),
      error: () => { this.rolesCargados = false; },
    });
  }

  elegirVista(valor: string): void {
    const rol = valor === '' ? null : (this.rolesVista().find(r => r.id === Number(valor)) ?? null);
    this.admin.establecerVistaComo(rol);
    // Re-evalúa la ruta con los permisos de la vista elegida
    void this.router.navigate(['/administrador']);
  }

  volverAMiVista(): void {
    this.elegirVista('');
  }

  iniciales(): string {
    return this.nombreUsuario().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'U';
  }
}

import { Component, ElementRef, HostBinding, HostListener, OnInit, computed, inject, signal, viewChild, viewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../../modules/auth/auth.service';
import { SidebarService } from '../../sidebar/sidebar.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PersonificarService } from '../../../../services/personificar.service';
import { AdministradorService } from '../../../../modules/administrador/administrador.service';
import { EmpresaSesion, EmpresaSesionService } from '../../../../core/services/empresa-sesion.service';
import { ColorEmpresa, colorEmpresa, siglaEmpresa } from '../../../../core/utils/empresa-color';
import { ButtonModule } from 'primeng/button';
import { AvatarModule } from 'primeng/avatar';
import { MenuModule } from 'primeng/menu';
import { BadgeModule } from 'primeng/badge';
import { DialogModule } from 'primeng/dialog';
import { MenuItem } from 'primeng/api';
import { PersonificarSimpleComponent } from '../../../../components/personificar-simple/personificar-simple.component';
import { PersonificarBannerComponent } from '../../../../components/personificar-banner/personificar-banner.component';

/** Opción del selector de empresa de la barra superior. */
interface OpcionEmpresa {
  id: number;
  nombre: string;
  sigla: string;
  color: ColorEmpresa;
  disponible: boolean;
  actual: boolean;
}

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule, ButtonModule, AvatarModule, MenuModule, BadgeModule, DialogModule, PersonificarSimpleComponent],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css'
})
export class NavbarComponent implements OnInit {
  currentUser: any = null;
  isDropdownOpen = false;
  isSidebarCollapsed = false;
  userMenuItems: MenuItem[] = [];
  showPersonificarModal = false;
  puedeVerAdministrador = false;
  readonly cambiandoEmpresa = signal(false);
  private readonly empresaSesion = inject(EmpresaSesionService);
  readonly empresaActual = this.empresaSesion.actual;
  readonly puedeCambiarEmpresa = this.empresaSesion.puedeCambiar;
  /** Mismo color y sigla que en la pantalla de selección, para reconocer la empresa de un vistazo. */
  readonly colorActual = computed<ColorEmpresa | null>(() => { const e = this.empresaActual(); return e ? colorEmpresa(e.id) : null; });
  readonly siglaActual = computed(() => { const e = this.empresaActual(); return e ? siglaEmpresa(e.prefijo, e.nombre) : ''; });

  constructor(
    private authService: AuthService,
    private router: Router,
    private sidebarService: SidebarService,
    private permissionService: PermissionService,
    private personificarService: PersonificarService,
    private administradorService: AdministradorService
  ) { }

  ngOnInit(): void {
    // Suscribirse a los cambios del usuario actual
    this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
      this.initUserMenu();
    });

    // Suscribirse a los cambios del sidebar
    this.sidebarService.isCollapsed$.subscribe(collapsed => {
      this.isSidebarCollapsed = collapsed;
    });

    // Cargar usuario si no está cargado
    if (!this.currentUser && this.authService.isAuthenticated()) {
      this.loadUserData();
    }
    
    this.initUserMenu();
    this.cargarAccesoAdministrador();
    if (this.authService.isAuthenticated()) {
      this.empresaSesion.refrescar().subscribe({ error: () => undefined });
    }
  }

  initUserMenu(): void {
    const menuItems: MenuItem[] = [
      // {
      //   label: 'Mi Perfil',
      //   icon: 'pi pi-user',
      //   command: () => this.goToProfile()
      // },
      // {
      //   label: 'Configuración',
      //   icon: 'pi pi-cog',
      //   command: () => this.goToSettings()
      // }
    ];

    // Agregar opción de personificar si tiene permisos
    if (this.canPersonificar()) {
      menuItems.push({
        separator: true
      });
      menuItems.push({
        label: 'Personificar Usuario',
        icon: 'pi pi-user-edit',
        command: () => this.openPersonificarModal(),
        styleClass: 'text-warning'
      });
    }

    // Administrador: solo quien tenga algún permiso del panel (la API vuelve a validar cada acción)
    if (this.puedeVerAdministrador) {
      menuItems.push({ separator: true });
      menuItems.push({
        label: 'Administrador',
        icon: 'pi pi-sliders-h',
        command: () => this.router.navigate(['/administrador'])
      });
    }

    menuItems.push(
      {
        separator: true
      },
      {
        label: 'Cerrar Sesión',
        icon: 'pi pi-sign-out',
        command: () => this.logout(),
        styleClass: 'text-danger'
      }
    );

    this.userMenuItems = menuItems;
  }

  /**
   * Opciones del selector de empresa. Es un `computed`: devuelve el MISMO arreglo mientras no cambien
   * las empresas, así la lista no se redibuja en cada detección de cambios.
   * Orden: la actual primero, luego las disponibles y al final las que están en mantenimiento.
   */
  readonly opcionesEmpresa = computed<OpcionEmpresa[]>(() => {
    const actual = this.empresaActual()?.id;
    return this.empresaSesion.empresas()
      .map((e: EmpresaSesion) => ({
        id: e.id,
        nombre: e.nombre,
        sigla: siglaEmpresa(e.prefijo, e.nombre),
        color: colorEmpresa(e.id),
        disponible: e.disponible,
        actual: e.id === actual,
      }))
      .sort((a, b) => Number(b.actual) - Number(a.actual) || Number(b.disponible) - Number(a.disponible) || a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly menuEmpresaAbierto = signal(false);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly botonEmpresa = viewChild<ElementRef<HTMLButtonElement>>('botonEmpresa');
  private readonly opcionesMenu = viewChildren<ElementRef<HTMLButtonElement>>('opcionEmpresa');

  alternarMenuEmpresa(): void {
    const abrir = !this.menuEmpresaAbierto();
    this.menuEmpresaAbierto.set(abrir);
    if (abrir) {
      // Foco en la primera opción que se puede elegir, cuando el panel ya está en pantalla
      setTimeout(() => this.opcionesMenu().map(o => o.nativeElement).find(b => !b.disabled)?.focus());
    }
  }

  cerrarMenuEmpresa(devolverFoco = false): void {
    if (!this.menuEmpresaAbierto()) return;
    this.menuEmpresaAbierto.set(false);
    if (devolverFoco) {
      this.botonEmpresa()?.nativeElement.focus();
    }
  }

  /** Cierra el menú al hacer clic fuera de él. */
  @HostListener('document:click', ['$event'])
  alHacerClicFuera(evento: MouseEvent): void {
    const dentro = (this.host.nativeElement as HTMLElement).querySelector('.empresa-sel')?.contains(evento.target as Node);
    if (!dentro) {
      this.cerrarMenuEmpresa();
    }
  }

  /** Flechas, Inicio y Fin recorren las opciones habilitadas del menú. */
  moverEnMenu(evento: KeyboardEvent, indice: number): void {
    const todas = this.opcionesMenu().map(o => o.nativeElement);
    const paso = evento.key === 'ArrowDown' ? 1 : evento.key === 'ArrowUp' ? -1 : 0;
    if (evento.key === 'Tab') {
      this.cerrarMenuEmpresa();
      return;
    }
    if (paso === 0 && evento.key !== 'Home' && evento.key !== 'End') return;
    evento.preventDefault();
    const habilitadas = todas.filter(b => !b.disabled);
    if (habilitadas.length === 0) return;
    if (evento.key === 'Home') { habilitadas[0].focus(); return; }
    if (evento.key === 'End') { habilitadas[habilitadas.length - 1].focus(); return; }
    const actual = habilitadas.indexOf(todas[indice]);
    habilitadas[(actual + paso + habilitadas.length) % habilitadas.length].focus();
  }

  /** Cambia de empresa: el servidor emite un token nuevo y la aplicación se recarga en el inicio. */
  cambiarEmpresa(empresaId: number): void {
    if (this.cambiandoEmpresa()) return;
    this.menuEmpresaAbierto.set(false);
    this.cambiandoEmpresa.set(true);
    this.empresaSesion.cambiar(empresaId, '/dashboard').subscribe({
      error: (e: { error?: { message?: string } }) => {
        this.cambiandoEmpresa.set(false);
        alert(e.error?.message ?? 'No se pudo cambiar de empresa. Intenta de nuevo.');
      },
    });
  }

  private cargarAccesoAdministrador(): void {
    this.administradorService.cargarAcceso().subscribe({
      next: acceso => {
        this.puedeVerAdministrador = acceso.permisos.length > 0;
        this.initUserMenu();
      },
      error: () => { this.puedeVerAdministrador = false; }
    });
  }

  loadUserData(): void {
    this.authService.me().subscribe({
      next: (user) => {
        this.currentUser = user;
      },
      error: (error) => {
        console.error('Error loading user data:', error);
      }
    });
  }

  toggleDropdown(): void {
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  closeDropdown(): void {
    this.isDropdownOpen = false;
  }

  logout(): void {
    this.closeDropdown();
    this.authService.logout();
  }

  goToProfile(): void {
    this.closeDropdown();
    this.router.navigate(['/profile']);
  }

  goToSettings(): void {
    this.closeDropdown();
    this.router.navigate(['/settings']);
  }

  // Obtener iniciales del nombre para el avatar
  getUserInitials(): string {
    if (!this.currentUser?.name) return 'U';
    const names = this.currentUser.name.split(' ');
    if (names.length >= 2) {
      return (names[0][0] + names[1][0]).toUpperCase();
    }
    return this.currentUser.name.substring(0, 2).toUpperCase();
  }

  // Obtener el rol principal del usuario
  getUserRole(): string {
    if (!this.currentUser?.roles || this.currentUser.roles.length === 0) {
      return 'Usuario';
    }
    return this.currentUser.roles[0];
  }

  // Toggle sidebar en móvil
  toggleMobileSidebar(): void {
    this.sidebarService.toggleMobileSidebar();
  }

  // Verificar si puede personificar usuarios
  canPersonificar(): boolean {
    // Verificar si es administrador
    if (this.isCurrentUserAdmin()) {
      return true;
    }
    
    // Verificar si tiene el permiso específico
    return this.permissionService.hasPermission('org-personificar');
  }

  // Verificar si el usuario actual es administrador
  private isCurrentUserAdmin(): boolean {
    const currentUser = this.authService.currentUser;
    if (!currentUser || !currentUser.roles) {
      return false;
    }
    
    return currentUser.roles.some((rol: any) => rol.es_admin === true);
  }

  // Abrir modal de personificación
  openPersonificarModal(): void {
    this.showPersonificarModal = true;
  }

  // Cerrar modal de personificación
  closePersonificarModal(): void {
    this.showPersonificarModal = false;
  }
}

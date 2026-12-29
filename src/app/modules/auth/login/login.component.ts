import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { AuthService } from '../auth.service';
import { MicrosoftAuthService } from '../microsoft-auth.service';
import { InactivityService } from '../../../core/services/inactivity.service';
import { EmpresaSesionService } from '../../../core/services/empresa-sesion.service';
import { esRutaInterna } from '../../../core/utils/url-app';
import { CommonModule } from '@angular/common';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { DividerModule } from 'primeng/divider';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule, 
    ReactiveFormsModule, 
    RouterModule,
    InputTextModule,
    PasswordModule,
    ButtonModule,
    CardModule,
    MessageModule,
    DividerModule
  ],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  loginForm!: FormGroup;
  isLoading = false;
  isMicrosoftLoading = false;
  hasError = false;
  errorMsg = '';
  returnUrl = '/dashboard';
  showPassword = false;
  showJadeOneForm = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private microsoftAuth: MicrosoftAuthService,
    private inactivityService: InactivityService,
    private empresaSesion: EmpresaSesionService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    // Si ya hay sesión viva, invitadoGuard (app.routes.ts) redirige antes de llegar aquí

    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  ngOnInit(): void {
    // Solo rutas internas: evita volver al login o salir de la aplicación tras iniciar sesión
    const pedido = this.route.snapshot.queryParams['returnUrl'];
    this.returnUrl = esRutaInterna(pedido) ? pedido : '/dashboard';
    
    const reason = this.route.snapshot.queryParams['reason'];
    if (reason === 'session_expired') {
      this.hasError = true;
      this.errorMsg = 'Tu sesión ha expirado. Por favor, inicia sesión nuevamente.';
    }
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.hasError = false;
    this.errorMsg = '';

    const { email, password } = this.loginForm.value;
    
    this.auth.login(email, password).subscribe({
      next: (response) => {
        this.isLoading = false;
        this.hasError = false;

        // Verificar si el usuario tiene rol "Tablero" → redirigir al tablero
        const user = response.user;
        const roles: string[] = user?.roles ?? [];
        const tieneRolTablero = roles.some(
          (r: string) => r.toLowerCase() === 'tablero'
        );

        if (tieneRolTablero) {
          this.router.navigateByUrl('/tableroUrgencias');
        } else {
          this.router.navigateByUrl(this.auth.destinoTrasLogin(this.returnUrl));
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.hasError = true;
        
        // Manejar diferentes tipos de errores
        if (error.status === 401) {
          this.errorMsg = 'Credenciales incorrectas. Por favor, verifica tu email y contraseña.';
        } else if (error.status === 403) {
          // Usuario inactivo - mostrar mensaje del backend
          this.errorMsg = error.error?.message || 'Usuario inactivo';
        } else if (error.status === 0) {
          this.errorMsg = 'No se puede conectar con el servidor. Verifica tu conexión.';
        } else {
          this.errorMsg = 'Error al iniciar sesión. Por favor, intenta nuevamente.';
        }
        
        console.error('Error en login:', error);
      }
    });
  }

  // Método para limpiar errores cuando el usuario empiece a escribir
  clearError(): void {
    this.hasError = false;
    this.errorMsg = '';
  }

  // Método para mostrar/ocultar contraseña
  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  // Mostrar/ocultar formulario JadeOne
  toggleFormJadeOne(): void {
    this.showJadeOneForm = !this.showJadeOneForm;
  }

  // Método para login con Microsoft usando popup
  loginWithMicrosoft(): void {
    this.isMicrosoftLoading = true;
    this.hasError = false;
    this.errorMsg = '';

    this.microsoftAuth.loginWithPopup().subscribe({
      next: (response) => {
        
        this.isMicrosoftLoading = false;
        
        // Guardar token y datos de sesión (igual que el login normal)
        localStorage.setItem('token', response.access_token);
        localStorage.setItem('session_start', Date.now().toString());
        this.empresaSesion.guardarDesdeRespuesta(response, true);
        
        if (response.user) {
          localStorage.setItem('user', JSON.stringify(response.user));
          this.auth['currentUserSubject'].next(response.user);
          
          // Cargar permisos del usuario (igual que el login normal)
          if ((response.user as any).permissions) {
            this.auth['permissionService'].setPermissions((response.user as any).permissions);
          }
        }

        // Cargar módulos del sidebar si vienen en la respuesta (igual que el login normal)
        if ((response as any).sidebar && (response as any).sidebar.length > 0) {
          this.auth['sidebarService'].cargarModulosDesdeLogin((response as any).sidebar);
        } else {
          // Si no vienen en el login, cargarlos con endpoint separado
          this.auth['loadSidebarModules']();
        }

        // Iniciar validación de token (igual que el login normal)
        this.auth['startTokenValidation']();
        // Iniciar validación de sesión máxima (8 horas)
        this.auth['startMaxSessionCheck']();
        
        // Iniciar monitoreo de inactividad
        this.inactivityService.startWatching();
        
        // Navegar al dashboard
        this.router.navigateByUrl(this.auth.destinoTrasLogin(this.returnUrl)).then(
          //(success) => console.log('✅ Navegación exitosa:', success),
          (error) => console.error('❌ Error en navegación:', error)
        );
      },
      error: (error) => {
        this.isMicrosoftLoading = false;
        this.hasError = true;
        
        if (error.status === 403) {
          // Manejar diferentes tipos de errores 403
          if (error.error?.error?.includes('no tiene acceso')) {
            this.errorMsg = 'Tu dominio de correo no tiene acceso a esta aplicación';
          } else if (error.error?.error?.includes('debe ser creada por un administrador')) {
            this.errorMsg = 'Tu cuenta debe ser creada por un administrador antes de poder acceder. Contacta al administrador para solicitar acceso.';
          } else if (error.error?.error?.includes('desactivada')) {
            this.errorMsg = 'Tu cuenta ha sido desactivada. Contacta al administrador para más información.';
          } else {
            this.errorMsg = error.error?.error || 'No tienes autorización para acceder a esta aplicación';
          }
        } else if (error.message?.includes('popups')) {
          this.errorMsg = 'Por favor, permite los popups para iniciar sesión con Microsoft';
        } else if (error.message?.includes('cancelada')) {
          this.errorMsg = 'Autenticación cancelada';
        } else {
          this.errorMsg = 'Error al iniciar sesión con Microsoft. Intenta nuevamente.';
        }
      }
    });
  }

}

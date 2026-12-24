import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChildren } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { EmpresaSesion, EmpresaSesionService } from '../../../core/services/empresa-sesion.service';
import { ColorEmpresa, colorEmpresa, siglaEmpresa } from '../../../core/utils/empresa-color';
import { AuthService } from '../auth.service';

/** A partir de cuántas empresas se muestra el buscador. */
const MINIMO_PARA_BUSCAR = 7;

/** Paso posterior al login cuando el usuario tiene acceso a más de una empresa. */
@Component({
  selector: 'app-seleccion-empresa',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './seleccion-empresa.component.html',
  styleUrls: ['./seleccion-empresa.component.css'],
})
export class SeleccionEmpresaComponent implements OnInit {
  private readonly sesion = inject(EmpresaSesionService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly botones = viewChildren<ElementRef<HTMLButtonElement>>('opcion');

  readonly empresas = this.sesion.empresas;
  readonly cargando = signal(false);
  readonly enviando = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly nombre = signal('');
  readonly correo = signal('');

  readonly conBuscador = computed(() => this.empresas().length >= MINIMO_PARA_BUSCAR);

  /** Disponibles primero (la habitual arriba); las que están en mantenimiento al final. */
  readonly visibles = computed<EmpresaSesion[]>(() => {
    const t = this.busqueda().trim().toLowerCase();
    return [...this.empresas()]
      .filter(e => t === '' || e.nombre.toLowerCase().includes(t) || e.prefijo.toLowerCase().includes(t))
      .sort((a, b) =>
        Number(b.disponible) - Number(a.disponible)
        || Number(b.predeterminada) - Number(a.predeterminada)
        || a.nombre.localeCompare(b.nombre, 'es'));
  });

  private returnUrl = '/dashboard';

  ngOnInit(): void {
    const r = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard';
    this.returnUrl = r.startsWith('/') && !r.startsWith('/seleccionar-empresa') ? r : '/dashboard';
    const usuario = this.auth.currentUser as { name?: string; email?: string } | null;
    this.nombre.set((usuario?.name ?? '').split(' ')[0] ?? '');
    this.correo.set(usuario?.email ?? '');
    if (this.empresas().length === 0) {
      this.cargando.set(true);
      this.sesion.refrescar().subscribe({
        next: () => this.cargando.set(false),
        error: () => {
          this.cargando.set(false);
          this.error.set('No se pudieron cargar tus empresas. Vuelve a iniciar sesión.');
        },
      });
    }
  }

  color(e: EmpresaSesion): ColorEmpresa {
    return colorEmpresa(e.id);
  }

  sigla(e: EmpresaSesion): string {
    return siglaEmpresa(e.prefijo, e.nombre);
  }

  elegir(e: EmpresaSesion): void {
    if (!e.disponible || this.enviando() !== null) return;
    this.enviando.set(e.id);
    this.error.set(null);
    this.sesion.cambiar(e.id, this.returnUrl).subscribe({
      error: (err: HttpErrorResponse) => {
        this.enviando.set(null);
        this.error.set(err.error?.message ?? 'No se pudo entrar a la empresa. Intenta de nuevo.');
      },
    });
  }

  /** Flechas arriba y abajo recorren la lista; Inicio y Fin van a los extremos. */
  mover(evento: KeyboardEvent, indice: number): void {
    const lista = this.botones().map(b => b.nativeElement);
    const destino = evento.key === 'ArrowDown' ? indice + 1
      : evento.key === 'ArrowUp' ? indice - 1
      : evento.key === 'Home' ? 0
      : evento.key === 'End' ? lista.length - 1
      : null;
    if (destino === null || lista.length === 0) return;
    evento.preventDefault();
    lista[(destino + lista.length) % lista.length].focus();
  }

  buscar(valor: string): void {
    this.busqueda.set(valor);
  }

  salir(): void {
    this.sesion.limpiar();
    this.auth.logout();
  }
}

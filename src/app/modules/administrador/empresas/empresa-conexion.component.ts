import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { EmpresaDetalle, EstadoConexion, GuardarConexion, ResultadoPrueba } from '../administrador.models';

@Component({
  selector: 'app-empresa-conexion',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresa-conexion.component.html',
  styleUrls: ['../administrador.shared.css'],
})
export class EmpresaConexionComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly detalle = input.required<EmpresaDetalle>();
  readonly lectura = input(false);
  readonly guardado = output<EmpresaDetalle>();

  readonly guardando = signal(false);
  readonly probando = signal(false);
  readonly prueba = signal<ResultadoPrueba | null>(null);
  readonly errorServidor = signal<string | null>(null);

  readonly estados: { valor: EstadoConexion; texto: string }[] = [
    { valor: 'mantenimiento', texto: 'Mantenimiento (no recibe usuarios)' },
    { valor: 'activa', texto: 'Activa' },
    { valor: 'inactiva', texto: 'Inactiva' },
  ];

  readonly form = this.fb.group({
    host: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9._-]+$/)]],
    puerto: [3306, [Validators.required, Validators.min(1), Validators.max(65535)]],
    base_datos: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]+$/)]],
    usuario: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_.@-]+$/)]],
    password: [''],
    estado: ['mantenimiento' as EstadoConexion, Validators.required],
  });

  private ultimaEmpresa: number | null = null;

  constructor() {
    effect(() => (this.lectura() ? this.form.disable({ emitEvent: false }) : this.form.enable({ emitEvent: false })));
    effect(() => {
      const d = this.detalle();
      const cambioEmpresa = d.empresa.id !== this.ultimaEmpresa;
      this.ultimaEmpresa = d.empresa.id;
      if (cambioEmpresa) {
        this.prueba.set(null);
        this.errorServidor.set(null);
      }
      // No se pisan las ediciones en curso al refrescar el detalle de la misma empresa
      if (!cambioEmpresa && this.form.dirty) return;
      const c = d.conexion;
      this.form.reset({
        host: c?.host ?? '127.0.0.1',
        puerto: c?.puerto ?? 3306,
        base_datos: c?.base_datos ?? '',
        usuario: c?.usuario ?? '',
        password: '',
        estado: c?.estado ?? 'mantenimiento',
      });
    }, { allowSignalWrites: true });
  }

  invalido(campo: keyof GuardarConexion): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.dirty || c.touched);
  }

  guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;
    this.guardando.set(true);
    this.errorServidor.set(null);
    const v = this.form.getRawValue();
    const datos: GuardarConexion = { ...v, puerto: Number(v.puerto), password: v.password === '' ? undefined : v.password };
    this.api.guardarConexion(this.detalle().empresa.id, datos).subscribe({
      next: d => {
        this.guardando.set(false);
        this.form.markAsPristine();
        this.toast.add({ severity: 'success', summary: 'Conexión guardada', detail: 'La contraseña queda cifrada y no se vuelve a mostrar.' });
        this.guardado.emit(d);
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        this.errorServidor.set(this.mensaje(e));
      },
    });
  }

  probar(): void {
    if (this.probando() || !this.detalle().conexion) return;
    this.probando.set(true);
    this.prueba.set(null);
    this.api.probarConexion(this.detalle().empresa.id).subscribe({
      next: r => {
        this.probando.set(false);
        this.prueba.set(r);
        // Recarga el detalle para mostrar la fecha de la última verificación
        this.api.empresa(this.detalle().empresa.id).subscribe(d => this.guardado.emit(d));
      },
      error: (e: HttpErrorResponse) => { this.probando.set(false); this.errorServidor.set(this.mensaje(e)); },
    });
  }

  private mensaje(e: HttpErrorResponse): string {
    const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
    return primero ?? e.error?.message ?? 'No se pudo completar la operación.';
  }
}
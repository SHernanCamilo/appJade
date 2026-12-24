import { ChangeDetectionStrategy, Component, inject, model, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DialogModule } from 'primeng/dialog';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { NuevaEmpresa } from '../administrador.models';

@Component({
  selector: 'app-nueva-empresa-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, DialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nueva-empresa-dialog.component.html',
  styleUrls: ['../administrador.shared.css'],
})
export class NuevaEmpresaDialogComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly visible = model(false);
  readonly creada = output<number>();
  readonly guardando = signal(false);
  readonly errorServidor = signal<string | null>(null);

  readonly form = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(50)]],
    prefijo: ['', [Validators.required, Validators.maxLength(5), Validators.pattern(/^[A-Za-z0-9]+$/)]],
    nit: ['', [Validators.required, Validators.pattern(/^\d{5,15}$/)]],
    rep_legal: ['', [Validators.required, Validators.maxLength(50)]],
    cc_rep_legal: [null as number | null, [Validators.required, Validators.min(1)]],
    direccion: ['', [Validators.required, Validators.maxLength(50)]],
    telefono: ['', [Validators.required, Validators.pattern(/^\d{5,15}$/)]],
  });

  invalido(campo: keyof NuevaEmpresa): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.dirty || c.touched);
  }

  cerrar(): void {
    this.visible.set(false);
    this.form.reset();
    this.errorServidor.set(null);
  }

  guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;
    this.guardando.set(true);
    this.errorServidor.set(null);
    const v = this.form.getRawValue();
    const datos: NuevaEmpresa = { ...v, cc_rep_legal: Number(v.cc_rep_legal) };
    this.api.crearEmpresa(datos).subscribe({
      next: d => {
        this.guardando.set(false);
        this.toast.add({ severity: 'success', summary: 'Empresa creada', detail: `${d.empresa.nombre} quedó registrada. Falta configurar su base de datos.` });
        this.creada.emit(d.empresa.id);
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
        this.errorServidor.set(primero ?? e.error?.message ?? 'No se pudo crear la empresa.');
      },
    });
  }
}
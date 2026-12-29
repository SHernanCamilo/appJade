import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { SlicePipe } from '@angular/common';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { DominioEmpresa, GuardarDominio } from '../administrador.models';

const PATRON_DOMINIO = /^@?[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const PATRON_TENANT = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})?$/;

/**
 * Dominios de correo de la empresa. Habilitan el inicio de sesión con Microsoft y la actualización
 * desde Excel (OData). Es el único lugar donde se administran.
 */
@Component({
  selector: 'app-empresa-dominios',
  standalone: true,
  imports: [ReactiveFormsModule, SlicePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresa-dominios.component.html',
  styleUrls: ['../administrador.shared.css', './empresa-dominios.component.css'],
})
export class EmpresaDominiosComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly empresaId = input.required<number>();
  readonly lectura = input(false);

  readonly dominios = signal<DominioEmpresa[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  /** null: cerrado · 0: nuevo · id: editando */
  readonly editando = signal<number | null>(null);
  readonly borrando = signal<number | null>(null);

  readonly form = this.fb.group({
    dominio: ['', [Validators.required, Validators.pattern(PATRON_DOMINIO)]],
    tenant_id: ['', [Validators.pattern(PATRON_TENANT)]],
    tenant_nombre: [''],
    descripcion: [''],
    activo: [true],
    permite_login: [true],
    permite_odata: [true],
  });

  constructor() {
    effect(() => this.cargar(this.empresaId()), { allowSignalWrites: true });
  }

  cargar(id: number): void {
    this.cargando.set(true);
    this.editando.set(null);
    this.api.dominiosEmpresa(id).subscribe({
      next: l => { if (id === this.empresaId()) { this.dominios.set(l); this.cargando.set(false); } },
      error: (e: HttpErrorResponse) => { this.cargando.set(false); this.error.set(this.mensaje(e)); },
    });
  }

  nuevo(): void {
    this.error.set(null);
    this.form.reset({ dominio: '', tenant_id: '', tenant_nombre: '', descripcion: '', activo: true, permite_login: true, permite_odata: true });
    this.editando.set(0);
  }

  editar(d: DominioEmpresa): void {
    this.error.set(null);
    this.form.reset({
      dominio: d.dominio, tenant_id: d.tenant_id ?? '', tenant_nombre: d.tenant_nombre ?? '', descripcion: d.descripcion ?? '',
      activo: d.activo, permite_login: d.permite_login, permite_odata: d.permite_odata,
    });
    this.editando.set(d.id);
  }

  cancelar(): void {
    this.editando.set(null);
  }

  invalido(campo: keyof GuardarDominio): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.dirty || c.touched);
  }

  guardar(): void {
    this.form.markAllAsTouched();
    const id = this.editando();
    if (id === null || this.form.invalid || this.guardando()) return;
    const v = this.form.getRawValue();
    const datos: GuardarDominio = {
      dominio: v.dominio.trim().replace(/^@/, '').toLowerCase(),
      tenant_id: v.tenant_id.trim() || null,
      tenant_nombre: v.tenant_nombre.trim() || null,
      descripcion: v.descripcion.trim() || null,
      activo: v.activo, permite_login: v.permite_login, permite_odata: v.permite_odata,
    };
    this.guardando.set(true);
    this.error.set(null);
    this.api.guardarDominio(this.empresaId(), id === 0 ? null : id, datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.toast.add({ severity: 'success', summary: id === 0 ? 'Dominio agregado' : 'Dominio actualizado', detail: `@${datos.dominio}` });
        this.cargar(this.empresaId());
      },
      error: (e: HttpErrorResponse) => { this.guardando.set(false); this.error.set(this.mensaje(e)); },
    });
  }

  alternar(d: DominioEmpresa): void {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.api.guardarDominio(this.empresaId(), d.id, { ...d, activo: !d.activo }).subscribe({
      next: () => { this.guardando.set(false); this.cargar(this.empresaId()); },
      error: (e: HttpErrorResponse) => { this.guardando.set(false); this.error.set(this.mensaje(e)); },
    });
  }

  eliminar(d: DominioEmpresa): void {
    if (this.borrando() !== d.id) {
      this.borrando.set(d.id);
      return;
    }
    this.api.eliminarDominio(this.empresaId(), d.id).subscribe({
      next: () => {
        this.borrando.set(null);
        this.toast.add({ severity: 'success', summary: 'Dominio quitado', detail: `@${d.dominio} ya no permite entrar.` });
        this.cargar(this.empresaId());
      },
      error: (e: HttpErrorResponse) => { this.borrando.set(null); this.error.set(this.mensaje(e)); },
    });
  }

  private mensaje(e: HttpErrorResponse): string {
    const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
    return primero ?? e.error?.message ?? 'No se pudo completar la operación.';
  }
}

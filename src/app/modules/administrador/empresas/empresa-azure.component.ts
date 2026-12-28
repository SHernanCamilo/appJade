import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { AzureApp, EmpresaDetalle, GuardarAzure, PropositoAzure } from '../administrador.models';

interface InfoProposito {
  clave: PropositoAzure;
  titulo: string;
  descripcion: string;
  icono: string;
}

@Component({
  selector: 'app-empresa-azure',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empresa-azure.component.html',
  styleUrls: ['../administrador.shared.css', './empresa-azure.component.css'],
})
export class EmpresaAzureComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly detalle = input.required<EmpresaDetalle>();
  readonly lectura = input(false);
  readonly guardado = output<EmpresaDetalle>();

  readonly propositos: InfoProposito[] = [
    { clave: 'login', titulo: 'Inicio de sesión', descripcion: 'Aplicación con la que los usuarios entran con su cuenta Microsoft.', icono: 'bi-box-arrow-in-right' },
    { clave: 'tenant_sync', titulo: 'Sincronización de usuarios', descripcion: 'Lee usuarios y grupos del tenant (Microsoft Graph).', icono: 'bi-arrow-repeat' },
    { clave: 'correo', titulo: 'Correo saliente', descripcion: 'Envío de notificaciones con Microsoft Graph.', icono: 'bi-envelope' },
    { clave: 'almacenamiento', titulo: 'Almacenamiento', descripcion: 'Archivos en SharePoint o OneDrive.', icono: 'bi-cloud' },
  ];

  readonly editando = signal<PropositoAzure | null>(null);
  readonly guardando = signal(false);
  readonly errorServidor = signal<string | null>(null);

  readonly apps = computed(() => {
    const mapa = new Map<PropositoAzure, AzureApp>(this.detalle().azure_apps.map(a => [a.proposito, a]));
    return this.propositos.map(p => ({ info: p, app: mapa.get(p.clave) ?? null }));
  });

  readonly form = this.fb.group({
    tenant_id: ['', [Validators.pattern(/^[A-Za-z0-9._-]*$/)]],
    client_id: ['', [Validators.pattern(/^[A-Za-z0-9._-]*$/)]],
    client_secret: [''],
    redirect_uri: ['', [Validators.pattern(/^(https?:\/\/\S+)?$/)]],
    activo: [true],
  });

  // Copiar la aplicación de otra empresa
  readonly origenes = signal<{ id: number; nombre: string }[]>([]);
  readonly origen = signal<number | null>(null);
  readonly cargandoOrigenes = signal(false);
  readonly copiando = signal(false);

  elegirOrigen(valor: string): void {
    this.origen.set(valor ? Number(valor) : null);
  }

  copiar(): void {
    const p = this.editando();
    const desde = this.origen();
    if (!p || !desde || this.copiando()) return;
    const nombre = this.origenes().find(o => o.id === desde)?.nombre ?? 'la otra empresa';
    this.copiando.set(true);
    this.errorServidor.set(null);
    this.api.copiarAzure(this.detalle().empresa.id, p, desde).subscribe({
      next: d => {
        this.copiando.set(false);
        this.editando.set(null);
        this.toast.add({ severity: 'success', summary: 'Aplicación copiada', detail: `Se copió la configuración de ${nombre}, con su secreto cifrado.` });
        this.guardado.emit(d);
      },
      error: (e: HttpErrorResponse) => {
        this.copiando.set(false);
        this.errorServidor.set(e.error?.message ?? 'No se pudo copiar la aplicación.');
      },
    });
  }

  private cargarOrigenes(p: PropositoAzure): void {
    this.origenes.set([]);
    this.origen.set(null);
    this.cargandoOrigenes.set(true);
    this.api.origenesAzure(this.detalle().empresa.id, p).subscribe({
      next: lista => {
        if (this.editando() !== p) return;
        this.cargandoOrigenes.set(false);
        this.origenes.set(lista);
      },
      error: () => this.cargandoOrigenes.set(false),
    });
  }

  editar(p: PropositoAzure, app: AzureApp | null): void {
    this.errorServidor.set(null);
    this.cargarOrigenes(p);
    this.form.reset({
      tenant_id: app?.tenant_id ?? '',
      client_id: app?.client_id ?? '',
      client_secret: '',
      redirect_uri: app?.redirect_uri ?? '',
      activo: app?.activo ?? true,
    });
    this.editando.set(p);
  }

  cancelar(): void {
    this.editando.set(null);
  }

  guardar(): void {
    const p = this.editando();
    this.form.markAllAsTouched();
    if (!p || this.form.invalid || this.guardando()) return;
    this.guardando.set(true);
    this.errorServidor.set(null);
    const v = this.form.getRawValue();
    const datos: GuardarAzure = {
      tenant_id: v.tenant_id || null,
      client_id: v.client_id || null,
      client_secret: v.client_secret === '' ? undefined : v.client_secret,
      redirect_uri: v.redirect_uri || null,
      activo: v.activo,
    };
    this.api.guardarAzure(this.detalle().empresa.id, p, datos).subscribe({
      next: d => {
        this.guardando.set(false);
        this.editando.set(null);
        this.toast.add({ severity: 'success', summary: 'Aplicación guardada', detail: 'El secreto queda cifrado y no se vuelve a mostrar.' });
        this.guardado.emit(d);
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
        this.errorServidor.set(primero ?? e.error?.message ?? 'No se pudo guardar.');
      },
    });
  }
}
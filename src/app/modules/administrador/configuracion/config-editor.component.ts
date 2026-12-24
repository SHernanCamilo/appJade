import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { AdministradorService } from '../administrador.service';
import { ConfiguracionItem, GuardarConfiguracion } from '../administrador.models';

interface Grupo {
  nombre: string;
  items: ConfiguracionItem[];
}

const PATRON_SECRETO = /(pass|secret|token|key|clave|credential|pwd|sas|cert)/i;

/** Editor de parámetros de configuración (global o de una empresa). Los valores cifrados nunca se muestran. */
@Component({
  selector: 'app-config-editor',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './config-editor.component.html',
  styleUrls: ['../administrador.shared.css', './config-editor.component.css'],
})
export class ConfigEditorComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly api = inject(AdministradorService);
  private readonly toast = inject(MessageService);

  readonly empresaId = input<number | null>(null);
  readonly items = input.required<ConfiguracionItem[]>();
  readonly lectura = input(false);
  readonly guardado = output<void>();

  readonly abierto = signal(false);
  readonly editandoExistente = signal<ConfiguracionItem | null>(null);
  readonly guardando = signal(false);
  readonly errorServidor = signal<string | null>(null);

  readonly grupos = computed<Grupo[]>(() => {
    const mapa = new Map<string, ConfiguracionItem[]>();
    for (const i of this.items()) {
      mapa.set(i.grupo, [...(mapa.get(i.grupo) ?? []), i]);
    }
    return [...mapa.entries()].map(([nombre, items]) => ({ nombre, items }));
  });

  readonly form = this.fb.group({
    grupo: ['', [Validators.required, Validators.maxLength(60), Validators.pattern(/^[A-Za-z0-9_.-]+$/)]],
    clave: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/^[A-Za-z0-9_.-]+$/)]],
    valor: [''],
    cifrado: [false],
  });

  nuevo(): void {
    this.editandoExistente.set(null);
    this.form.reset({ grupo: '', clave: '', valor: '', cifrado: true });
    this.form.controls.grupo.enable();
    this.form.controls.clave.enable();
    this.errorServidor.set(null);
    this.abierto.set(true);
  }

  editar(i: ConfiguracionItem): void {
    this.editandoExistente.set(i);
    this.form.reset({ grupo: i.grupo, clave: i.clave, valor: i.cifrado ? '' : (i.valor ?? ''), cifrado: i.cifrado });
    this.form.controls.grupo.disable();
    this.form.controls.clave.disable();
    this.errorServidor.set(null);
    this.abierto.set(true);
  }

  cerrar(): void {
    this.abierto.set(false);
  }

  /** Al escribir una clave de aspecto secreto se sugiere cifrar el valor. */
  sugerirCifrado(): void {
    if (!this.editandoExistente() && PATRON_SECRETO.test(this.form.controls.clave.value)) {
      this.form.controls.cifrado.setValue(true);
    }
  }

  guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;
    const v = this.form.getRawValue();
    const existente = this.editandoExistente();
    if (existente?.cifrado && v.valor === '') {
      this.errorServidor.set('Escriba el nuevo valor. Los valores cifrados no se muestran ni se pueden dejar vacíos.');
      return;
    }
    this.guardando.set(true);
    this.errorServidor.set(null);
    const datos: GuardarConfiguracion = {
      empresa_id: this.empresaId(), grupo: v.grupo, clave: v.clave, valor: v.valor === '' ? null : v.valor, cifrado: v.cifrado,
    };
    this.api.guardarConfiguracion(datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.abierto.set(false);
        this.toast.add({ severity: 'success', summary: 'Parámetro guardado', detail: `${v.grupo}.${v.clave}` });
        this.guardado.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        const primero = e.error?.errors ? Object.values<string[]>(e.error.errors)[0]?.[0] : null;
        this.errorServidor.set(primero ?? e.error?.message ?? 'No se pudo guardar.');
      },
    });
  }
}
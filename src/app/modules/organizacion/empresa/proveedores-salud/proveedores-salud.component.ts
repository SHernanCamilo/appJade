import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService, MessageService } from 'primeng/api';
import {
  ColombiaGeografiaService,
  LugarGeo
} from '../../../inteligenciaNegocios/formularios/trasladoAsistencial/services/colombia-geografia.service';
import { ProveedorSalud, ProveedorSaludService } from './proveedor-salud.service';

@Component({
  selector: 'app-proveedores-salud',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    TableModule,
    ButtonModule,
    InputTextModule,
    DropdownModule,
    DialogModule,
    ToastModule,
    ConfirmDialogModule
  ],
  providers: [MessageService, ConfirmationService],
  templateUrl: './proveedores-salud.component.html',
  styleUrls: ['./proveedores-salud.component.css']
})
export class ProveedoresSaludComponent implements OnInit {
  proveedores: ProveedorSalud[] = [];
  departamentos: LugarGeo[] = [];
  municipios: LugarGeo[] = [];
  departamentosFiltro: { label: string; value: string }[] = [];
  municipiosFiltro: { label: string; value: string }[] = [];

  filtroTexto = '';
  filtroDepartamento = '';
  filtroMunicipio = '';

  form: FormGroup;
  dialogoVisible = false;
  editando: ProveedorSalud | null = null;
  cargando = false;
  guardando = false;
  cargandoMunicipios = false;
  private departamentoActual = '';

  constructor(
    private fb: FormBuilder,
    private servicio: ProveedorSaludService,
    private geografia: ColombiaGeografiaService,
    private mensajes: MessageService,
    private confirmacion: ConfirmationService
  ) {
    this.form = this.fb.group({
      codigo_reps: ['', [Validators.required, Validators.maxLength(40)]],
      nombre: ['', [Validators.required, Validators.maxLength(255)]],
      departamento: ['', Validators.required],
      municipio: ['', Validators.required]
    });
    this.form.get('departamento')?.valueChanges.subscribe(nombre => {
      const seleccionado = (nombre || '').toString();
      if (seleccionado === this.departamentoActual) {
        return;
      }
      this.departamentoActual = seleccionado;
      this.form.patchValue({ municipio: '' }, { emitEvent: false });
      this.municipios = [];
      const depto = this.departamentos.find(item => item.name === seleccionado);
      if (depto) {
        void this.cargarMunicipios(depto.id);
      }
    });
  }

  ngOnInit(): void {
    this.cargar();
    this.geografia.listarDepartamentos()
      .then(lista => { this.departamentos = lista; })
      .catch(() => this.avisar('No se pudo cargar la lista de departamentos', 'error'));
  }

  cargar(): void {
    this.cargando = true;
    this.servicio.listar({
      q: this.filtroTexto.trim(),
      departamento: this.filtroDepartamento,
      municipio: this.filtroMunicipio
    }).subscribe({
      next: lista => {
        this.proveedores = lista;
        this.armarFiltros(lista);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.avisar('No se pudieron cargar los proveedores de salud', 'error');
      }
    });
  }

  nuevo(): void {
    this.editando = null;
    this.municipios = [];
    this.departamentoActual = '';
    this.form.reset({ codigo_reps: '', nombre: '', departamento: '', municipio: '' });
    this.dialogoVisible = true;
  }

  editar(proveedor: ProveedorSalud): void {
    this.editando = proveedor;
    this.departamentoActual = proveedor.departamento;
    this.form.reset({
      codigo_reps: proveedor.codigo_reps,
      nombre: proveedor.nombre,
      departamento: proveedor.departamento,
      municipio: proveedor.municipio
    });
    this.dialogoVisible = true;
    const depto = this.departamentos.find(item => item.name === proveedor.departamento);
    if (depto) {
      void this.cargarMunicipios(depto.id, proveedor.municipio);
    }
  }

  guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const datos = this.form.getRawValue();
    this.guardando = true;
    const peticion = this.editando
      ? this.servicio.actualizar(this.editando.id, datos)
      : this.servicio.crear(datos);

    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.dialogoVisible = false;
        this.avisar(this.editando ? 'Proveedor actualizado' : 'Proveedor creado', 'success');
        this.cargar();
      },
      error: (err) => {
        this.guardando = false;
        const mensaje = err?.error?.message
          || err?.error?.errors?.codigo_reps?.[0]
          || 'No se pudo guardar el proveedor';
        this.avisar(mensaje, 'error');
      }
    });
  }

  confirmarEliminar(proveedor: ProveedorSalud): void {
    this.confirmacion.confirm({
      message: `¿Eliminar a ${proveedor.nombre} (${proveedor.codigo_reps})?`,
      header: 'Eliminar proveedor',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.servicio.eliminar(proveedor.id).subscribe({
          next: () => {
            this.avisar('Proveedor eliminado', 'success');
            this.cargar();
          },
          error: () => this.avisar('No se pudo eliminar el proveedor', 'error')
        });
      }
    });
  }

  limpiarFiltros(): void {
    this.filtroTexto = '';
    this.filtroDepartamento = '';
    this.filtroMunicipio = '';
    this.cargar();
  }

  private async cargarMunicipios(departmentId: number, conservar?: string): Promise<void> {
    this.cargandoMunicipios = true;
    try {
      this.municipios = await this.geografia.listarMunicipios(departmentId);
      if (conservar && !this.municipios.some(item => item.name === conservar)) {
        this.municipios = [{ id: 0, name: conservar }, ...this.municipios];
      }
    } catch {
      this.avisar('No se pudieron cargar los municipios', 'error');
    } finally {
      this.cargandoMunicipios = false;
    }
  }

  private armarFiltros(lista: ProveedorSalud[]): void {
    if (this.filtroDepartamento || this.filtroMunicipio || this.filtroTexto.trim()) {
      return;
    }
    this.departamentosFiltro = this.unicos(lista.map(item => item.departamento));
    this.municipiosFiltro = this.unicos(lista.map(item => item.municipio));
  }

  private unicos(valores: string[]): { label: string; value: string }[] {
    return [...new Set(valores.filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map(valor => ({ label: valor, value: valor }));
  }

  private avisar(detail: string, severity: 'success' | 'error'): void {
    this.mensajes.add({
      severity,
      summary: severity === 'success' ? 'Listo' : 'Error',
      detail
    });
  }
}

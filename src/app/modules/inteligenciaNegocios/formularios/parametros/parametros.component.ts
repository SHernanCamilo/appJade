import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { DropdownModule } from 'primeng/dropdown';
import { TableModule } from 'primeng/table';
import { InputSwitchModule } from 'primeng/inputswitch';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { PermissionService } from '../../../../core/services/permission.service';

import {
  FORMULARIOS_PARAMETRIZABLES,
  formularioPorCodigo
} from './catalogs/formularios-parametrizables.catalog';
import {
  CampoParametroRow,
  FormularioParametrizable,
  OpcionCatalogoCampo,
  esCampoCatalogo,
  mergeCamposCatalogo,
  toCamposPayload
} from './models/form-parametros.model';
import { FormParametrosService } from './services/form-parametros.service';
import { ProveedorSalud, ProveedorSaludService } from '../../../organizacion/empresa/proveedores-salud/proveedor-salud.service';

@Component({
  selector: 'app-formularios-parametros',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ToastModule,
    DropdownModule,
    TableModule,
    InputSwitchModule,
    InputTextModule,
    TagModule,
    TooltipModule,
    HasPermissionDirective
  ],
  providers: [MessageService],
  templateUrl: './parametros.component.html',
  styleUrl: './parametros.component.css'
})
export class FormulariosParametrosComponent implements OnInit {
  readonly formularios = FORMULARIOS_PARAMETRIZABLES.filter(f => f.parametrizable);
  readonly formularioOptions = this.formularios.map(f => ({
    label: f.titulo,
    value: f.codigo
  }));

  codigoSeleccionado: string | null = null;
  formulario: FormularioParametrizable | null = null;
  campos: CampoParametroRow[] = [];
  filtro = '';
  isLoading = false;
  isSaving = false;
  ipsMaestro: ProveedorSalud[] = [];
  ipsFiltradas: ProveedorSalud[] = [];
  filtroIps = '';
  ipsCargando = false;
  ipsError = false;

  constructor(
    private readonly parametrosService: FormParametrosService,
    private readonly proveedoresSalud: ProveedorSaludService,
    private readonly messageService: MessageService,
    private readonly permisos: PermissionService
  ) {}

  ngOnInit(): void {
    this.cargarIpsMaestro();
    if (this.formularios.length === 1) {
      void this.seleccionarFormulario(this.formularios[0].codigo);
    }
  }

  get camposVisibles(): CampoParametroRow[] {
    const q = this.filtro.trim().toLowerCase();
    if (!q) {
      return this.campos;
    }
    return this.campos.filter(c =>
      c.label.toLowerCase().includes(q) ||
      c.seccion.toLowerCase().includes(q) ||
      c.key.toLowerCase().includes(q)
    );
  }

  get totalVisibles(): number {
    return this.campos.filter(c => c.visible).length;
  }

  get totalRequeridos(): number {
    return this.campos.filter(c => c.visible && c.requerido).length;
  }

  async onFormularioChange(codigo: string | null): Promise<void> {
    await this.seleccionarFormulario(codigo);
  }

  onVisibleChange(row: CampoParametroRow): void {
    if (!row.visible) {
      row.requerido = false;
    }
  }

  onRequeridoChange(row: CampoParametroRow): void {
    if (row.requerido) {
      row.visible = true;
    }
  }

  esCatalogo(row: CampoParametroRow): boolean {
    return esCampoCatalogo(row.key);
  }

  agregarOpcion(row: CampoParametroRow): void {
    row.opciones = [...(row.opciones ?? []), { codigo: '', descripcion: '' }];
  }

  quitarOpcion(row: CampoParametroRow, index: number): void {
    row.opciones = (row.opciones ?? []).filter((_, i) => i !== index);
  }

  etiquetaCatalogo(row: CampoParametroRow): string {
    if (row.key === 'medicamentos') {
      return 'Códigos CUM / IUM y nombre del medicamento';
    }
    if (row.key === 'destino1Reps') {
      return 'IPS del maestro de proveedores de salud';
    }
    if (row.key === 'parentesco') {
      return 'Lista de parentesco que se muestra en el formulario';
    }
    if (row.key === 'cupsTraslado') {
      return 'CUPS de traslado. Si deja uno solo, el formulario lo completa';
    }
    return 'Códigos CUPS y descripción del procedimiento';
  }

  async guardar(): Promise<void> {
    if (!this.codigoSeleccionado || this.isSaving) {
      return;
    }
    if (!this.puedeEditarParametros()) {
      return;
    }

    this.isSaving = true;
    try {
      await firstValueFrom(
        this.parametrosService.guardar(this.codigoSeleccionado, toCamposPayload(this.campos))
      );
      this.messageService.add({
        severity: 'success',
        summary: 'Parámetros guardados',
        detail: 'La configuración de campos quedó registrada.',
        life: 4000
      });
    } catch (err) {
      const httpErr = err as { error?: { message?: string } };
      this.messageService.add({
        severity: 'error',
        summary: 'No se pudo guardar',
        detail: httpErr?.error?.message || 'Ocurrió un error al guardar los parámetros.',
        life: 6000
      });
    } finally {
      this.isSaving = false;
    }
  }

  restaurarDefecto(): void {
    if (!this.formulario || !this.puedeEditarParametros()) {
      return;
    }
    this.campos = mergeCamposCatalogo(this.formulario.campos, null);
    this.messageService.add({
      severity: 'info',
      summary: 'Valores por defecto',
      detail: 'Se restauró la configuración original. Guarde para aplicarla.',
      life: 4000
    });
  }

  private puedeEditarParametros(): boolean {
    if (this.permisos.hasPermission('bi-form-traslado-parametros')) {
      return true;
    }
    this.messageService.add({
      severity: 'error',
      summary: 'Acceso denegado',
      detail: 'No tiene permiso para modificar los parámetros.',
      life: 5000
    });
    return false;
  }

  ipsSeleccionada(row: CampoParametroRow, ip: ProveedorSalud): boolean {
    return (row.opciones ?? []).some(op => op.codigo === ip.codigo_reps);
  }

  cantidadIpsSeleccionadas(row: CampoParametroRow): number {
    const codigos = new Set(this.ipsMaestro.map(ip => ip.codigo_reps));
    return (row.opciones ?? []).filter(op => codigos.has(op.codigo)).length;
  }

  todasIpsSeleccionadas(row: CampoParametroRow): boolean {
    return this.ipsMaestro.length > 0 && this.ipsMaestro.every(ip => this.ipsSeleccionada(row, ip));
  }

  seleccionarTodasIps(row: CampoParametroRow, todas: boolean): void {
    const codigos = new Set(this.ipsMaestro.map(ip => ip.codigo_reps));
    const extras = (row.opciones ?? []).filter(op => !codigos.has(op.codigo));
    row.opciones = todas
      ? [...this.ipsMaestro.map(ip => this.opcionDesdeIps(ip)), ...extras]
      : extras;
  }

  toggleIps(row: CampoParametroRow, ip: ProveedorSalud, marcado: boolean): void {
    const actuales = row.opciones ?? [];
    if (marcado) {
      if (!this.ipsSeleccionada(row, ip)) {
        row.opciones = [...actuales, this.opcionDesdeIps(ip)];
      }
      return;
    }
    row.opciones = actuales.filter(op => op.codigo !== ip.codigo_reps);
  }

  filtrarIpsMaestro(): void {
    const q = this.normalizarTexto(this.filtroIps);
    this.ipsFiltradas = !q
      ? this.ipsMaestro
      : this.ipsMaestro.filter(ip =>
        this.normalizarTexto(`${ip.codigo_reps} ${ip.nombre} ${ip.departamento} ${ip.municipio}`).includes(q)
      );
  }

  marcadoDe(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  private cargarIpsMaestro(): void {
    this.ipsCargando = true;
    this.ipsError = false;
    this.proveedoresSalud.listar().subscribe({
      next: lista => {
        this.ipsMaestro = lista;
        this.filtrarIpsMaestro();
        this.ipsCargando = false;
      },
      error: () => {
        this.ipsMaestro = [];
        this.ipsFiltradas = [];
        this.ipsCargando = false;
        this.ipsError = true;
      }
    });
  }

  private opcionDesdeIps(ip: ProveedorSalud): OpcionCatalogoCampo {
    return {
      codigo: ip.codigo_reps,
      descripcion: ip.nombre,
      departamento: ip.departamento,
      municipio: ip.municipio
    };
  }

  private normalizarTexto(valor: string): string {
    return (valor ?? '')
      .trim()
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private async seleccionarFormulario(codigo: string | null): Promise<void> {
    this.codigoSeleccionado = codigo;
    this.filtro = '';
    const def = formularioPorCodigo(codigo ?? undefined);
    this.formulario = def ?? null;
    this.campos = [];

    if (!def) {
      return;
    }

    this.isLoading = true;
    try {
      const guardados = await firstValueFrom(this.parametrosService.obtener(def.codigo));
      this.campos = mergeCamposCatalogo(def.campos, guardados);
    } catch {
      this.campos = mergeCamposCatalogo(def.campos, null);
    } finally {
      this.isLoading = false;
    }
  }
}

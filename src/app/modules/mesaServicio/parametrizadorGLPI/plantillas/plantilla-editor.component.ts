import { Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { DropdownModule } from 'primeng/dropdown';
import { InputSwitchModule } from 'primeng/inputswitch';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { SkeletonModule } from 'primeng/skeleton';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService, MessageService } from 'primeng/api';

import { GlpiPlantillaService } from '../services/glpi-plantilla.service';
import { GlpiCategoriaNodoComponent } from './categoria-nodo.component';
import { GlpiCategoriaAnsOpciones, GlpiCategoriaBusqueda } from './glpi-categoria.state';
import { esCargaExcel, GlpiExcelCarga, GLPI_EXCEL_MAX_BYTES, parseGlpiCategoriasExcel } from './glpi-plantilla-excel';
import {
  GLPI_PRIORIDADES,
  GLPI_UNIDADES,
  GlpiAnsOpcion,
  GlpiCategoriaNodo,
  GlpiPlantillaAns,
  GlpiPlantillaPayload,
  GlpiPrioridad
} from '../interfaces/glpi-plantilla.interface';

@Component({
  selector: 'app-glpi-plantilla-editor',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    DropdownModule,
    InputSwitchModule,
    ToastModule,
    TooltipModule,
    SkeletonModule,
    ConfirmDialogModule,
    GlpiCategoriaNodoComponent
  ],
  providers: [MessageService, ConfirmationService, GlpiCategoriaBusqueda, GlpiCategoriaAnsOpciones],
  templateUrl: './plantilla-editor.component.html',
  styleUrl: './plantilla-editor.component.css'
})
export class GlpiPlantillaEditorComponent implements OnInit {
  readonly prioridades = GLPI_PRIORIDADES;
  readonly unidades = GLPI_UNIDADES;
  readonly maxAns = 20;

  form: FormGroup;
  isEdit = false;
  plantillaId?: number;
  isLoading = false;
  isSaving = false;
  submitted = false;
  cargandoExcel = false;
  resumenExcel: GlpiExcelCarga | null = null;

  get busquedaCategoria(): string {
    return this.busquedaState.texto;
  }

  set busquedaCategoria(valor: string) {
    this.busquedaState.texto = valor;
  }

  get busquedaAns(): string {
    return this.busquedaState.ans;
  }

  set busquedaAns(valor: string) {
    this.busquedaState.ans = valor || '';
  }

  get opcionesFiltroAns(): GlpiAnsOpcion[] {
    return this.ansOpciones.opciones;
  }

  get hayFiltroCategoria(): boolean {
    return this.busquedaState.hayFiltro;
  }

  get coincidenciasCategoria(): number {
    if (!this.hayFiltroCategoria) {
      return 0;
    }
    return this.contarCoincidencias(this.categoriasPadre);
  }

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private plantillaService: GlpiPlantillaService,
    private messageService: MessageService,
    private confirmationService: ConfirmationService,
    private busquedaState: GlpiCategoriaBusqueda,
    private ansOpciones: GlpiCategoriaAnsOpciones,
    private destroyRef: DestroyRef
  ) {
    this.form = this.fb.group({
      codigo: ['', [Validators.required, Validators.maxLength(40)]],
      nombre: ['', [Validators.required, Validators.maxLength(150)]],
      descripcion: [''],
      id_empresa: [null],
      nombre_entidad: [''],
      grupo_tecnico: [''],
      sla_asignacion: [''],
      prefijo_regla: ['TIC'],
      estado: [true],
      ans: this.fb.array(this.buildAnsControls('TIC')),
      categoriasPadre: this.fb.array([])
    });

    this.refrescarOpcionesAns();
    this.ans.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refrescarOpcionesAns());
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.isEdit = true;
      this.plantillaId = Number(idParam);
      this.cargarPlantilla(this.plantillaId);
    }
  }

  get ans(): FormArray {
    return this.form.get('ans') as FormArray;
  }

  get categoriasPadre(): FormArray {
    return this.form.get('categoriasPadre') as FormArray;
  }

  etiquetaPrioridad(prioridad: string): string {
    return this.prioridades.find((p) => p.value === prioridad)?.label ?? prioridad;
  }

  agregarAns(): void {
    if (this.ans.length >= this.maxAns) {
      return;
    }
    const prefijo = String(this.form.get('prefijo_regla')?.value || 'TIC').trim().toUpperCase() || 'TIC';
    const group = this.buildAnsGroup('baja', prefijo);
    const nombre = this.nombreAnsLibre('nombre_regla', this.nombreBaseAns('baja', prefijo), this.ans.length);
    group.patchValue({ nombre_sla_solucion: nombre, nombre_regla: nombre });
    this.ans.push(group);
  }

  quitarAns(index: number): void {
    if (this.ans.length <= 1) {
      return;
    }
    this.ans.removeAt(index);
  }

  onPrioridadAnsChange(index: number): void {
    const fila = this.ans.at(index);
    const prioridad = fila.get('prioridad')?.value as GlpiPrioridad;
    const prefijo = String(this.form.get('prefijo_regla')?.value || 'TIC').trim().toUpperCase() || 'TIC';
    const meta = this.prioridades.find((p) => p.value === prioridad);
    if (!meta) {
      return;
    }
    const nombre = this.nombreBaseAns(prioridad, prefijo);
    const sla = String(fila.get('nombre_sla_solucion')?.value || '').trim();
    const regla = String(fila.get('nombre_regla')?.value || '').trim();
    // Solo autocompleta si el usuario aún no personalizó los nombres.
    if (!sla || this.esNombreAnsPorDefecto(sla, prefijo)) {
      fila.patchValue({
        nombre_sla_solucion: this.nombreAnsLibre('nombre_sla_solucion', nombre, index)
      });
    }
    if (!regla || this.esNombreAnsPorDefecto(regla, prefijo)) {
      fila.patchValue({
        nombre_regla: this.nombreAnsLibre('nombre_regla', nombre, index)
      });
    }
  }

  agregarPadre(): void {
    this.resumenExcel = null;
    this.categoriasPadre.push(this.buildNodoGroup());
  }

  abrirCargaExcel(input: HTMLInputElement): void {
    input.click();
  }

  onArchivoExcel(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    input.value = '';
    if (!archivo) {
      return;
    }

    const nombre = archivo.name.toLowerCase();
    if (!nombre.endsWith('.xlsx') || archivo.size <= 0 || archivo.size > GLPI_EXCEL_MAX_BYTES) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Archivo no válido',
        detail: 'Carga un Excel .xlsx de hasta 2 MB, con las columnas de categoría y prioridad.'
      });
      return;
    }

    if (this.categoriasPadre.length > 0) {
      this.confirmationService.confirm({
        header: 'Cargar categorías',
        message: 'El Excel reemplaza las categorías que ya están en la plantilla.',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Reemplazar',
        rejectLabel: 'Cancelar',
        accept: () => {
          void this.leerExcel(archivo);
        }
      });
      return;
    }

    void this.leerExcel(archivo);
  }

  private async leerExcel(archivo: File): Promise<void> {
    this.cargandoExcel = true;
    try {
      const resultado = await parseGlpiCategoriasExcel(await archivo.arrayBuffer());
      if (!esCargaExcel(resultado)) {
        this.messageService.add({
          severity: 'warn',
          summary: 'No se cargó el Excel',
          detail: resultado.mensaje,
          life: 8000
        });
        return;
      }

      this.cargarArbolCategorias(resultado.categorias);
      this.aplicarTiemposExcel(resultado.tiemposSolucion);
      this.resumenExcel = resultado;
      const area = resultado.departamento ? ` Área: ${resultado.departamento}.` : '';
      this.messageService.add({
        severity: 'success',
        summary: 'Categorías cargadas',
        detail: `La jerarquía más profunda llega a ${resultado.nivelesMaximos} niveles. Ejemplo: ${resultado.ejemploRuta}.${area}`,
        life: 9000
      });
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: 'No se pudo leer el Excel',
        detail: 'Revisa que el archivo sea la plantilla de categorías del área.'
      });
    } finally {
      this.cargandoExcel = false;
    }
  }

  quitarPadre(index: number): void {
    this.resumenExcel = null;
    this.categoriasPadre.removeAt(index);
  }

  guardar(): void {
    this.submitted = true;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.messageService.add({
        severity: 'warn',
        summary: 'Revisa el formulario',
        detail: 'Completa los campos obligatorios antes de guardar'
      });
      return;
    }

    this.asegurarNombresAnsUnicos();
    const payload = this.toPayload();
    this.isSaving = true;

    const request$ = this.isEdit && this.plantillaId
      ? this.plantillaService.actualizar(this.plantillaId, payload)
      : this.plantillaService.crear(payload);

    request$.subscribe({
      next: () => {
        this.isSaving = false;
        this.messageService.add({
          severity: 'success',
          summary: 'Guardado',
          detail: this.isEdit ? 'Plantilla actualizada' : 'Plantilla creada'
        });
        this.router.navigate(['/mesaServicio/parametrizadorGLPI/plantillas']);
      },
      error: (error) => {
        this.isSaving = false;
        const backendMessage = error?.error?.message
          || (error?.error?.errors ? Object.values(error.error.errors).flat().join(' ') : null);
        this.messageService.add({
          severity: 'error',
          summary: 'No se pudo guardar',
          detail: backendMessage || 'Revisa los datos e inténtalo de nuevo'
        });
      }
    });
  }

  cancelar(): void {
    this.router.navigate(['/mesaServicio/parametrizadorGLPI/plantillas']);
  }

  private cargarPlantilla(id: number): void {
    this.isLoading = true;
    this.plantillaService.obtener(id).subscribe({
      next: (plantilla) => {
        this.form.patchValue({
          codigo: plantilla.codigo,
          nombre: plantilla.nombre,
          descripcion: plantilla.descripcion ?? '',
          id_empresa: plantilla.id_empresa ?? null,
          nombre_entidad: plantilla.nombre_entidad ?? '',
          grupo_tecnico: plantilla.grupo_tecnico ?? '',
          sla_asignacion: plantilla.sla_asignacion ?? '',
          prefijo_regla: plantilla.prefijo_regla || 'TIC',
          estado: plantilla.estado !== false
        });

        this.patchAns(plantilla.ans || [], plantilla.prefijo_regla || 'TIC');
        this.cargarArbolCategorias(plantilla.categorias || []);
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'No se pudo cargar la plantilla'
        });
        this.cancelar();
      }
    });
  }

  private cargarArbolCategorias(categorias: GlpiCategoriaNodo[]): void {
    this.categoriasPadre.clear();
    categorias.forEach((nodo) => {
      this.categoriasPadre.push(this.buildNodoGroup(nodo));
    });
  }

  private aplicarTiemposExcel(tiempos: GlpiExcelCarga['tiemposSolucion'] | undefined): void {
    if (!tiempos) {
      return;
    }

    this.ans.controls.forEach((control) => {
      const prioridad = control.get('prioridad')?.value as GlpiPrioridad;
      const horas = tiempos[prioridad];
      if (!horas) {
        return;
      }
      const actual = control.get('tiempo_solucion')?.value;
      if (actual != null && actual !== '') {
        return;
      }
      control.patchValue({
        tiempo_solucion: horas,
        unidad_solucion: 'hora'
      });
    });
  }

  private buildNodoGroup(nodo?: GlpiCategoriaNodo): FormGroup {
    const group = this.fb.group({
      nombre: [nodo?.nombre ?? nodo?.categoria ?? '', Validators.required],
      prioridad: [nodo?.prioridad ?? 'baja', Validators.required],
      ans_nombre: [this.inferirAnsNombre(nodo), Validators.required],
      hijas: this.fb.array([])
    });

    (nodo?.hijas || []).forEach((hija) => {
      (group.get('hijas') as FormArray).push(this.buildNodoGroup(hija));
    });

    return group;
  }

  private buildAnsControls(prefijo: string): FormGroup[] {
    return this.prioridades.map((p) => this.buildAnsGroup(p.value, prefijo));
  }

  private buildAnsGroup(prioridad: GlpiPrioridad, prefijo: string, fila?: GlpiPlantillaAns): FormGroup {
    const meta = this.prioridades.find((p) => p.value === prioridad) ?? this.prioridades[0];
    const defaults = `${meta.nombre} ${prefijo}`.trim();

    return this.fb.group({
      prioridad: [prioridad, Validators.required],
      tiempo_asignacion: [fila?.tiempo_asignacion ?? null],
      unidad_asignacion: [fila?.unidad_asignacion ?? 'hora'],
      tiempo_solucion: [fila?.tiempo_solucion ?? null],
      unidad_solucion: [fila?.unidad_solucion ?? 'hora'],
      nombre_sla_solucion: [fila?.nombre_sla_solucion || defaults],
      nombre_regla: [fila?.nombre_regla || defaults]
    });
  }

  private patchAns(ans: GlpiPlantillaAns[], prefijo: string): void {
    this.ans.clear();

    if (!ans.length) {
      this.buildAnsControls(prefijo).forEach((group) => this.ans.push(group));
      this.refrescarOpcionesAns();
      return;
    }

    ans.forEach((fila) => {
      const prioridad = (fila.prioridad || 'baja') as GlpiPrioridad;
      this.ans.push(this.buildAnsGroup(prioridad, prefijo, fila));
    });
    this.refrescarOpcionesAns();
  }

  private refrescarOpcionesAns(): void {
    const vistos = new Set<string>();
    const opciones: GlpiAnsOpcion[] = [];

    this.ans.controls.forEach((control, index) => {
      const prioridad = (control.get('prioridad')?.value || 'baja') as GlpiPrioridad;
      const nombre = String(control.get('nombre_regla')?.value || '').trim()
        || `${this.prioridades.find((p) => p.value === prioridad)?.nombre || prioridad} ${index + 1}`;
      if (vistos.has(nombre)) {
        return;
      }
      vistos.add(nombre);
      opciones.push({
        label: nombre,
        value: nombre,
        prioridad,
        alias: String(control.get('nombre_sla_solucion')?.value || '').trim()
      });
    });

    this.ansOpciones.opciones = opciones;
  }

  private inferirAnsNombre(nodo?: GlpiCategoriaNodo): string {
    const opciones = this.ansOpciones.opciones;
    const actual = String(nodo?.ans_nombre || '').trim();
    const prioridadNodo = String(nodo?.prioridad || '').trim().toLowerCase() as GlpiPrioridad;

    if (actual) {
      const exacta = opciones.find((item) => item.value === actual);
      if (exacta) {
        return exacta.value;
      }

      const normalizado = this.normalizarAnsNombre(actual);
      const porNombre = opciones.find((item) => {
        return this.normalizarAnsNombre(item.value) === normalizado
          || this.normalizarAnsNombre(item.label) === normalizado
          || this.normalizarAnsNombre(item.alias || '') === normalizado;
      });
      if (porNombre) {
        return porNombre.value;
      }
    }

    const prioridad = this.prioridadDesdeNombreAns(actual) || prioridadNodo;
    const porPrioridad = opciones.find((item) => item.prioridad === prioridad);
    return porPrioridad?.value ?? opciones[0]?.value ?? actual;
  }

  private prioridadDesdeNombreAns(nombre: string): GlpiPrioridad | null {
    const n = this.normalizarAnsNombre(nombre);
    if (!n) {
      return null;
    }
    if (n.startsWith('muy alta')) {
      return 'muy_alta';
    }
    if (n.startsWith('alta')) {
      return 'alta';
    }
    if (n.startsWith('media')) {
      return 'media';
    }
    if (n.startsWith('baja')) {
      return 'baja';
    }
    return null;
  }

  private normalizarAnsNombre(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private esNombreAnsPorDefecto(valor: string, prefijo: string): boolean {
    const normalizado = valor.trim().toUpperCase().replace(/\s+\d+$/, '');
    return this.prioridades.some((p) => {
      const base = p.nombre.trim().toUpperCase();
      const conPrefijo = `${base} ${prefijo}`.trim().toUpperCase();
      return normalizado === base || normalizado === conPrefijo;
    });
  }

  private nombreBaseAns(prioridad: GlpiPrioridad, prefijo: string): string {
    const meta = this.prioridades.find((p) => p.value === prioridad) ?? this.prioridades[0];
    return `${meta.nombre} ${prefijo}`.trim();
  }

  private nombreAnsLibre(
    campo: 'nombre_regla' | 'nombre_sla_solucion',
    base: string,
    excepto: number
  ): string {
    const usados = new Set<string>();
    this.ans.controls.forEach((control, index) => {
      if (index === excepto) {
        return;
      }
      usados.add(this.normalizarAnsNombre(String(control.get(campo)?.value || '')));
    });
    return this.desambiguarNombre(base, usados);
  }

  /** Las filas extra nacen con el mismo nombre que la prioridad base. Al guardar se diferencian. */
  private asegurarNombresAnsUnicos(): void {
    const usadosRegla = new Set<string>();
    const usadosSla = new Set<string>();

    this.ans.controls.forEach((control) => {
      const prioridad = (control.get('prioridad')?.value || 'baja') as GlpiPrioridad;
      const prefijo = String(this.form.get('prefijo_regla')?.value || 'TIC').trim().toUpperCase() || 'TIC';
      const base = this.nombreBaseAns(prioridad, prefijo);
      const reglaActual = String(control.get('nombre_regla')?.value || '').trim() || base;
      const slaActual = String(control.get('nombre_sla_solucion')?.value || '').trim() || base;
      const regla = this.desambiguarNombre(reglaActual, usadosRegla);
      const sla = this.desambiguarNombre(slaActual, usadosSla);
      if (regla !== control.get('nombre_regla')?.value || sla !== control.get('nombre_sla_solucion')?.value) {
        control.patchValue(
          { nombre_regla: regla, nombre_sla_solucion: sla },
          { emitEvent: false }
        );
      }
    });
    this.refrescarOpcionesAns();
  }

  private desambiguarNombre(base: string, usados: Set<string>): string {
    const normal = this.normalizarAnsNombre(base);
    if (normal && !usados.has(normal)) {
      usados.add(normal);
      return base;
    }

    const raiz = base.replace(/\s+\d+$/, '').trim() || base;
    for (let n = 2; n <= this.maxAns + 1; n++) {
      const candidato = `${raiz} ${n}`;
      const clave = this.normalizarAnsNombre(candidato);
      if (!usados.has(clave)) {
        usados.add(clave);
        return candidato;
      }
    }

    const fallback = `${raiz} ${usados.size + 2}`;
    usados.add(this.normalizarAnsNombre(fallback));
    return fallback;
  }

  private toPayload(): GlpiPlantillaPayload {
    const value = this.form.getRawValue();

    return {
      codigo: String(value.codigo || '').trim().toUpperCase(),
      nombre: String(value.nombre || '').trim(),
      descripcion: value.descripcion || null,
      id_empresa: value.id_empresa || null,
      nombre_entidad: value.nombre_entidad || null,
      grupo_tecnico: value.grupo_tecnico || null,
      sla_asignacion: value.sla_asignacion || null,
      prefijo_regla: String(value.prefijo_regla || 'TIC').trim().toUpperCase(),
      estado: !!value.estado,
      ans: (value.ans as GlpiPlantillaAns[]).map((fila) => ({
        ...fila,
        prioridad: fila.prioridad as GlpiPrioridad,
        tiempo_asignacion: fila.tiempo_asignacion || null,
        tiempo_solucion: fila.tiempo_solucion || null
      })),
      categorias: this.limpiarArbol(value.categoriasPadre || [])
    };
  }

  private limpiarArbol(nodos: GlpiCategoriaNodo[] | null | undefined): GlpiCategoriaNodo[] {
    const limpios: GlpiCategoriaNodo[] = [];

    for (const nodo of nodos || []) {
      const nombre = String(nodo?.nombre || '').trim();
      if (!nombre) {
        continue;
      }

      limpios.push({
        nombre,
        prioridad: nodo.prioridad || 'baja',
        ans_nombre: String(nodo.ans_nombre || '').trim() || null,
        hijas: this.limpiarArbol(nodo.hijas)
      });
    }

    return limpios;
  }

  campoInvalido(control: AbstractControl | null): boolean {
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  private contarCoincidencias(nodos: FormArray): number {
    let total = 0;
    for (const control of nodos.controls) {
      const grupo = control as FormGroup;
      if (this.busquedaState.nodoCoincide(grupo.get('nombre')?.value, grupo.get('ans_nombre')?.value)) {
        total++;
      }
      const hijas = grupo.get('hijas') as FormArray | null;
      if (hijas?.length) {
        total += this.contarCoincidencias(hijas);
      }
    }
    return total;
  }
}

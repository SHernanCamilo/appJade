import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PermissionService } from '../../../../core/services/permission.service';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { DropdownModule } from 'primeng/dropdown';
import {
  CerrarInventarioPayload,
  InventarioRopa,
  LineaInventario,
  RopaInventarioService,
  RopaPrendaOpcion,
  RopaUnidadOpcion
} from '../services/ropa-inventario.service';

interface Opcion {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-tomar-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ToastModule, ConfirmDialogModule, DropdownModule],
  providers: [MessageService, ConfirmationService],
  templateUrl: './tomar-inventario.component.html',
  styleUrls: ['./tomar-inventario.component.css', '../shared/ropa-page-header.css']
})
export class TomarInventarioComponent implements OnInit {
  private readonly service = inject(RopaInventarioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly messages = inject(MessageService);
  private readonly confirmar = inject(ConfirmationService);
  private readonly permisos = inject(PermissionService);

  documento: InventarioRopa | null = null;
  prendas: RopaPrendaOpcion[] = [];
  unidades: RopaUnidadOpcion[] = [];
  lineas: LineaInventario[] = [];

  sucursalId: number | null = null;
  sedeId: number | null = null;
  unidadId: number | null = null;
  periodo = '';
  comentario = '';

  prendasListas = false;
  prendaId: number | null = null;
  camaExtra: 'no' | 'si' = 'no';
  readonly camaExtraOpciones = [
    { valor: 'no', etiqueta: 'No' },
    { valor: 'si', etiqueta: 'Sí' }
  ];
  camaExtraNumero = 1;
  cantidad: number | null = null;
  camas: number | null = null;
  camasGuardadas: number | null = null;
  constante: number | null = null;
  constanteParametro: number | null = null;
  constanteTocada = false;
  tieneCupo = false;
  yaCerrado = false;

  cargando = true;
  guardando = false;
  error = '';
  private apoyoToken = 0;

  ngOnInit(): void {
    this.service.unidades().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: resp => {
        this.unidades = resp.data ?? [];
      },
      error: () => this.aviso('No se pudieron cargar las unidades.')
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('id');
      if (!id) {
        this.abrirNueva();
        return;
      }
      this.cargar(Number(id));
    });
  }

  get soloLectura(): boolean {
    return !!this.documento && this.documento.estado !== 2;
  }

  get subtitulo(): string {
    if (!this.documento) {
      return 'Abriendo la toma.';
    }
    if (this.soloLectura) {
      if (this.documento.estado === 3) {
        return `Toma ${this.documento.consecutivo}. Esta toma ya fue confirmada y no se puede editar.`;
      }
      return `Toma ${this.documento.consecutivo_toma || '—'} · ${this.documento.usuario || '—'} · ${this.documento.fecha_registro || '—'}`;
    }
    if (this.borradorGuardado) {
      return `Toma ${this.documento.consecutivo}. El borrador está guardado. Confirme para cerrarla.`;
    }
    return `Toma ${this.documento.consecutivo}. Guarde el borrador o confirme para cerrar la toma.`;
  }

  get borradorGuardado(): boolean {
    return this.documento?.estado === 2 && !!this.documento.periodo;
  }

  get sucursales(): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (unidad.sucursal_id && unidad.sucursal_nombre) {
        mapa.set(unidad.sucursal_id, unidad.sucursal_nombre);
      }
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  get sedes(): Opcion[] {
    const mapa = new Map<number, string>();
    for (const unidad of this.unidades) {
      if (this.sucursalId && unidad.sucursal_id !== this.sucursalId) continue;
      if (unidad.sede_id && unidad.sede_nombre) mapa.set(unidad.sede_id, unidad.sede_nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  get unidadesSede(): RopaUnidadOpcion[] {
    return this.unidades
      .filter(unidad => {
        if (!unidad.tiene_cupo) return false;
        if (this.sucursalId && unidad.sucursal_id !== this.sucursalId) return false;
        if (this.sedes.length === 0) return true;
        return unidad.sede_id === this.sedeId;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  get unidadesDropdown(): Array<{ id: number; etiqueta: string }> {
    return this.unidadesSede.map(unidad => ({
      id: unidad.id,
      etiqueta: `${unidad.codigo} — ${unidad.nombre}`
    }));
  }

  get placeholderPrenda(): string {
    if (!this.unidadId || !this.prendasListas || this.prendasDropdown.length > 0) return 'Seleccionar';
    return this.prendas.length === 0 ? 'Sin prendas parametrizadas' : 'Prendas ya agregadas';
  }

  get prendasDropdown(): Array<{ id: number; etiqueta: string }> {
    const yaAgregadas = new Set(this.lineas.map(linea => linea.id_prenda));
    return this.prendas
      .filter(prenda => !yaAgregadas.has(prenda.id))
      .map(prenda => ({
        id: prenda.id,
        etiqueta: `${prenda.codigo ? prenda.codigo + ' — ' : ''}${prenda.nombre}`
      }));
  }

  get puedeEditarCamas(): boolean {
    return this.permisos.hasPermission('inv-ropa-param-editar');
  }

  get puedeAgregar(): boolean {
    const constante = this.aNumero(this.constante);
    return !this.soloLectura
      && !this.guardando
      && this.unidadId !== null
      && this.prendaId !== null
      && this.constanteParametro !== null
      && constante !== null
      && constante >= 0
      && this.tieneCupo
      && this.cantidad !== null
      && this.cantidad >= 0
      && (this.camaExtra === 'no' || this.camaExtraNumero >= 1);
  }

  get puedeGuardar(): boolean {
    return !this.soloLectura
      && !this.guardando
      && !this.yaCerrado
      && this.sucursalId !== null
      && (this.sedes.length === 0 || this.sedeId !== null)
      && this.unidadId !== null
      && this.periodo !== ''
      && this.lineas.length > 0;
  }

  get puedeConfirmar(): boolean {
    return this.puedeGuardar;
  }

  alElegirSucursal(id: number | null): void {
    this.cambiarUbicacion(() => {
      this.sucursalId = id;
      this.sedeId = null;
      this.unidadId = null;
      this.limpiarApoyo();
    });
  }

  alElegirSede(id: number | null): void {
    this.cambiarUbicacion(() => {
      this.sedeId = id;
      this.unidadId = null;
      this.limpiarApoyo();
    });
  }

  alElegirUnidad(id: number | null): void {
    this.cambiarUbicacion(() => {
      this.unidadId = id;
      this.prendaId = null;
      this.constante = null;
      this.constanteParametro = null;
      this.constanteTocada = false;
      this.prendas = [];
      this.prendasListas = false;
      this.cargarBorradorDeUnidad();
    });
  }

  alElegirPrenda(id: number | null): void {
    this.prendaId = id;
    this.constante = null;
    this.constanteParametro = null;
    this.constanteTocada = false;
    this.pedirApoyo();
  }

  alCambiarCamas(): void {
    if (!this.puedeEditarCamas || this.soloLectura || !this.documento || this.unidadId === null || !this.tieneCupo) {
      this.camas = this.camasGuardadas;
      return;
    }
    const nuevo = this.aNumero(this.camas);
    if (nuevo === null || !Number.isInteger(nuevo) || nuevo < 0 || nuevo > 9999) {
      this.camas = this.camasGuardadas;
      this.aviso('Indique un número de camas entero entre 0 y 9999.');
      return;
    }
    if (nuevo === this.camasGuardadas) {
      this.camas = this.camasGuardadas;
      return;
    }
    const anterior = this.camasGuardadas;
    const unidad = this.unidadesSede.find(item => item.id === this.unidadId);
    const nombre = unidad ? `${unidad.codigo} — ${unidad.nombre}` : 'esta unidad';
    const enLaToma = this.lineas.length > 0
      ? ' Las prendas ya agregadas en esta toma también quedan con ese número.'
      : '';
    this.confirmar.confirm({
      message: `Las camas de ${nombre} pasarán de ${anterior ?? 0} a ${nuevo}. Este cambio se guarda en Parámetros.${enLaToma} Los inventarios ya cerrados no cambian.`,
      header: 'Actualizar camas',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Actualizar parámetros',
      rejectLabel: 'Cancelar',
      accept: () => this.guardarCamas(nuevo, anterior),
      reject: () => { this.camas = anterior; }
    });
  }

  alCambiarPeriodo(): void {
    this.pedirApoyo();
  }

  agregar(): void {
    if (this.puedeEditarCamas && this.aNumero(this.camas) !== this.camasGuardadas) {
      this.alCambiarCamas();
      return;
    }
    const constante = this.aNumero(this.constante);
    if (!this.puedeAgregar || !this.documento || this.unidadId === null || this.prendaId === null || this.cantidad === null || constante === null) {
      return;
    }
    this.guardando = true;
    this.service.agregarLinea(this.documento.id, {
      id_unidad: this.unidadId,
      id_prenda: this.prendaId,
      cama_extra: this.camaExtra === 'si' ? Number(this.camaExtraNumero) : 0,
      cantidad: Number(this.cantidad),
      constante
    }).subscribe({
      next: resp => {
        this.guardando = false;
        this.aplicarDocumento(resp.data, false);
        this.prendaId = null;
        this.constante = null;
        this.constanteParametro = null;
        this.constanteTocada = false;
        this.cantidad = null;
        this.camaExtra = 'no';
        this.camaExtraNumero = 1;
      },
      error: (err: HttpErrorResponse) => {
        this.guardando = false;
        this.aviso(this.detalle(err, 'No se pudo agregar la prenda.'));
      }
    });
  }

  quitar(linea: LineaInventario): void {
    if (!this.documento || this.soloLectura) return;
    this.service.quitarLinea(this.documento.id, linea.id).subscribe({
      next: resp => this.aplicarDocumento(resp.data, false),
      error: (err: HttpErrorResponse) => this.aviso(this.detalle(err, 'No se pudo quitar la prenda.'))
    });
  }

  guardar(): void {
    const payload = this.payloadCabecera();
    if (!this.puedeGuardar || !this.documento || !payload) {
      return;
    }
    this.guardando = true;
    this.service.guardar(this.documento.id, payload).subscribe({
      next: resp => {
        this.guardando = false;
        this.aplicarDocumento(resp.data, true);
        this.messages.add({
          severity: 'success',
          summary: 'Borrador guardado',
          detail: 'La toma sigue abierta. Confirme para cerrarla.',
          life: 6000
        });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando = false;
        this.aviso(this.detalle(err, 'No se pudo guardar el borrador.'));
      }
    });
  }

  confirmarToma(): void {
    const payload = this.payloadCabecera();
    if (!this.puedeConfirmar || !this.documento || !payload) {
      return;
    }
    this.confirmar.confirm({
      message: 'Al confirmar, la toma queda cerrada, recibe otro número y ya no se puede editar.',
      header: 'Confirmar inventario',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, confirmar',
      rejectLabel: 'Cancelar',
      accept: () => this.cerrarToma(payload)
    });
  }

  limpiar(): void {
    if (!this.documento || this.soloLectura) return;
    this.confirmar.confirm({
      message: 'Se quitan las prendas, la ubicación y el comentario de esta toma.',
      header: 'Limpiar',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sí, limpiar',
      rejectLabel: 'Cancelar',
      accept: () => {
        if (!this.documento) return;
        this.service.vaciar(this.documento.id, true).subscribe({
          next: resp => {
            this.aplicarDocumento(resp.data, true);
            this.sucursalId = null;
            this.sedeId = null;
            this.unidadId = null;
            this.periodo = this.mesActual();
            this.comentario = '';
            this.limpiarApoyo();
          },
          error: (err: HttpErrorResponse) => this.aviso(this.detalle(err, 'No se pudo limpiar la toma.'))
        });
      }
    });
  }

  imprimir(): void {
    window.print();
  }

  private abrirNueva(): void {
    this.cargando = true;
    this.service.abrir().subscribe({
      next: resp => {
        this.router.navigate(['/inventario/ropaHospitalaria/inventario', resp.data.id], { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        this.cargando = false;
        this.error = this.detalle(err, 'No se pudo abrir la toma.');
      }
    });
  }

  private cargar(id: number): void {
    this.cargando = true;
    this.service.ver(id).subscribe({
      next: resp => {
        this.cargando = false;
        this.aplicarDocumento(resp.data, true);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando = false;
        this.error = this.detalle(err, 'No se encontró el inventario.');
      }
    });
  }

  private payloadCabecera(): CerrarInventarioPayload | null {
    if (this.sucursalId === null || this.unidadId === null) {
      return null;
    }
    return {
      id_sucursal: this.sucursalId,
      id_sede: this.sedeId,
      id_unidad: this.unidadId,
      periodo: this.periodo,
      comentario: this.comentario.trim() || null
    };
  }

  private cerrarToma(payload: CerrarInventarioPayload): void {
    if (!this.documento) {
      return;
    }
    this.guardando = true;
    this.service.cerrar(this.documento.id, payload).subscribe({
      next: resp => {
        this.guardando = false;
        const toma = resp.data.consecutivo_toma ?? this.documento?.consecutivo;
        this.messages.add({
          severity: 'success',
          summary: 'Inventario confirmado',
          detail: `La toma ${toma} quedó cerrada con el número ${resp.data.consecutivo}.`,
          life: 6000
        });
        this.router.navigate(['/inventario/ropaHospitalaria/inventario', resp.data.id], { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando = false;
        this.aviso(this.detalle(err, 'No se pudo confirmar el inventario.'));
      }
    });
  }

  private aplicarDocumento(doc: InventarioRopa, inicial: boolean): void {
    this.documento = doc;
    this.lineas = doc.lineas ?? [];
    if (!inicial) return;
    this.sucursalId = doc.sucursal_id;
    this.sedeId = doc.sede_id;
    this.unidadId = doc.unidad_id;
    this.periodo = doc.periodo ?? this.mesActual();
    this.comentario = doc.comentario ?? '';
    this.prendaId = null;
    this.constante = null;
    this.constanteParametro = null;
    this.constanteTocada = false;
    this.cantidad = null;
    this.camaExtra = 'no';
    this.camaExtraNumero = 1;
    if (doc.unidad_id && doc.estado === 2) this.pedirApoyo();
  }

  private cambiarUbicacion(aplicar: () => void): void {
    if (this.soloLectura) return;
    if (this.lineas.length === 0 || !this.documento) {
      aplicar();
      return;
    }
    this.confirmar.confirm({
      message: 'Cambiar la unidad quita las prendas ya agregadas.',
      header: 'Cambiar unidad',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Quitar prendas',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.service.vaciar(this.documento!.id).subscribe({
          next: resp => {
            this.aplicarDocumento(resp.data, false);
            aplicar();
          },
          error: (err: HttpErrorResponse) => this.aviso(this.detalle(err, 'No se pudieron quitar las prendas.'))
        });
      }
    });
  }

  private cargarBorradorDeUnidad(): void {
    if (!this.unidadId || !this.documento || this.soloLectura) {
      this.pedirApoyo();
      return;
    }
    const unidadId = this.unidadId;
    this.service.borradorUnidad(unidadId, this.sucursalId, this.sedeId, this.periodo || null).subscribe({
      next: resp => {
        if (this.unidadId !== unidadId) return;
        if (resp.data && resp.data.id !== this.documento?.id) {
          this.messages.add({
            severity: 'info',
            summary: 'Borrador',
            detail: `Se cargó la toma ${resp.data.consecutivo} de esta unidad.`,
            life: 5000
          });
          this.router.navigate(['/inventario/ropaHospitalaria/inventario', resp.data.id], { replaceUrl: true });
          return;
        }
        this.pedirApoyo();
      },
      error: () => this.pedirApoyo()
    });
  }

  private pedirApoyo(): void {
    if (!this.unidadId || this.soloLectura) {
      this.limpiarApoyo();
      return;
    }
    const token = ++this.apoyoToken;
    const unidadId = this.unidadId;
    this.service.apoyo(unidadId, this.prendaId, this.periodo || null).subscribe({
      next: resp => {
        if (token !== this.apoyoToken || this.unidadId !== unidadId) return;
        this.camas = this.aNumero(resp.data.camas);
        this.camasGuardadas = this.camas;
        this.tieneCupo = resp.data.tiene_cupo;
        this.constanteParametro = this.prendaId ? this.aNumero(resp.data.constante) : null;
        if (!this.constanteTocada) this.constante = this.constanteParametro;
        this.yaCerrado = resp.data.inventario_cerrado;
        this.prendas = resp.data.prendas ?? [];
        this.prendasListas = true;
        if (this.prendaId !== null && !this.prendas.some(prenda => prenda.id === this.prendaId)) {
          this.prendaId = null;
          this.constante = null;
          this.constanteParametro = null;
          this.constanteTocada = false;
        }
      },
      error: () => {
        if (token === this.apoyoToken) this.limpiarApoyo();
      }
    });
  }

  private guardarCamas(nuevo: number, anterior: number | null): void {
    if (!this.documento || this.unidadId === null) {
      this.camas = anterior;
      return;
    }
    this.guardando = true;
    this.service.actualizarCamas(this.documento.id, this.unidadId, nuevo).subscribe({
      next: resp => {
        this.guardando = false;
        this.aplicarDocumento(resp.data, false);
        this.camas = nuevo;
        this.camasGuardadas = nuevo;
        this.messages.add({
          severity: 'success',
          summary: 'Parámetros',
          detail: `Las camas quedaron en ${nuevo}.`,
          life: 5000
        });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando = false;
        this.camas = anterior;
        this.aviso(this.detalle(err, 'No se pudieron actualizar las camas.'));
      }
    });
  }

  private limpiarApoyo(): void {
    this.camas = null;
    this.camasGuardadas = null;
    this.constante = null;
    this.constanteParametro = null;
    this.constanteTocada = false;
    this.tieneCupo = false;
    this.yaCerrado = false;
    this.prendas = [];
    this.prendasListas = false;
  }

  private aNumero(valor: number | string | null | undefined): number | null {
    if (valor === null || valor === undefined || valor === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  }

  private mesActual(): string {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  }

  private detalle(err: HttpErrorResponse, fallback: string): string {
    const body = err.error as { message?: string; errors?: Record<string, string[]> } | null;
    if (body?.errors) {
      const texto = Object.values(body.errors).flat().join(' ');
      if (texto) return texto;
    }
    return body?.message || fallback;
  }

  private aviso(detail: string): void {
    this.messages.add({ severity: 'error', summary: 'Inventario', detail, life: 7000 });
  }
}

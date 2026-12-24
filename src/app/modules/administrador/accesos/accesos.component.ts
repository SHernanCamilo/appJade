import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SkeletonModule } from 'primeng/skeleton';
import { EMPTY, Subject, catchError, debounceTime, switchMap, tap } from 'rxjs';
import { AdministradorService } from '../administrador.service';
import { EmpresaListado, FiltroUsuarios, Paginacion, UsuarioAcceso } from '../administrador.models';
import { UsuarioAccesoComponent } from './usuario-acceso.component';

@Component({
  selector: 'app-accesos',
  standalone: true,
  imports: [SkeletonModule, UsuarioAccesoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './accesos.component.html',
  styleUrls: ['../administrador.shared.css', './accesos.component.css'],
})
export class AccesosComponent implements OnInit {
  private readonly api = inject(AdministradorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly consulta$ = new Subject<FiltroUsuarios>();

  readonly usuarios = signal<UsuarioAcceso[]>([]);
  readonly empresas = signal<EmpresaListado[]>([]);
  readonly meta = signal<Paginacion | null>(null);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly seleccionId = signal<number | null>(null);

  readonly texto = signal('');
  readonly empresaFiltro = signal<number | null>(null);
  readonly soloMulti = signal(false);
  readonly soloSuper = signal(false);
  private pagina = 1;

  ngOnInit(): void {
    this.api.empresas().subscribe(e => this.empresas.set(e));
    this.consulta$.pipe(
      debounceTime(250),
      tap(() => { this.cargando.set(true); this.error.set(false); }),
      switchMap(f => this.api.usuarios(f).pipe(
        catchError(() => { this.error.set(true); this.cargando.set(false); return EMPTY; }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: r => {
        this.usuarios.set(r.data);
        this.meta.set(r.meta);
        this.cargando.set(false);
        if (this.seleccionId() === null || !r.data.some(u => u.id === this.seleccionId())) {
          this.seleccionId.set(r.data[0]?.id ?? null);
        }
      },
    });
    this.buscar();
  }

  buscar(irAPagina = 1): void {
    this.pagina = irAPagina;
    this.consulta$.next({
      q: this.texto(), empresa_id: this.empresaFiltro(), solo_multiempresa: this.soloMulti(),
      solo_superadmin: this.soloSuper(), page: this.pagina,
    });
  }

  alEscribir(valor: string): void {
    this.texto.set(valor);
    this.buscar();
  }

  alElegirEmpresa(valor: string): void {
    this.empresaFiltro.set(valor === '' ? null : Number(valor));
    this.buscar();
  }

  alternarMulti(): void {
    this.soloMulti.update(v => !v);
    this.buscar();
  }

  alternarSuper(): void {
    this.soloSuper.update(v => !v);
    this.buscar();
  }

  iniciales(nombre: string): string {
    return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  /** Un usuario cambió en el detalle: se refleja en la lista sin recargarla. */
  alActualizar(u: UsuarioAcceso): void {
    this.usuarios.update(lista => lista.map(x => x.id === u.id ? u : x));
  }

  pagAnterior(): void {
    if (this.pagina > 1) this.buscar(this.pagina - 1);
  }

  pagSiguiente(): void {
    const m = this.meta();
    if (m && this.pagina < m.ultima_pagina) this.buscar(this.pagina + 1);
  }
}
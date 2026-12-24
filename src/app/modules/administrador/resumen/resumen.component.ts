import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { AdministradorService } from '../administrador.service';
import { ResumenPlataforma } from '../administrador.models';

interface Indicador {
  etiqueta: string;
  valor: number;
  detalle: string;
}

interface TramoEstado {
  clave: string;
  etiqueta: string;
  valor: number;
  porcentaje: number;
}

@Component({
  selector: 'app-resumen',
  standalone: true,
  imports: [RouterLink, SkeletonModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './resumen.component.html',
  styleUrls: ['../administrador.shared.css', './resumen.component.css'],
})
export class ResumenComponent implements OnInit {
  private readonly api = inject(AdministradorService);

  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly datos = signal<ResumenPlataforma | null>(null);
  readonly puedeVerEmpresas = computed(() => this.api.permisos().has('admin.empresas.ver'));
  readonly puedeVerAccesos = computed(() => this.api.permisos().has('admin.accesos.ver'));

  readonly indicadores = computed<Indicador[]>(() => {
    const d = this.datos();
    if (!d) return [];
    return [
      { etiqueta: 'Empresas', valor: d.empresas, detalle: `${d.empresas_activas} activas` },
      { etiqueta: 'Usuarios', valor: d.usuarios, detalle: 'Cada persona cuenta una vez' },
      { etiqueta: 'Con varias empresas', valor: d.usuarios_multiempresa, detalle: 'Pueden cambiar de empresa' },
      { etiqueta: 'Super administradores', valor: d.superadmins, detalle: 'Acceso total a este panel' },
    ];
  });

  /** Reparto de las empresas según el estado de su base de datos (suma = total de empresas). */
  readonly tramos = computed<TramoEstado[]>(() => {
    const d = this.datos();
    if (!d) return [];
    const total = Math.max(d.empresas, 1);
    const t = (clave: string, etiqueta: string, valor: number): TramoEstado => ({ clave, etiqueta, valor, porcentaje: (valor / total) * 100 });
    return [
      t('ok', 'Activa', d.conexiones.activa),
      t('warn', 'En mantenimiento', d.conexiones.mantenimiento),
      t('bad', 'Inactiva', d.conexiones.inactiva),
      t('none', 'Sin base asignada', d.empresas_sin_conexion),
    ];
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(false);
    this.api.resumen().subscribe({
      next: d => { this.datos.set(d); this.cargando.set(false); },
      error: () => { this.error.set(true); this.cargando.set(false); },
    });
  }
}
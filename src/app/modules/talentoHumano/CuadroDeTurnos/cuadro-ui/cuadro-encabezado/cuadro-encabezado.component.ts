import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { OverlayPanelModule } from 'primeng/overlaypanel';
import { TooltipModule } from 'primeng/tooltip';

export type VistaCuadro = 'equipo' | 'calendario';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Encabezado de la pagina: titulo, selector de vista (Equipo / Calendario),
 * unidad funcional, periodo y acciones del cuadro.
 */
@Component({
  selector: 'app-cuadro-encabezado',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, DropdownModule, OverlayPanelModule, TooltipModule],
  templateUrl: './cuadro-encabezado.component.html',
  styleUrl: './cuadro-encabezado.component.css'
})
export class CuadroEncabezadoComponent {
  readonly unidad = input<any | null>(null);
  readonly vista = input<VistaCuadro>('equipo');
  readonly mes = input.required<number>();
  readonly anio = input.required<number>();
  readonly estado = input<string | null>(null);
  readonly bloqueado = input(false);
  readonly hayEmpleadosSeleccionados = input(false);

  readonly puedeExportar = input(false);
  readonly puedeCargar = input(false);
  readonly puedeEliminar = input(false);

  readonly abrirUnidades = output<void>();
  readonly cambiarVista = output<VistaCuadro>();
  readonly mesAnterior = output<void>();
  readonly mesSiguiente = output<void>();
  readonly irHoy = output<void>();
  readonly elegirPeriodo = output<{ mes: number; anio: number }>();
  readonly descargar = output<void>();
  readonly cargaMasiva = output<void>();
  readonly resumen = output<void>();
  readonly eliminar = output<void>();
  readonly bulk = output<void>();
  readonly guia = output<void>();

  readonly meses = MESES.map((label, i) => ({ label, value: i + 1 }));
  readonly etiquetaMes = computed(() => `${MESES[this.mes() - 1]} ${this.anio()}`);

  readonly anios = computed(() => {
    const actual = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => ({ label: String(actual - 2 + i), value: actual - 2 + i }));
  });

  readonly etiquetaEstado = computed(() => {
    if (this.bloqueado()) return { texto: 'Bloqueado', clase: 'cerrado', icono: 'pi pi-lock' };
    switch (this.estado()) {
      case 'publicado': return { texto: 'Publicado', clase: 'publicado', icono: 'pi pi-send' };
      case 'cerrado': return { texto: 'Cerrado', clase: 'cerrado', icono: 'pi pi-lock' };
      case 'borrador':
      case 'creado': return { texto: 'Borrador', clase: 'borrador', icono: 'pi pi-pencil' };
      default: return null;
    }
  });

  cambiarMes(valor: number): void {
    this.elegirPeriodo.emit({ mes: valor, anio: this.anio() });
  }

  cambiarAnio(valor: number): void {
    this.elegirPeriodo.emit({ mes: this.mes(), anio: valor });
  }
}

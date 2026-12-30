import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { MESES, MESES_LARGOS, aFecha, aIso, hoyIso, lunesDe, sumarDias } from '../gp-fechas';

const DIAS_CORTOS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Calendario propio: el selector nativo no sigue el estilo del gestor. */
@Component({
  selector: 'gp-fecha',
  standalone: true,
  template: `
    <button type="button" class="gp-control gp-fecha-boton" aria-haspopup="dialog" [attr.aria-expanded]="abierto()"
      [attr.aria-label]="etiqueta() || null" [disabled]="deshabilitado()" (click)="alternar()">
      <i class="bi bi-calendar3"></i>
      <span class="gp-corta" [class.gp-suave]="!iso()">{{ texto() }}</span>
    </button>
    @if (abierto()) {
      <div class="gp-fecha-menu" role="dialog" aria-label="Elegir fecha"
        [style.left.px]="menu().left" [style.top.px]="menu().top">
        <div class="gp-fecha-cabecera">
          <button type="button" class="gp-icono" aria-label="Mes anterior" (click)="mover(-1)"><i class="bi bi-chevron-left"></i></button>
          <strong>{{ tituloMes() }}</strong>
          <button type="button" class="gp-icono" aria-label="Mes siguiente" (click)="mover(1)"><i class="bi bi-chevron-right"></i></button>
        </div>
        <div class="gp-fecha-semana">
          @for (d of diasCortos; track d) { <span>{{ d }}</span> }
        </div>
        <div class="gp-fecha-dias">
          @for (d of dias(); track d.iso) {
            <button type="button" [class.fuera]="d.fuera" [class.hoy]="d.hoy" [class.elegido]="d.iso === iso()"
              [attr.aria-pressed]="d.iso === iso()" (click)="elegir(d.iso)">{{ d.numero }}</button>
          }
        </div>
        <div class="gp-fecha-pie">
          <button type="button" (click)="limpiar()">Borrar</button>
          <button type="button" (click)="elegir(hoy)">Hoy</button>
        </div>
      </div>
    }
  `
})
export class GpFechaComponent {
  readonly valor = model<string | null>(null);
  readonly deshabilitado = input(false);
  readonly etiqueta = input('');
  readonly marcador = input('Elegir fecha');

  readonly abierto = signal(false);
  readonly menu = signal({ left: 0, top: 0 });
  readonly mes = signal(hoyIso().slice(0, 7) + '-01');
  readonly diasCortos = DIAS_CORTOS;
  readonly hoy = hoyIso();

  readonly iso = computed(() => {
    const valor = this.valor();
    return valor ? valor.slice(0, 10) : null;
  });
  readonly texto = computed(() => {
    const iso = this.iso();
    if (!iso) {
      return this.marcador();
    }
    const fecha = aFecha(iso);
    return `${fecha.getDate()} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;
  });
  readonly tituloMes = computed(() => {
    const fecha = aFecha(this.mes());
    return `${MESES_LARGOS[fecha.getMonth()]} ${fecha.getFullYear()}`;
  });
  readonly dias = computed(() => {
    const inicio = lunesDe(this.mes());
    const actual = this.mes().slice(0, 7);
    return Array.from({ length: 42 }, (_, i) => {
      const iso = sumarDias(inicio, i);
      return { iso, numero: Number(iso.slice(8)), fuera: iso.slice(0, 7) !== actual, hoy: iso === this.hoy };
    });
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly alDesplazar = (evento: Event) => {
    if (!this.host.nativeElement.contains(evento.target as Node)) {
      this.cerrar();
    }
  };

  alternar(): void {
    if (this.deshabilitado()) {
      return;
    }
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    const base = this.iso() ?? this.hoy;
    this.mes.set(base.slice(0, 7) + '-01');
    this.ubicar();
    this.abierto.set(true);
    document.addEventListener('scroll', this.alDesplazar, true);
  }

  mover(meses: number): void {
    const fecha = aFecha(this.mes());
    fecha.setMonth(fecha.getMonth() + meses);
    this.mes.set(aIso(fecha).slice(0, 7) + '-01');
  }

  elegir(iso: string): void {
    this.valor.set(iso);
    this.cerrar();
    this.host.nativeElement.querySelector('button')?.focus();
  }

  limpiar(): void {
    this.valor.set(null);
    this.cerrar();
    this.host.nativeElement.querySelector('button')?.focus();
  }

  cerrar(): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    document.removeEventListener('scroll', this.alDesplazar, true);
  }

  @HostListener('document:mousedown', ['$event.target'])
  cerrarFuera(destino: EventTarget | null): void {
    if (!this.host.nativeElement.contains(destino as Node)) {
      this.cerrar();
    }
  }

  @HostListener('window:resize')
  alRedimensionar(): void {
    this.cerrar();
  }

  @HostListener('document:keydown.escape', ['$event'])
  alEscapar(evento: Event): void {
    if (this.abierto()) {
      evento.stopPropagation();
      this.cerrar();
    }
  }

  private ubicar(): void {
    const boton = this.host.nativeElement.querySelector('button');
    if (!boton) {
      return;
    }
    const caja = boton.getBoundingClientRect();
    const ancho = 268;
    const alto = 312;
    const left = Math.min(Math.max(8, caja.left), window.innerWidth - ancho - 8);
    const cabeAbajo = window.innerHeight - caja.bottom >= alto + 8;
    this.menu.set({
      left,
      top: cabeAbajo ? caja.bottom + 4 : Math.max(8, caja.top - alto - 4)
    });
  }
}

import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { GpEstadoService } from '../gp-estado.service';
import { UsuarioGp } from '../gestor-proyectos.models';
import { GpAvatarComponent } from './gp-avatar.component';
import { GpAvataresComponent } from './gp-avatares.component';
import { filtrarPersonas } from './gp-buscar-personas';

/**
 * Selector de varias personas con búsqueda. La lista queda abierta mientras se
 * marca, y el valor se emite una sola vez al cerrarla.
 */
@Component({
  selector: 'gp-personas',
  standalone: true,
  imports: [GpAvatarComponent, GpAvataresComponent],
  template: `
    <button type="button" class="gp-control gp-persona-boton" aria-haspopup="listbox" [attr.aria-expanded]="abierto()"
      [disabled]="deshabilitado()" [title]="nombres().join(', ')" (click)="alternar()">
      @if (nombres().length) {
        <gp-avatares [nombres]="nombres()" [tam]="20" />
        <span class="gp-corta">{{ nombres().length === 1 ? nombres()[0] : nombres().length + ' responsables' }}</span>
      } @else {
        <i class="bi bi-person-plus"></i><span class="gp-corta">Sin asignar</span>
      }
      <i class="bi bi-chevron-down gp-flecha"></i>
    </button>
    @if (abierto()) {
      <div class="gp-emergente gp-emergente-izq">
        <input class="gp-control" type="text" placeholder="Buscar persona" aria-label="Buscar persona" autocomplete="off"
          [value]="texto()" (input)="texto.set($any($event.target).value)">
        <div class="gp-emergente-lista" role="listbox" aria-multiselectable="true">
          @for (p of opciones(); track p.id) {
            <button type="button" role="option" [attr.aria-selected]="marcados().includes(p.id)" (click)="marcar(p.id)">
              <i class="bi gp-casilla" [class]="marcados().includes(p.id) ? 'bi-check-square-fill' : 'bi-square'"></i>
              <gp-avatar [nombre]="p.name" [tam]="24" />
              <span class="gp-persona-texto">{{ p.name }}<small>{{ p.id === idYo() ? 'Yo' : p.cargo || p.email }}</small></span>
            </button>
          } @empty {
            <p class="gp-suave">Nadie coincide con la búsqueda.</p>
          }
        </div>
        <div class="gp-emergente-pie">
          <span class="gp-suave">{{ marcados().length }} {{ marcados().length === 1 ? 'seleccionado' : 'seleccionados' }}</span>
          <button type="button" class="gp-boton" [disabled]="!marcados().length" (click)="marcados.set([])">Quitar todos</button>
          <button type="button" class="gp-boton gp-boton-fuerte" (click)="cerrar()">Listo</button>
        </div>
      </div>
    }
  `
})
export class GpPersonasComponent {
  readonly valor = model<number[]>([]);
  /** Nombres en el mismo orden que el valor, para quien ya no está en el catálogo. */
  readonly nombresActuales = input<string[]>([]);
  readonly deshabilitado = input(false);

  readonly abierto = signal(false);
  readonly texto = signal('');
  readonly marcados = signal<number[]>([]);
  /** Seleccionados al abrir: van primero, y no se mueven mientras se marca. */
  private readonly primeros = signal<number[]>([]);

  private readonly estado = inject(GpEstadoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly idYo = computed(() => this.estado.catalogos()?.id_usuario);
  private readonly usuarios = computed(() => this.estado.catalogos()?.usuarios ?? []);

  readonly nombres = computed(() => (this.abierto() ? this.marcados() : this.valor()).map(id => this.persona(id).name));

  readonly opciones = computed<UsuarioGp[]>(() => {
    if (this.texto().trim()) {
      return filtrarPersonas(this.usuarios(), this.texto());
    }
    const yo = this.usuarios().find(u => u.id === this.idYo());
    const arriba = this.primeros().map(id => this.persona(id));
    if (yo && !this.primeros().includes(yo.id)) {
      arriba.push(yo);
    }
    const ids = new Set(arriba.map(u => u.id));
    return [...arriba, ...filtrarPersonas(this.usuarios().filter(u => !ids.has(u.id)), '')];
  });

  alternar(): void {
    if (this.abierto()) {
      this.cerrar();
      return;
    }
    this.texto.set('');
    this.marcados.set([...this.valor()]);
    this.primeros.set([...this.valor()]);
    this.abierto.set(true);
    setTimeout(() => this.host.nativeElement.querySelector('input')?.focus());
  }

  marcar(id: number): void {
    this.marcados.update(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
  }

  cerrar(): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    const antes = this.valor();
    const ahora = this.marcados();
    if (antes.length !== ahora.length || ahora.some(id => !antes.includes(id))) {
      this.valor.set(ahora);
    }
  }

  @HostListener('document:mousedown', ['$event.target'])
  cerrarFuera(destino: EventTarget | null): void {
    if (!this.host.nativeElement.contains(destino as Node)) {
      this.cerrar();
    }
  }

  /** Salir con el teclado también cierra; sin destino, el foco solo dejó un elemento no enfocable. */
  @HostListener('focusout', ['$event'])
  alSalirFoco(evento: FocusEvent): void {
    if (evento.relatedTarget && !this.host.nativeElement.contains(evento.relatedTarget as Node)) {
      this.cerrar();
    }
  }

  /** Escape cierra la lista, no el panel que la contiene. */
  @HostListener('keydown.escape', ['$event'])
  alEscapar(evento: Event): void {
    if (this.abierto()) {
      evento.stopPropagation();
      this.cerrar();
      this.host.nativeElement.querySelector('button')?.focus();
    }
  }

  private persona(id: number): UsuarioGp {
    return this.usuarios().find(u => u.id === id)
      ?? { id, name: this.nombresActuales()[this.valor().indexOf(id)] ?? 'Persona asignada' };
  }
}

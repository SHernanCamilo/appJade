import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { GpEstadoService } from '../gp-estado.service';
import { UsuarioGp } from '../gestor-proyectos.models';
import { GpAvatarComponent } from './gp-avatar.component';
import { filtrarPersonas } from './gp-buscar-personas';

/** Selector de persona con búsqueda: las empresas pueden tener más de mil usuarios. */
@Component({
  selector: 'gp-persona',
  standalone: true,
  imports: [GpAvatarComponent],
  template: `
    <button type="button" class="gp-control gp-persona-boton" [disabled]="deshabilitado()" (click)="alternar()">
      @if (valor()) {
        <gp-avatar [nombre]="nombre()" [tam]="20" />
        <span class="gp-corta">{{ nombre() }}</span>
      } @else {
        <i class="bi bi-person"></i>
        <span class="gp-corta">{{ vacio() }}</span>
      }
      <i class="bi bi-chevron-down gp-flecha"></i>
    </button>
    @if (abierto()) {
      <div class="gp-emergente">
        <input class="gp-control" type="text" placeholder="Buscar persona" autocomplete="off"
          [value]="texto()" (input)="texto.set($any($event.target).value)" (keydown.escape)="abierto.set(false)" autofocus>
        <div class="gp-emergente-lista">
          <button type="button" (click)="elegir(null)"><i class="bi bi-person-dash"></i> {{ vacio() }}</button>
          @if (yo(); as persona) {
            <button type="button" (click)="elegir(persona)"><gp-avatar [nombre]="persona.name" [tam]="22" /> <span>{{ persona.name }} <small>Yo</small></span></button>
          }
          @for (persona of resultados(); track persona.id) {
            <button type="button" (click)="elegir(persona)">
              <gp-avatar [nombre]="persona.name" [tam]="22" />
              <span>{{ persona.name }}<small>{{ persona.cargo || persona.email }}</small></span>
            </button>
          } @empty {
            <p class="gp-suave">Nadie coincide con la búsqueda.</p>
          }
        </div>
      </div>
    }
  `
})
export class GpPersonaComponent {
  readonly valor = model<number | null>(null);
  readonly nombreActual = input<string | null | undefined>(null);
  readonly vacio = input('Sin asignar');
  readonly deshabilitado = input(false);

  readonly abierto = signal(false);
  readonly texto = signal('');

  private readonly estado = inject(GpEstadoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly usuarios = computed(() => this.estado.catalogos()?.usuarios ?? []);

  readonly nombre = computed(() =>
    this.usuarios().find(u => u.id === this.valor())?.name ?? this.nombreActual() ?? 'Persona asignada'
  );

  readonly yo = computed(() =>
    this.texto() ? undefined : this.usuarios().find(u => u.id === this.estado.catalogos()?.id_usuario)
  );

  readonly resultados = computed(() => {
    const yo = this.yo()?.id;
    return filtrarPersonas(this.usuarios().filter(u => u.id !== yo), this.texto());
  });

  alternar(): void {
    this.texto.set('');
    this.abierto.update(v => !v);
    if (this.abierto()) {
      setTimeout(() => this.host.nativeElement.querySelector('input')?.focus());
    }
  }

  elegir(persona: UsuarioGp | null): void {
    this.abierto.set(false);
    this.valor.set(persona?.id ?? null);
  }

  @HostListener('document:mousedown', ['$event.target'])
  cerrarFuera(destino: EventTarget | null): void {
    if (this.abierto() && !this.host.nativeElement.contains(destino as Node)) {
      this.abierto.set(false);
    }
  }
}

import { Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { InputSwitchModule } from 'primeng/inputswitch';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { ParametroCuadroService, ParametroCuadro } from '../services/parametro-cuadro.service';

@Component({
  selector: 'app-parametros-cuadro',
  standalone: true,
  imports: [CommonModule, FormsModule, ToastModule, TooltipModule, InputSwitchModule, InputTextModule],
  providers: [MessageService],
  templateUrl: './parametros-cuadro.component.html',
  styleUrls: ['./parametros-cuadro.component.css'],
})
export class ParametrosCuadroComponent implements OnChanges {
  @Input() idEmpresa: number | null = null;

  private svc = inject(ParametroCuadroService);
  private msg = inject(MessageService);

  parametros: ParametroCuadro[] = [];
  loading = false;
  saving: Set<string> = new Set();

  get grupos(): string[] {
    return [...new Set(this.parametros.map(p => p.grupo))];
  }

  porGrupo(grupo: string): ParametroCuadro[] {
    return this.parametros.filter(p => p.grupo === grupo);
  }

  ngOnChanges(c: SimpleChanges): void {
    if (c['idEmpresa']) this.cargar();
  }

  cargar(): void {
    this.loading = true;
    this.svc.getAll().subscribe({
      next: d => { this.parametros = d; this.loading = false; },
      error: () => this.loading = false,
    });
  }

  toggleParam(p: ParametroCuadro): void {
    this.saving.add(p.clave);
    this.svc.update(p.clave, p.activo, p.valor).subscribe({
      next: updated => {
        this.saving.delete(p.clave);
        const idx = this.parametros.findIndex(x => x.clave === updated.clave);
        if (idx >= 0) this.parametros[idx] = updated;
        this.msg.add({
          severity: 'success',
          summary: updated.activo ? 'Activado' : 'Desactivado',
          detail: updated.nombre,
          life: 3000,
        });
      },
      error: () => {
        this.saving.delete(p.clave);
        p.activo = !p.activo; // revertir toggle
        this.msg.add({ severity: 'error', summary: 'Error', detail: 'No se pudo guardar.' });
      },
    });
  }

  saveValor(p: ParametroCuadro): void {
    this.saving.add(p.clave);
    this.svc.update(p.clave, p.activo, p.valor).subscribe({
      next: () => {
        this.saving.delete(p.clave);
        this.msg.add({ severity: 'success', summary: 'Guardado', detail: p.nombre, life: 2500 });
      },
      error: () => {
        this.saving.delete(p.clave);
        this.msg.add({ severity: 'error', summary: 'Error', detail: 'No se pudo guardar.' });
      },
    });
  }

  isSaving(clave: string): boolean { return this.saving.has(clave); }

  grupoLabel(g: string): string {
    const labels: Record<string, string> = {
      notificaciones: '🔔 Notificaciones',
      validaciones:   '✅ Validaciones',
      permisos:       '🔐 Permisos',
      general:        '⚙️ General',
    };
    return labels[g] ?? g;
  }
}

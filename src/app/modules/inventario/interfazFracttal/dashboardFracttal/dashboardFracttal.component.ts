import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { ChartModule } from 'primeng/chart';
import { DropdownModule } from 'primeng/dropdown';
import { CalendarModule } from 'primeng/calendar';
import { InputTextModule } from 'primeng/inputtext';
import { FracttalIntegracionService, SolicitudFracttal } from './fracttal-integracion.service';

@Component({
  selector: 'app-dashboard-fracttal',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    ButtonModule,
    ToastModule,
    CardModule,
    TableModule,
    TagModule,
    SkeletonModule,
    ChartModule,
    DropdownModule,
    CalendarModule,
    InputTextModule
  ],
  providers: [MessageService],
  templateUrl: './dashboardFracttal.component.html',
  styleUrl: './dashboardFracttal.component.css'
})
export class DashboardFracttalComponent implements OnInit {

  isLoadingStats = false;
  isLoadingChart = false;
  isLoadingTable = false;
  ejecutando = false;

  stats = {
    total: 0,
    porEnviar: 0,
    creadas: 0,
    cerradas: 0
  };

  chartData: any = {};
  chartOptions: any = {};

  solicitudes: SolicitudFracttal[] = [];
  modo: 'old' | 'fracttal' | 'qsystem' = 'old';

  selectedEstado: number | null = null;
  selectedFecha: Date | null = null;
  searchTerm = '';

  estadosOptions = [
    { label: 'Todos', value: null },
    { label: 'Por enviar', value: 0 },
    { label: 'Rechazada por Fracttal', value: 1 },
    { label: 'Creada en Fracttal', value: 2 },
    { label: 'OT en proceso', value: 3 },
    { label: 'Cancelada o rechazada', value: 4 }
  ];

  constructor(
    private messageService: MessageService,
    private fracttal: FracttalIntegracionService,
    private route: ActivatedRoute
  ) {
    this.initChartOptions();
  }

  ngOnInit(): void {
    this.route.data.subscribe((data) => {
      const modo = data['integracion'];
      this.modo = modo === 'fracttal' || modo === 'qsystem' ? modo : 'old';
      this.cargar();
    });
  }

  get titulo(): string {
    if (this.modo === 'fracttal') {
      return 'Integración GLPI - Fracttal';
    }
    if (this.modo === 'qsystem') {
      return 'Integración GLPI - QSystem';
    }
    return 'Integración GLPI - Fracttal OLD';
  }

  get subtitulo(): string {
    if (this.modo === 'fracttal') {
      return 'Plugin nuevo. El ticket de GLPI elige Fracttal.';
    }
    if (this.modo === 'qsystem') {
      return 'Plugin nuevo. El ticket de GLPI elige QSystem.';
    }
    return 'Plugin anterior. Envía el ticket de GLPI a Fracttal.';
  }

  get etiquetaCreadas(): string {
    return this.modo === 'qsystem' ? 'Creadas en QSystem' : 'Creadas en Fracttal';
  }

  get etiquetaSolicitud(): string {
    return this.modo === 'qsystem' ? 'Solicitud QSystem' : 'Solicitud Fracttal';
  }

  get etiquetaEstadoExterno(): string {
    return this.modo === 'qsystem' ? 'Estado QSystem' : 'Estado Fracttal';
  }

  private initChartOptions(): void {
    this.chartData = {
      labels: ['Por enviar', 'Rechazada por Fracttal', 'Creada en Fracttal', 'OT en proceso', 'Cancelada o rechazada'],
      datasets: [{ data: [0, 0, 0, 0, 0], backgroundColor: ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#7f1d1d'] }]
    };
    this.chartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            usePointStyle: true,
            padding: 15
          }
        }
      }
    };
  }

  cargar(): void {
    this.isLoadingStats = true;
    this.isLoadingChart = true;
    this.isLoadingTable = true;

    this.fracttal.dashboard({
      estado: this.selectedEstado,
      fecha: this.fechaParam(this.selectedFecha),
      q: this.searchTerm.trim(),
      integracion: this.modo
    }).subscribe({
      next: (respuesta) => {
        const data = respuesta.data;
        this.stats = {
          total: data.resumen.total,
          porEnviar: data.resumen.por_enviar,
          creadas: data.resumen.creadas,
          cerradas: data.resumen.cerradas
        };
        this.solicitudes = data.solicitudes;
        this.chartData = {
          labels: data.estados.map((estado) => estado.label),
          datasets: [
            {
              data: data.estados.map((estado) => estado.total),
              backgroundColor: ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#7f1d1d'],
              hoverBackgroundColor: ['#d97706', '#dc2626', '#059669', '#2563eb', '#991b1b']
            }
          ]
        };
        this.isLoadingStats = false;
        this.isLoadingChart = false;
        this.isLoadingTable = false;
      },
      error: (error) => {
        this.isLoadingStats = false;
        this.isLoadingChart = false;
        this.isLoadingTable = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Fracttal',
          detail: error?.error?.message || 'No se pudo cargar el dashboard.',
          life: 4000
        });
      }
    });
  }

  ejecutarIntegracion(): void {
    if (this.ejecutando) {
      return;
    }

    this.ejecutando = true;
    const pluginNuevo = this.modo === 'fracttal' || this.modo === 'qsystem';
    this.messageService.add({
      severity: 'info',
      summary: 'Integración',
      detail: pluginNuevo
        ? 'Leyendo el plugin nuevo de GLPI...'
        : 'Leyendo tickets de GLPI y enviándolos a Fracttal...',
      life: 3000
    });

    const peticion = pluginNuevo
      ? this.fracttal.ejecutarPlugin(this.modo as 'fracttal' | 'qsystem')
      : this.fracttal.ejecutar();

    peticion.subscribe({
      next: (respuesta) => {
        this.ejecutando = false;
        this.messageService.add({
          severity: respuesta.success ? 'success' : 'warn',
          summary: respuesta.success ? 'Listo' : 'Integración',
          detail: respuesta.message,
          life: 5000
        });
        this.cargar();
      },
      error: (error) => {
        this.ejecutando = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Integración',
          detail: error?.error?.message || 'No se pudo ejecutar la integración.',
          life: 5000
        });
        this.cargar();
      }
    });
  }

  aplicarFiltros(): void {
    this.cargar();
  }

  limpiarFiltros(): void {
    this.selectedEstado = null;
    this.selectedFecha = null;
    this.searchTerm = '';
    this.cargar();
  }

  getSeverity(estado: number | null): 'success' | 'warn' | 'danger' | 'info' {
    switch (estado) {
      case 2:
        return 'success';
      case 0:
        return 'warn';
      case 1:
      case 4:
        return 'danger';
      case 3:
        return 'info';
      default:
        return 'info';
    }
  }

  private fechaParam(fecha: Date | null): string | null {
    if (!fecha) {
      return null;
    }
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }
}

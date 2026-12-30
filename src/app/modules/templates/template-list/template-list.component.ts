import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TemplateService } from '../services/template.service';
import { ReportService } from '../services/report.service';
import { Template } from '../interfaces/template.interface';
import { ReportDefinition } from '../interfaces/report.interface';

@Component({
  selector: 'app-template-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './template-list.component.html',
  styleUrls: ['./template-list.component.css']
})
export class TemplateListComponent implements OnInit, OnDestroy {
  activeTab: 'templates' | 'reports' = 'templates';
  templates: Template[] = [];
  filteredTemplates: Template[] = [];
  reports: ReportDefinition[] = [];
  filteredReports: ReportDefinition[] = [];
  selectedCategory: string | null = null;
  loading: boolean = false;
  error: string | null = null;

  categories: string[] = [
    'Informes',
    'Contratos',
    'Formatos_IRS',
    'Documentos_Administrativos',
    'Otros'
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private templateService: TemplateService,
    private reportService: ReportService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadTemplates();
    this.loadReports();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  setTab(tab: 'templates' | 'reports'): void {
    this.activeTab = tab;
    this.selectedCategory = null;
    this.applyFilter();
  }

  loadTemplates(): void {
    this.loading = true;
    this.error = null;

    this.templateService.getAll(true)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (templates) => {
          this.templates = templates;
          this.applyFilter();
          this.loading = false;
        },
        error: () => {
          this.error = 'Error al cargar las plantillas. Por favor, intente nuevamente.';
          this.loading = false;
        }
      });
  }

  loadReports(): void {
    this.reportService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (reports) => {
          this.reports = reports;
          this.applyFilter();
        },
        error: () => {
          if (this.activeTab === 'reports') {
            this.error = 'Error al cargar los reportes. Por favor, intente nuevamente.';
          }
        }
      });
  }

  filterByCategory(category: string | null): void {
    this.selectedCategory = category;
    this.applyFilter();
  }

  private applyFilter(): void {
    if (this.selectedCategory) {
      this.filteredTemplates = this.templates.filter(t => t.category === this.selectedCategory);
      this.filteredReports = this.reports.filter(r => r.category === this.selectedCategory);
    } else {
      this.filteredTemplates = [...this.templates];
      this.filteredReports = [...this.reports];
    }
  }

  navigateToCreate(): void {
    this.router.navigate(['/templates/create']);
  }

  navigateToCreateReport(): void {
    this.router.navigate(['/templates/reports/create']);
  }

  navigateToEdit(id: number): void {
    this.router.navigate(['/templates/edit', id]);
  }

  navigateToEditReport(id: number): void {
    this.router.navigate(['/templates/reports/edit', id]);
  }

  navigateToGenerate(id: number): void {
    this.router.navigate(['/templates/generate', id]);
  }

  navigateToRunReport(id: number): void {
    this.router.navigate(['/templates/reports/run', id]);
  }

  deleteTemplate(template: Template): void {
    if (!confirm(`¿Está seguro de que desea eliminar la plantilla "${template.name}"?`)) {
      return;
    }

    this.loading = true;
    this.templateService.delete(template.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.templates = this.templates.filter(t => t.id !== template.id);
          this.applyFilter();
          this.loading = false;
        },
        error: () => {
          alert('Error al eliminar la plantilla. Por favor, intente nuevamente.');
          this.loading = false;
        }
      });
  }

  deleteReport(report: ReportDefinition): void {
    if (!confirm(`¿Está seguro de que desea eliminar el reporte "${report.name}"?`)) {
      return;
    }

    this.reportService.delete(report.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.reports = this.reports.filter(r => r.id !== report.id);
          this.applyFilter();
        },
        error: () => {
          alert('Error al eliminar el reporte. Por favor, intente nuevamente.');
        }
      });
  }

  formatDate(date: Date | string): string {
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  getCategoryDisplayName(category: string): string {
    return category.replace(/_/g, ' ');
  }
}

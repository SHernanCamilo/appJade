import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReportService } from '../../services/report.service';
import { ReportDefinition, ReportParameter } from '../../interfaces/report.interface';

@Component({
  selector: 'app-report-runner',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './report-runner.component.html',
  styleUrls: ['./report-runner.component.css']
})
export class ReportRunnerComponent implements OnInit, OnDestroy {
  report: ReportDefinition | null = null;
  values: Record<string, string> = {};
  previewHtml: SafeHtml | string = '';
  loading = false;
  generating = false;
  error: string | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private reportService: ReportService,
    private route: ActivatedRoute,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['id']) {
        this.loadReport(+params['id']);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get parameters(): ReportParameter[] {
    return this.report?.parameters_json || [];
  }

  loadReport(id: number): void {
    this.loading = true;
    this.error = null;
    this.reportService.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (report) => {
        this.report = report;
        this.values = {};
        (report.parameters_json || []).forEach(parameter => {
          this.values[parameter.name] = parameter.defaultValue || '';
        });
        this.loading = false;
      },
      error: () => {
        this.error = 'No se pudo cargar el reporte';
        this.loading = false;
      }
    });
  }

  preview(): void {
    if (!this.report) {
      return;
    }
    this.generating = true;
    this.error = null;
    this.reportService.preview(this.report.id, this.values).pipe(takeUntil(this.destroy$)).subscribe({
      next: (html) => {
        this.previewHtml = this.sanitizer.bypassSecurityTrustHtml(html);
        this.generating = false;
      },
      error: (err) => {
        this.error = err?.error?.error?.message || 'No se pudo generar la vista previa';
        this.generating = false;
      }
    });
  }

  downloadPdf(): void {
    if (!this.report) {
      return;
    }
    this.generating = true;
    this.error = null;
    this.reportService.downloadPdf(this.report.id, this.values).pipe(takeUntil(this.destroy$)).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${this.report?.name || 'reporte'}.pdf`;
        link.click();
        window.URL.revokeObjectURL(url);
        this.generating = false;
      },
      error: () => {
        this.error = 'No se pudo generar el PDF';
        this.generating = false;
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/templates/list']);
  }
}

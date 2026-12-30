import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReportService } from '../../services/report.service';
import {
  REPORT_BANDS,
  REPORT_PALETTE,
  ReportBandKey,
  ReportCatalogColumn,
  ReportCatalogObject,
  ReportCatalogSource,
  ReportDefinition,
  ReportElement,
  ReportElementType,
  ReportLayout,
  ReportPageSetup,
  ReportParameter,
  ReportQuery,
  createDefaultLayout,
  createDefaultPageSetup,
  createElement
} from '../../interfaces/report.interface';

type DesignerTool = 'select' | ReportElementType;
type DesignerView = 'design' | 'preview';
type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface MenuItem {
  label: string;
  action: string;
  disabled?: () => boolean;
}

@Component({
  selector: 'app-report-designer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './report-designer.component.html',
  styleUrls: ['./report-designer.component.css']
})
export class ReportDesignerComponent implements OnInit, OnDestroy {
  readonly bands = REPORT_BANDS;
  readonly palette = REPORT_PALETTE;
  readonly fonts = ['Arial', 'Times New Roman', 'Courier New', 'Calibri', 'Tahoma'];
  readonly categories = ['Informes', 'Contratos', 'Formatos_IRS', 'Documentos_Administrativos', 'Otros'];
  readonly handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  reportId: number | null = null;
  name = 'Nuevo reporte';
  category = 'Informes';
  pageSetup: ReportPageSetup = createDefaultPageSetup();
  layout: ReportLayout = createDefaultLayout();
  parameters: ReportParameter[] = [];
  queries: ReportQuery[] = [];

  sources: ReportCatalogSource[] = [];
  objects: ReportCatalogObject[] = [];
  queryColumns: ReportCatalogColumn[] = [];
  availableFields: ReportCatalogColumn[] = [];
  queryFieldGroups: { query: ReportQuery; fields: ReportCatalogColumn[] }[] = [];

  selectedBand: ReportBandKey = 'detail';
  selectedElement: ReportElement | null = null;
  activeTool: DesignerTool = 'select';
  view: DesignerView = 'design';
  zoom = 100;
  loading = false;
  saving = false;
  error: string | null = null;
  showParameters = false;
  showQueries = false;
  previewHtml: SafeHtml | string = '';
  previewValues: Record<string, string> = {};
  fieldFilter = '';
  objectFilter = '';
  columnFilter = '';
  openMenu: string | null = null;
  editingId: string | null = null;
  expanded: Record<string, boolean> = { datos: true, parametros: true };
  dirty = false;
  showGrid = true;
  snapToGrid = true;
  mouseX = 0;
  mouseY = 0;
  canvasScrollLeft = 0;
  canvasScrollTop = 0;
  contextMenu: { x: number; y: number } | null = null;
  guideX: number | null = null;
  guideY: number | null = null;

  draftParameter: ReportParameter = this.emptyParameter();
  draftQuery: ReportQuery = this.emptyQuery();

  readonly menus: { id: string; label: string; items: MenuItem[] }[] = [
    {
      id: 'archivo',
      label: 'Archivo',
      items: [
        { label: 'Guardar    Ctrl+S', action: 'save' },
        { label: 'Vista previa', action: 'preview' },
        { label: 'Descargar PDF', action: 'pdf' },
        { label: 'Cerrar', action: 'close' }
      ]
    },
    {
      id: 'editar',
      label: 'Editar',
      items: [
        { label: 'Deshacer    Ctrl+Z', action: 'undo', disabled: () => !this.canUndo },
        { label: 'Rehacer    Ctrl+Y', action: 'redo', disabled: () => !this.canRedo },
        { label: 'Copiar    Ctrl+C', action: 'copy', disabled: () => !this.selectedElement },
        { label: 'Pegar    Ctrl+V', action: 'paste', disabled: () => !this.clipboard },
        { label: 'Duplicar    Ctrl+D', action: 'duplicate', disabled: () => !this.selectedElement },
        { label: 'Traer al frente', action: 'front', disabled: () => !this.selectedElement },
        { label: 'Enviar al fondo', action: 'back', disabled: () => !this.selectedElement },
        { label: 'Eliminar    Supr', action: 'delete', disabled: () => !this.selectedElement }
      ]
    },
    {
      id: 'vista',
      label: 'Vista',
      items: [
        { label: 'Diseñador', action: 'design' },
        { label: 'Vista previa', action: 'preview' },
        { label: 'Zoom 75%', action: 'zoom75' },
        { label: 'Zoom 100%', action: 'zoom100' },
        { label: 'Zoom 125%', action: 'zoom125' },
        { label: 'Cuadrícula', action: 'grid' },
        { label: 'Ajustar a cuadrícula', action: 'snap' }
      ]
    },
    {
      id: 'formato',
      label: 'Formato',
      items: [
        { label: 'Negrita', action: 'bold' },
        { label: 'Cursiva', action: 'italic' },
        { label: 'Subrayado', action: 'underline' },
        { label: 'Alinear a la izquierda', action: 'alignLeft' },
        { label: 'Centrar', action: 'alignCenter' },
        { label: 'Alinear a la derecha', action: 'alignRight' },
        { label: 'Pegar al borde izquierdo', action: 'bandLeft' },
        { label: 'Centrar en la banda', action: 'bandCenter' },
        { label: 'Pegar al borde derecho', action: 'bandRight' }
      ]
    },
    {
      id: 'datos',
      label: 'Datos',
      items: [
        { label: 'Parámetros...', action: 'parameters' },
        { label: 'Consultas...', action: 'queries' }
      ]
    }
  ];

  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private destroy$ = new Subject<void>();
  private dragPayload: { kind: 'palette' | 'field' | 'parameter'; type?: ReportElementType; field?: string; parameter?: string } | null = null;
  private clipboard: ReportElement | null = null;
  private moving: { element: ReportElement; startX: number; startY: number; origX: number; origY: number } | null = null;
  private resizing: { element: ReportElement; handle: ResizeHandle; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number } | null = null;
  private bandResizing: { band: ReportBandKey; startY: number; origH: number } | null = null;

  constructor(
    private reportService: ReportService,
    private route: ActivatedRoute,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.reportService.getSources().pipe(takeUntil(this.destroy$)).subscribe(sources => this.sources = sources);

    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['id']) {
        this.reportId = +params['id'];
        this.loadReport(this.reportId);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get canvasWidth(): number {
    const letter = this.pageSetup.size === 'Letter';
    if (this.pageSetup.orientation === 'landscape') {
      return letter ? 1056 : 1123;
    }
    return letter ? 816 : 794;
  }

  get pageHeight(): number {
    const letter = this.pageSetup.size === 'Letter';
    if (this.pageSetup.orientation === 'landscape') {
      return letter ? 816 : 794;
    }
    return letter ? 1056 : 1123;
  }

  get hTicks(): number[] {
    return this.buildTicks(this.canvasWidth);
  }

  get vTicks(): number[] {
    return this.buildTicks(this.pageHeight);
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get activeFont(): string {
    return this.selectedElement?.fontFamily || 'Arial';
  }

  get activeFontSize(): number {
    return this.selectedElement?.fontSize || 12;
  }

  get fillColor(): string {
    const color = this.selectedElement?.backgroundColor;
    return !color || color === 'transparent' ? '#ffffff' : color;
  }

  get propertyTitle(): string {
    if (this.selectedElement) {
      const labels: Record<string, string> = {
        label: 'Etiqueta',
        text: 'Campo de texto',
        field: 'Campo de dato',
        number: 'Número',
        date: 'Fecha',
        image: 'Imagen',
        line: 'Línea',
        rectangle: 'Rectángulo',
        checkbox: 'Casilla',
        table: 'Tabla'
      };
      return labels[this.selectedElement.type] || this.selectedElement.type;
    }
    return this.bandLabel;
  }

  get bandLabel(): string {
    return this.bands.find(band => band.key === this.selectedBand)?.label || 'Banda';
  }

  get paperLabel(): string {
    const size = this.pageSetup.size === 'Letter' ? 'Carta' : 'A4';
    const orientation = this.pageSetup.orientation === 'landscape' ? 'Horizontal' : 'Vertical';
    return `${size} ${orientation}  ${this.canvasWidth}x${this.pageHeight}`;
  }

  get statusText(): string {
    const pointer = `X:${this.mouseX}  Y:${this.mouseY}`;
    if (this.selectedElement) {
      return `${this.propertyTitle}  ${pointer}  ${this.selectedElement.width}x${this.selectedElement.height}  ${this.paperLabel}  Zoom ${this.zoom}%`;
    }
    return `${this.bandLabel}  ${pointer}  ${this.paperLabel}  Zoom ${this.zoom}%`;
  }

  get filteredObjects(): ReportCatalogObject[] {
    const term = this.objectFilter.trim().toLowerCase();
    return term
      ? this.objects.filter(object => object.label.toLowerCase().includes(term) || object.name.toLowerCase().includes(term))
      : this.objects;
  }

  get filteredQueryColumns(): ReportCatalogColumn[] {
    const term = this.columnFilter.trim().toLowerCase();
    return term ? this.queryColumns.filter(column => column.name.toLowerCase().includes(term)) : this.queryColumns;
  }

  get canPaste(): boolean {
    return !!this.clipboard;
  }

  loadReport(id: number): void {
    this.loading = true;
    this.reportService.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (report) => {
        this.applyReport(report);
        this.loading = false;
        this.refreshFields();
      },
      error: () => {
        this.error = 'No se pudo cargar el reporte';
        this.loading = false;
      }
    });
  }

  save(): void {
    if (!this.name.trim()) {
      this.error = 'El nombre del reporte es obligatorio';
      return;
    }

    this.saving = true;
    this.error = null;
    const payload = {
      name: this.name.trim(),
      category: this.category,
      page_setup: this.pageSetup,
      layout_json: this.layout,
      parameters_json: this.parameters,
      queries_json: this.queries
    };

    const request = this.reportId
      ? this.reportService.update(this.reportId, payload)
      : this.reportService.create(payload);

    request.pipe(takeUntil(this.destroy$)).subscribe({
      next: (report) => {
        this.saving = false;
        this.dirty = false;
        this.reportId = report.id;
        this.router.navigate(['/templates/reports/edit', report.id], { replaceUrl: true });
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.error?.message || 'No se pudo guardar el reporte';
      }
    });
  }

  cancel(): void {
    if (this.dirty && !confirm('Hay cambios sin guardar. ¿Cerrar de todos modos?')) {
      return;
    }
    this.router.navigate(['/templates/list']);
  }

  downloadPdf(): void {
    this.reportService.downloadPdfDraft({
      name: this.name,
      category: this.category,
      page_setup: this.pageSetup,
      layout_json: this.layout,
      parameters_json: this.parameters,
      queries_json: this.queries,
      parameters: this.previewValues
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${(this.name || 'reporte').replace(/\s+/g, '_')}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.error = 'No se pudo descargar el PDF';
      }
    });
  }

  undo(): void {
    const previous = this.undoStack.pop();
    if (!previous) {
      return;
    }
    this.redoStack.push(JSON.stringify(this.layout));
    this.layout = JSON.parse(previous);
    this.selectedElement = null;
    this.dirty = true;
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) {
      return;
    }
    this.undoStack.push(JSON.stringify(this.layout));
    this.layout = JSON.parse(next);
    this.selectedElement = null;
    this.dirty = true;
  }

  openPreview(): void {
    this.previewValues = {};
    this.parameters.forEach(parameter => {
      this.previewValues[parameter.name] = parameter.defaultValue || '';
    });
    this.view = 'preview';
    this.runPreview();
  }

  runPreview(): void {
    this.reportService.previewDraft({
      name: this.name,
      category: this.category,
      page_setup: this.pageSetup,
      layout_json: this.layout,
      parameters_json: this.parameters,
      queries_json: this.queries,
      parameters: this.previewValues
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (html) => {
        this.previewHtml = this.sanitizer.bypassSecurityTrustHtml(html);
        this.view = 'preview';
      },
      error: (err) => {
        this.error = err?.error?.error?.message || 'No se pudo generar la vista previa';
      }
    });
  }

  toggleMenu(id: string): void {
    this.openMenu = this.openMenu === id ? null : id;
  }

  closeMenus(): void {
    this.openMenu = null;
    this.contextMenu = null;
  }

  runMenu(action: string): void {
    this.openMenu = null;
    const actions: Record<string, () => void> = {
      save: () => this.save(),
      preview: () => this.openPreview(),
      pdf: () => this.downloadPdf(),
      close: () => this.cancel(),
      undo: () => this.undo(),
      redo: () => this.redo(),
      copy: () => this.copySelected(),
      paste: () => this.pasteClipboard(),
      duplicate: () => this.duplicateSelected(),
      front: () => this.bringToFront(),
      back: () => this.sendToBack(),
      delete: () => this.deleteSelected(),
      design: () => this.view = 'design',
      zoom75: () => this.zoom = 75,
      zoom100: () => this.zoom = 100,
      zoom125: () => this.zoom = 125,
      grid: () => this.showGrid = !this.showGrid,
      snap: () => this.snapToGrid = !this.snapToGrid,
      bold: () => this.toggleBold(),
      italic: () => this.toggleItalic(),
      underline: () => this.toggleUnderline(),
      alignLeft: () => this.setAlign('left'),
      alignCenter: () => this.setAlign('center'),
      alignRight: () => this.setAlign('right'),
      bandLeft: () => this.alignToBand('left'),
      bandCenter: () => this.alignToBand('center'),
      bandRight: () => this.alignToBand('right'),
      parameters: () => this.showParameters = true,
      queries: () => this.openQueries()
    };
    actions[action]?.();
  }

  changeZoom(delta: number): void {
    this.zoom = Math.min(160, Math.max(50, this.zoom + delta));
  }

  toggleNode(id: string): void {
    this.expanded[id] = !this.expanded[id];
  }

  filteredFields(fields: ReportCatalogColumn[]): ReportCatalogColumn[] {
    const term = this.fieldFilter.trim().toLowerCase();
    return term ? fields.filter(field => field.name.toLowerCase().includes(term)) : fields;
  }

  openQueries(): void {
    this.showQueries = true;
    if (!this.objects.length) {
      this.onQuerySourceChange();
    }
  }

  selectBand(band: ReportBandKey): void {
    this.selectedBand = band;
  }

  markDirty(): void {
    this.dirty = true;
  }

  get contentWidth(): number {
    return Math.max(80, this.canvasWidth - this.pageSetup.marginLeft - this.pageSetup.marginRight);
  }

  onPageSetupChange(): void {
    this.pageSetup.size = this.normalizeSize(this.pageSetup.size);
    this.pageSetup.orientation = this.pageSetup.orientation === 'landscape' ? 'landscape' : 'portrait';
    this.pageSetup.marginTop = this.clampMargin(this.pageSetup.marginTop, this.pageHeight);
    this.pageSetup.marginBottom = this.clampMargin(this.pageSetup.marginBottom, this.pageHeight);
    this.pageSetup.marginLeft = this.clampMargin(this.pageSetup.marginLeft, this.canvasWidth);
    this.pageSetup.marginRight = this.clampMargin(this.pageSetup.marginRight, this.canvasWidth);
    if (this.pageSetup.marginLeft + this.pageSetup.marginRight > this.canvasWidth - 80) {
      this.pageSetup.marginRight = Math.max(0, this.canvasWidth - 80 - this.pageSetup.marginLeft);
    }
    if (this.pageSetup.marginTop + this.pageSetup.marginBottom > this.pageHeight - 80) {
      this.pageSetup.marginBottom = Math.max(0, this.pageHeight - 80 - this.pageSetup.marginTop);
    }
    this.markDirty();
    if (this.view === 'preview') {
      this.runPreview();
    }
  }

  onBandMouseDown(band: ReportBandKey, event: MouseEvent): void {
    this.selectedBand = band;
    if (this.activeTool === 'select') {
      this.selectedElement = null;
      return;
    }

    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const scale = this.zoom / 100;
    const x = this.snap(Math.max(0, Math.round((event.clientX - rect.left) / scale)));
    const y = this.snap(Math.max(0, Math.round((event.clientY - rect.top) / scale)));
    this.placeElement(band, this.activeTool, x, y);
    this.activeTool = 'select';
  }

  selectElement(element: ReportElement, event: MouseEvent): void {
    event.stopPropagation();
    this.selectedElement = element;
  }

  onPaletteDrag(type: ReportElementType, event: DragEvent): void {
    this.dragPayload = { kind: 'palette', type };
    event.dataTransfer?.setData('text/plain', type);
  }

  onFieldDrag(field: string, event: DragEvent): void {
    this.dragPayload = { kind: 'field', field };
    event.dataTransfer?.setData('text/plain', field);
  }

  onParameterDrag(parameter: string, event: DragEvent): void {
    this.dragPayload = { kind: 'parameter', parameter };
    event.dataTransfer?.setData('text/plain', parameter);
  }

  allowDrop(event: DragEvent): void {
    event.preventDefault();
  }

  onBandDrop(band: ReportBandKey, event: DragEvent): void {
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const scale = this.zoom / 100;
    const x = this.snap(Math.max(0, Math.round((event.clientX - rect.left) / scale)));
    const y = this.snap(Math.max(0, Math.round((event.clientY - rect.top) / scale)));

    this.selectedBand = band;

    if (this.dragPayload?.kind === 'field' && this.dragPayload.field) {
      const element = createElement('field', x, y);
      element.field = this.dragPayload.field;
      element.text = this.dragPayload.field;
      this.pushUndo();
      this.layout.bands[band].elements.push(element);
      this.fitBandToElement(band, element);
      this.selectedElement = element;
    } else if (this.dragPayload?.kind === 'parameter' && this.dragPayload.parameter) {
      const element = createElement('field', x, y);
      element.parameter = this.dragPayload.parameter;
      element.text = this.dragPayload.parameter;
      this.pushUndo();
      this.layout.bands[band].elements.push(element);
      this.fitBandToElement(band, element);
      this.selectedElement = element;
    } else if (this.dragPayload?.kind === 'palette' && this.dragPayload.type) {
      this.placeElement(band, this.dragPayload.type, x, y);
    }

    this.dragPayload = null;
  }

  startMove(element: ReportElement, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedElement = element;
    this.editingId = null;
    this.pushUndo();
    this.moving = {
      element,
      startX: event.clientX,
      startY: event.clientY,
      origX: element.x,
      origY: element.y
    };
  }

  startResize(element: ReportElement, event: MouseEvent, handle: ResizeHandle = 'se'): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedElement = element;
    this.pushUndo();
    this.resizing = {
      element,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      origX: element.x,
      origY: element.y,
      origW: element.width,
      origH: element.height
    };
  }

  startBandResize(band: ReportBandKey, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedBand = band;
    this.selectedElement = null;
    this.pushUndo();
    this.bandResizing = {
      band,
      startY: event.clientY,
      origH: this.layout.bands[band].height
    };
  }

  startEdit(element: ReportElement, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (element.type === 'label' || element.type === 'text' || element.type === 'checkbox') {
      this.editingId = element.id;
      this.selectedElement = element;
    }
  }

  onCanvasScroll(event: Event): void {
    const canvas = event.target as HTMLElement;
    this.canvasScrollLeft = canvas.scrollLeft;
    this.canvasScrollTop = canvas.scrollTop;
  }

  onBandPointer(band: ReportBandKey, event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const scale = this.zoom / 100;
    this.mouseX = Math.max(0, Math.round((event.clientX - rect.left) / scale));
    this.mouseY = Math.max(0, Math.round((event.clientY - rect.top) / scale));
    this.selectedBand = band;
  }

  openContextMenu(element: ReportElement, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedElement = element;
    this.contextMenu = { x: event.clientX, y: event.clientY };
  }

  @HostListener('document:mousemove', ['$event'])
  onMouseMove(event: MouseEvent): void {
    const scale = this.zoom / 100;
    if (this.moving) {
      this.moving.element.x = this.snap(Math.max(0, Math.round(this.moving.origX + (event.clientX - this.moving.startX) / scale)));
      this.moving.element.y = this.snap(Math.max(0, Math.round(this.moving.origY + (event.clientY - this.moving.startY) / scale)));
      this.guideX = this.moving.element.x;
      this.guideY = this.moving.element.y;
    }
    if (this.resizing) {
      this.applyResize(event, scale);
    }
    if (this.bandResizing) {
      this.layout.bands[this.bandResizing.band].height = Math.max(20, Math.round(this.bandResizing.origH + (event.clientY - this.bandResizing.startY) / scale));
    }
  }

  @HostListener('document:mouseup')
  onMouseUp(): void {
    this.moving = null;
    this.resizing = null;
    this.bandResizing = null;
    this.guideX = null;
    this.guideY = null;
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.save();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.undo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && this.selectedElement && !typing) {
      event.preventDefault();
      this.copySelected();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v' && !typing) {
      event.preventDefault();
      this.pasteClipboard();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && this.selectedElement && !typing) {
      event.preventDefault();
      this.duplicateSelected();
      return;
    }
    if (!typing && this.selectedElement && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      this.pushUndo();
      if (event.key === 'ArrowLeft') this.selectedElement.x = Math.max(0, this.selectedElement.x - step);
      if (event.key === 'ArrowRight') this.selectedElement.x += step;
      if (event.key === 'ArrowUp') this.selectedElement.y = Math.max(0, this.selectedElement.y - step);
      if (event.key === 'ArrowDown') this.selectedElement.y += step;
      this.dirty = true;
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedElement && !typing) {
      this.deleteSelected();
    }
  }

  copySelected(): void {
    if (!this.selectedElement) {
      return;
    }
    this.clipboard = JSON.parse(JSON.stringify(this.selectedElement));
  }

  pasteClipboard(): void {
    if (!this.clipboard) {
      return;
    }
    this.pushUndo();
    const copy = JSON.parse(JSON.stringify(this.clipboard)) as ReportElement;
    copy.id = `el_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    copy.x += 12;
    copy.y += 12;
    this.layout.bands[this.selectedBand].elements.push(copy);
    this.selectedElement = copy;
    this.dirty = true;
  }

  duplicateSelected(): void {
    this.copySelected();
    this.pasteClipboard();
  }

  bringToFront(): void {
    this.reorderSelected(true);
  }

  sendToBack(): void {
    this.reorderSelected(false);
  }

  setBandBackground(color: string): void {
    this.layout.bands[this.selectedBand].backgroundColor = color;
    this.dirty = true;
  }

  setTableColumns(element: ReportElement, value: string): void {
    element.columns = value.split(',').map(column => column.trim()).filter(Boolean);
    this.dirty = true;
  }

  alignToBand(align: 'left' | 'center' | 'right'): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    if (align === 'left') {
      this.selectedElement.x = 8;
    } else if (align === 'center') {
      this.selectedElement.x = Math.max(0, Math.round((this.contentWidth - this.selectedElement.width) / 2));
    } else {
      this.selectedElement.x = Math.max(0, this.contentWidth - this.selectedElement.width - 8);
    }
    this.dirty = true;
  }

  insertField(field: string): void {
    const y = 8 + this.layout.bands[this.selectedBand].elements.length * 22;
    const element = createElement('field', 16, y);
    element.field = field;
    element.text = field;
    this.pushUndo();
    this.layout.bands[this.selectedBand].elements.push(element);
    this.fitBandToElement(this.selectedBand, element);
    this.selectedElement = element;
    this.dirty = true;
  }

  insertParameter(parameter: string): void {
    const y = 8 + this.layout.bands[this.selectedBand].elements.length * 22;
    const element = createElement('field', 16, y);
    element.parameter = parameter;
    element.text = parameter;
    this.pushUndo();
    this.layout.bands[this.selectedBand].elements.push(element);
    this.fitBandToElement(this.selectedBand, element);
    this.selectedElement = element;
    this.dirty = true;
  }

  pickObject(object: ReportCatalogObject): void {
    this.onQueryObjectKeyChange(this.objectKey(object));
  }

  selectAllColumns(): void {
    this.draftQuery.columns = this.queryColumns.map(column => column.name);
  }

  clearColumns(): void {
    this.draftQuery.columns = [];
  }

  deleteSelected(): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    for (const band of this.bands) {
      this.layout.bands[band.key].elements = this.layout.bands[band.key].elements.filter(el => el.id !== this.selectedElement?.id);
    }
    this.selectedElement = null;
  }

  setFontFamily(font: string): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.fontFamily = font;
  }

  setFontSize(size: number): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.fontSize = size;
  }

  toggleBold(): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.fontWeight = this.selectedElement.fontWeight === 'bold' ? 'normal' : 'bold';
  }

  toggleItalic(): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.fontStyle = this.selectedElement.fontStyle === 'italic' ? 'normal' : 'italic';
  }

  toggleUnderline(): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.textDecoration = this.selectedElement.textDecoration === 'underline' ? 'none' : 'underline';
  }

  setAlign(align: 'left' | 'center' | 'right'): void {
    if (!this.selectedElement) {
      return;
    }
    this.pushUndo();
    this.selectedElement.textAlign = align;
  }

  setColor(color: string): void {
    if (!this.selectedElement) {
      return;
    }
    this.selectedElement.color = color;
    this.dirty = true;
  }

  setBackground(color: string): void {
    if (!this.selectedElement) {
      return;
    }
    this.selectedElement.backgroundColor = color;
    this.dirty = true;
  }

  addParameter(): void {
    if (!this.draftParameter.name.trim()) {
      return;
    }
    this.parameters = [...this.parameters, { ...this.draftParameter, options: this.draftParameter.options || [] }];
    this.draftParameter = this.emptyParameter();
    this.dirty = true;
  }

  removeParameter(name: string): void {
    this.parameters = this.parameters.filter(parameter => parameter.name !== name);
    this.dirty = true;
  }

  onQuerySourceChange(): void {
    this.draftQuery.object = '';
    this.draftQuery.schema = null;
    this.draftQuery.columns = [];
    this.queryColumns = [];
    this.reportService.getObjects(this.draftQuery.source).pipe(takeUntil(this.destroy$)).subscribe(objects => this.objects = objects);
  }

  get queryObjectKey(): string {
    return this.draftQuery.object ? `${this.draftQuery.schema || ''}::${this.draftQuery.object}` : '';
  }

  objectKey(object: ReportCatalogObject): string {
    return `${object.schema || ''}::${object.name}`;
  }

  onQueryObjectKeyChange(key: string): void {
    const [schema, name] = key.split('::');
    this.draftQuery.schema = schema || null;
    this.draftQuery.object = name || '';
    this.onQueryObjectChange();
  }

  onQueryObjectChange(): void {
    if (!this.draftQuery.object) {
      this.queryColumns = [];
      return;
    }
    this.reportService.getColumns(this.draftQuery.source, this.draftQuery.object, this.draftQuery.schema)
      .pipe(takeUntil(this.destroy$))
      .subscribe(columns => {
        this.queryColumns = columns;
        if (!this.draftQuery.columns.length) {
          this.draftQuery.columns = columns.map(column => column.name);
        }
      });
  }

  toggleQueryColumn(column: string): void {
    if (this.draftQuery.columns.includes(column)) {
      this.draftQuery.columns = this.draftQuery.columns.filter(item => item !== column);
    } else {
      this.draftQuery.columns = [...this.draftQuery.columns, column];
    }
  }

  addQueryFilter(): void {
    this.draftQuery.filters = [...this.draftQuery.filters, { column: '', parameter: '' }];
  }

  addQuery(): void {
    if (!this.draftQuery.name.trim() || !this.draftQuery.object) {
      return;
    }
    const saved = { ...this.draftQuery, id: this.draftQuery.id || `q_${Date.now()}` };
    const index = this.queries.findIndex(query => query.id === saved.id);
    if (index >= 0) {
      this.queries = this.queries.map((query, current) => current === index ? saved : query);
    } else {
      this.queries = [...this.queries, saved];
    }
    this.expanded[saved.id] = true;
    this.draftQuery = this.emptyQuery();
    this.refreshFields();
    this.dirty = true;
  }

  removeQuery(id: string): void {
    this.queries = this.queries.filter(query => query.id !== id);
    this.refreshFields();
    this.dirty = true;
  }

  editQuery(query: ReportQuery): void {
    this.showQueries = true;
    this.draftQuery = JSON.parse(JSON.stringify(query));
    this.reportService.getObjects(query.source).pipe(takeUntil(this.destroy$)).subscribe(objects => {
      this.objects = objects;
      this.onQueryObjectChange();
    });
  }

  elementLabel(element: ReportElement): string {
    if (element.field) {
      return `[${element.field}]`;
    }
    if (element.parameter) {
      return `{${element.parameter}}`;
    }
    if (element.type === 'checkbox') {
      return `☐ ${element.text || ''}`;
    }
    if (element.type === 'table') {
      return 'Tabla';
    }
    if (element.type === 'image') {
      return 'Imagen';
    }
    return element.text || element.type;
  }

  private placeElement(band: ReportBandKey, type: ReportElementType, x: number, y: number): void {
    this.pushUndo();
    const element = createElement(type, x, y);
    if (type === 'table' && this.queries[0]) {
      element.query = this.queries[0].name;
      element.columns = [...this.queries[0].columns];
      element.width = Math.min(this.contentWidth - 16, Math.max(element.width, 420));
    }
    this.layout.bands[band].elements.push(element);
    this.fitBandToElement(band, element);
    this.selectedElement = element;
    this.selectedBand = band;
  }

  private fitBandToElement(band: ReportBandKey, element: ReportElement): void {
    const needed = element.y + element.height + 8;
    if (this.layout.bands[band].height < needed) {
      this.layout.bands[band].height = needed;
    }
  }

  private applyReport(report: ReportDefinition): void {
    this.name = report.name;
    this.category = report.category;
    this.pageSetup = { ...createDefaultPageSetup(), ...(report.page_setup || {}) };
    this.pageSetup.size = this.normalizeSize(this.pageSetup.size);
    this.pageSetup.orientation = this.pageSetup.orientation === 'landscape' ? 'landscape' : 'portrait';
    this.pageSetup.marginTop = this.clampMargin(this.pageSetup.marginTop, this.pageHeight);
    this.pageSetup.marginBottom = this.clampMargin(this.pageSetup.marginBottom, this.pageHeight);
    this.pageSetup.marginLeft = this.clampMargin(this.pageSetup.marginLeft, this.canvasWidth);
    this.pageSetup.marginRight = this.clampMargin(this.pageSetup.marginRight, this.canvasWidth);
    this.layout = report.layout_json?.bands ? report.layout_json : createDefaultLayout();
    this.parameters = report.parameters_json || [];
    this.queries = report.queries_json || [];
    this.queries.forEach(query => this.expanded[query.id] = true);
    this.dirty = false;
  }

  private refreshFields(): void {
    this.queryFieldGroups = [];
    this.availableFields = [];
    if (!this.queries.length) {
      return;
    }

    this.queries.forEach(query => {
      this.reportService.getColumns(query.source, query.object, query.schema)
        .pipe(takeUntil(this.destroy$))
        .subscribe(columns => {
          const fields = query.columns.length
            ? columns.filter(column => query.columns.includes(column.name))
            : columns;
          this.queryFieldGroups = [
            ...this.queryFieldGroups.filter(group => group.query.id !== query.id),
            { query, fields }
          ];
          if (query.id === this.queries[0]?.id) {
            this.availableFields = fields;
          }
        });
    });
  }

  private reorderSelected(front: boolean): void {
    if (!this.selectedElement) {
      return;
    }
    for (const band of this.bands) {
      const elements = this.layout.bands[band.key].elements;
      const index = elements.findIndex(element => element.id === this.selectedElement?.id);
      if (index < 0) {
        continue;
      }
      this.pushUndo();
      const [element] = elements.splice(index, 1);
      if (front) {
        elements.push(element);
      } else {
        elements.unshift(element);
      }
      this.selectedElement = element;
      return;
    }
  }

  private pushUndo(): void {
    this.undoStack.push(JSON.stringify(this.layout));
    this.redoStack = [];
    this.dirty = true;
    if (this.undoStack.length > 40) {
      this.undoStack.shift();
    }
  }

  private normalizeSize(size: string | undefined): 'A4' | 'Letter' {
    const value = (size || '').toLowerCase();
    return value === 'letter' || value === 'carta' ? 'Letter' : 'A4';
  }

  private clampMargin(value: number, pageSize: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return 0;
    }
    return Math.max(0, Math.min(Math.round(parsed), Math.max(0, pageSize - 80)));
  }

  private snap(value: number): number {
    return this.snapToGrid ? Math.round(value / 5) * 5 : value;
  }

  private applyResize(event: MouseEvent, scale: number): void {
    if (!this.resizing) {
      return;
    }
    const dx = Math.round((event.clientX - this.resizing.startX) / scale);
    const dy = Math.round((event.clientY - this.resizing.startY) / scale);
    const handle = this.resizing.handle;
    let x = this.resizing.origX;
    let y = this.resizing.origY;
    let width = this.resizing.origW;
    let height = this.resizing.origH;

    if (handle.includes('e')) width = this.resizing.origW + dx;
    if (handle.includes('s')) height = this.resizing.origH + dy;
    if (handle.includes('w')) {
      x = this.resizing.origX + dx;
      width = this.resizing.origW - dx;
    }
    if (handle.includes('n')) {
      y = this.resizing.origY + dy;
      height = this.resizing.origH - dy;
    }

    this.resizing.element.x = this.snap(Math.max(0, x));
    this.resizing.element.y = this.snap(Math.max(0, y));
    this.resizing.element.width = this.snap(Math.max(16, width));
    this.resizing.element.height = this.snap(Math.max(8, height));
  }

  private buildTicks(size: number): number[] {
    const ticks: number[] = [];
    for (let value = 0; value <= size; value += 50) {
      ticks.push(value);
    }
    return ticks;
  }

  private emptyParameter(): ReportParameter {
    return { name: '', label: '', type: 'string', required: false, defaultValue: '', help: '', options: [] };
  }

  private emptyQuery(): ReportQuery {
    return { id: '', name: 'principal', source: 'mysql', schema: null, object: '', columns: [], filters: [] };
  }
}

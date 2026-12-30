export type ReportBandKey = 'pageHeader' | 'reportHeader' | 'detail' | 'reportFooter' | 'pageFooter';

export type ReportElementType =
  | 'label'
  | 'text'
  | 'field'
  | 'number'
  | 'date'
  | 'image'
  | 'line'
  | 'rectangle'
  | 'checkbox'
  | 'table';

export interface ReportPageSetup {
  size: 'A4' | 'Letter';
  orientation: 'portrait' | 'landscape';
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
}

export interface ReportElement {
  id: string;
  type: ReportElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  field?: string;
  parameter?: string;
  src?: string;
  query?: string;
  columns?: string[];
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  backgroundColor?: string;
  borderWidth?: number;
  borderColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  textDecoration?: string;
  padding?: number;
  format?: string;
}

export interface ReportBand {
  height: number;
  elements: ReportElement[];
  backgroundColor?: string;
}

export interface ReportLayout {
  bands: Record<ReportBandKey, ReportBand>;
}

export interface ReportParameter {
  name: string;
  label: string;
  type: 'string' | 'number' | 'date' | 'list';
  required: boolean;
  defaultValue: string;
  help: string;
  options: string[];
}

export interface ReportQueryFilter {
  column: string;
  parameter: string;
}

export interface ReportQuery {
  id: string;
  name: string;
  source: 'mysql' | 'fabric';
  schema: string | null;
  object: string;
  columns: string[];
  filters: ReportQueryFilter[];
}

export interface ReportDefinition {
  id: number;
  name: string;
  category: string;
  page_setup: ReportPageSetup;
  layout_json: ReportLayout;
  parameters_json: ReportParameter[];
  queries_json: ReportQuery[];
  created_at: string;
  updated_at: string;
  created_by: number;
  creator?: {
    id: number;
    name: string;
    email: string;
  };
}

export interface ReportCatalogSource {
  id: 'mysql' | 'fabric';
  name: string;
  description: string;
}

export interface ReportCatalogObject {
  name: string;
  schema: string | null;
  label: string;
  type: 'table' | 'view';
}

export interface ReportCatalogColumn {
  name: string;
  type: string;
  nullable: boolean;
}

export const REPORT_BANDS: { key: ReportBandKey; label: string; short: string }[] = [
  { key: 'pageHeader', label: 'Encabezado de página', short: 'Enc. página' },
  { key: 'reportHeader', label: 'Encabezado de reporte', short: 'Enc. reporte' },
  { key: 'detail', label: 'Detalle', short: 'Detalle' },
  { key: 'reportFooter', label: 'Pie de reporte', short: 'Pie reporte' },
  { key: 'pageFooter', label: 'Pie de página', short: 'Pie página' }
];

export const REPORT_PALETTE: { type: ReportElementType; label: string; icon: string }[] = [
  { type: 'label', label: 'Etiqueta', icon: 'bi-fonts' },
  { type: 'text', label: 'Campo de texto', icon: 'bi-textarea-t' },
  { type: 'field', label: 'Campo de dato', icon: 'bi-input-cursor-text' },
  { type: 'number', label: 'Número', icon: 'bi-123' },
  { type: 'date', label: 'Fecha', icon: 'bi-calendar3' },
  { type: 'image', label: 'Imagen', icon: 'bi-image' },
  { type: 'checkbox', label: 'Casilla', icon: 'bi-check2-square' },
  { type: 'table', label: 'Tabla', icon: 'bi-table' },
  { type: 'line', label: 'Línea', icon: 'bi-slash-lg' },
  { type: 'rectangle', label: 'Rectángulo', icon: 'bi-square' }
];

export function createDefaultPageSetup(): ReportPageSetup {
  return {
    size: 'A4',
    orientation: 'portrait',
    marginTop: 20,
    marginRight: 20,
    marginBottom: 20,
    marginLeft: 20
  };
}

export function createDefaultLayout(): ReportLayout {
  const title = createElement('label', 24, 28);
  title.text = 'Nuevo reporte';
  title.width = 420;
  title.height = 28;
  title.fontSize = 18;
  title.fontWeight = 'bold';

  return {
    bands: {
      pageHeader: { height: 72, elements: [] },
      reportHeader: { height: 96, elements: [title] },
      detail: { height: 36, elements: [] },
      reportFooter: { height: 56, elements: [] },
      pageFooter: { height: 40, elements: [] }
    }
  };
}

export function createElement(type: ReportElementType, x: number, y: number): ReportElement {
  const defaults: Record<ReportElementType, Partial<ReportElement>> = {
    label: { width: 140, height: 20, text: 'Etiqueta' },
    text: { width: 180, height: 22, text: 'Texto' },
    field: { width: 140, height: 20, text: '', field: '' },
    number: { width: 80, height: 20, field: '' },
    date: { width: 100, height: 20, field: '' },
    image: { width: 80, height: 50, src: '' },
    line: { width: 200, height: 8, borderWidth: 1, borderColor: '#000000' },
    rectangle: { width: 120, height: 40, borderWidth: 1, borderColor: '#000000' },
    checkbox: { width: 140, height: 20, text: 'Opción' },
    table: { width: 520, height: 80, columns: [] }
  };

  return {
    id: `el_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    type,
    x,
    y,
    fontFamily: 'Arial',
    fontSize: 11,
    fontWeight: 'normal',
    fontStyle: 'normal',
    color: '#000000',
    backgroundColor: 'transparent',
    borderWidth: type === 'rectangle' || type === 'line' ? 1 : 0,
    borderColor: '#000000',
    textAlign: 'left',
    textDecoration: 'none',
    padding: 1,
    format: type === 'number' ? '#,##0.00' : (type === 'date' ? 'd/m/Y' : ''),
    width: 120,
    height: 20,
    ...defaults[type]
  };
}

import * as ExcelJS from 'exceljs';
import {
  GLPI_CATEGORIA_NIVEL_MAX,
  GlpiCategoriaNodo,
  GlpiPrioridad
} from '../interfaces/glpi-plantilla.interface';

export const GLPI_EXCEL_MAX_BYTES = 2 * 1024 * 1024;
const GLPI_EXCEL_MAX_DESCOMPRIMIDO = 8 * 1024 * 1024;
const GLPI_EXCEL_MAX_FILAS = 3000;
const GLPI_EXCEL_MAX_COLUMNAS = 30;
const GLPI_EXCEL_MAX_ENTRADAS_ZIP = 80;

export interface GlpiExcelCarga {
  departamento: string;
  nivelesMaximos: number;
  ejemploRuta: string;
  hojas: number;
  categorias: GlpiCategoriaNodo[];
}

export interface GlpiExcelCargaError {
  mensaje: string;
}

interface EncabezadoExcel {
  fila: number;
  colDepartamento: number | null;
  colCategoria: number;
  colPrioridad: number;
}

interface BorradorNodo {
  nombre: string;
  prioridad: GlpiPrioridad;
  hijas: Map<string, BorradorNodo>;
}

export async function parseGlpiCategoriasExcel(
  buffer: ArrayBuffer
): Promise<GlpiExcelCarga | GlpiExcelCargaError> {
  const contenido = validarContenidoXlsx(buffer);
  if (contenido) {
    return { mensaje: contenido };
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Buffer);

  for (const hoja of workbook.worksheets) {
    const encabezado = buscarEncabezado(hoja);
    if (!encabezado) {
      continue;
    }
    return leerHoja(hoja, encabezado);
  }

  return {
    mensaje: 'No encontré las columnas Categoría y Prioridad. Usa el Excel de categorías del área.'
  };
}

export function esCargaExcel(resultado: GlpiExcelCarga | GlpiExcelCargaError): resultado is GlpiExcelCarga {
  return 'categorias' in resultado;
}

function leerHoja(hoja: ExcelJS.Worksheet, encabezado: EncabezadoExcel): GlpiExcelCarga | GlpiExcelCargaError {
  const columnasCategoria: number[] = [];
  for (let columna = encabezado.colCategoria; columna < encabezado.colPrioridad; columna++) {
    columnasCategoria.push(columna);
  }

  if (!columnasCategoria.length) {
    return { mensaje: 'No hay columnas de categoría antes de Prioridad.' };
  }

  if (columnasCategoria.length > GLPI_EXCEL_MAX_COLUMNAS) {
    return { mensaje: 'El Excel trae demasiadas columnas de categoría.' };
  }

  const filasDatos = hoja.rowCount - encabezado.fila;
  if (filasDatos > GLPI_EXCEL_MAX_FILAS) {
    return { mensaje: `El Excel supera ${GLPI_EXCEL_MAX_FILAS} filas. Divide el archivo antes de cargarlo.` };
  }

  const raices = new Map<string, BorradorNodo>();
  const departamentos = new Set<string>();
  let hojas = 0;
  let nivelesMaximos = 0;
  let ejemploRuta = '';
  let sinPrioridad = 0;
  let prioridadInvalida = 0;

  const ultimaFila = Math.min(hoja.rowCount, encabezado.fila + GLPI_EXCEL_MAX_FILAS);
  for (let fila = encabezado.fila + 1; fila <= ultimaFila; fila++) {
    const row = hoja.getRow(fila);
    const departamento = encabezado.colDepartamento
      ? textoCelda(row.getCell(encabezado.colDepartamento).value)
      : '';
    if (departamento) {
      departamentos.add(departamento);
    }

    const camino: string[] = [];
    for (const columna of columnasCategoria) {
      const nombre = textoCelda(row.getCell(columna).value);
      if (!nombre) {
        continue;
      }
      if (camino.length && camino[camino.length - 1] === nombre) {
        continue;
      }
      camino.push(nombre);
    }

    if (!camino.length) {
      continue;
    }

    const prioridad = mapearPrioridad(textoCelda(row.getCell(encabezado.colPrioridad).value));
    if (!prioridad) {
      if (!textoCelda(row.getCell(encabezado.colPrioridad).value)) {
        sinPrioridad++;
      } else {
        prioridadInvalida++;
      }
      continue;
    }

    insertarCamino(raices, camino, prioridad);
    hojas++;
    if (camino.length > nivelesMaximos) {
      nivelesMaximos = camino.length;
      ejemploRuta = camino.join(' > ');
    }
  }

  if (departamentos.size > 1) {
    return {
      mensaje: `El archivo trae más de un departamento (${[...departamentos].join(', ')}). Carga un Excel de un solo departamento.`
    };
  }

  if (prioridadInvalida > 0) {
    return {
      mensaje: `${prioridadInvalida} fila(s) tienen una prioridad distinta de BAJA, MEDIA, ALTA o MUY ALTA.`
    };
  }

  if (!hojas) {
    const detalle = sinPrioridad
      ? ' Las filas de categoría no traen valor en Prioridad.'
      : '';
    return { mensaje: `No encontré categorías para cargar.${detalle}` };
  }

  if (nivelesMaximos > GLPI_CATEGORIA_NIVEL_MAX) {
    return {
      mensaje: `La categoría con más jerarquía llega a ${nivelesMaximos} niveles y la plantilla admite ${GLPI_CATEGORIA_NIVEL_MAX}. Ejemplo: ${ejemploRuta}.`
    };
  }

  return {
    departamento: [...departamentos][0] ?? '',
    nivelesMaximos,
    ejemploRuta,
    hojas,
    categorias: [...raices.values()].map(aNodo)
  };
}

function buscarEncabezado(hoja: ExcelJS.Worksheet): EncabezadoExcel | null {
  const limiteFila = Math.min(hoja.rowCount, 25);
  const limiteColumna = Math.min(hoja.columnCount || 1, 20);

  for (let fila = 1; fila <= limiteFila; fila++) {
    const row = hoja.getRow(fila);
    let colDepartamento: number | null = null;
    let colCategoria: number | null = null;
    let colPrioridad: number | null = null;

    for (let columna = 1; columna <= limiteColumna; columna++) {
      const titulo = normalizar(textoCelda(row.getCell(columna).value));
      if (titulo === 'departamento') {
        colDepartamento = columna;
      } else if (titulo === 'categoria') {
        colCategoria = columna;
      } else if (titulo === 'prioridad') {
        colPrioridad = columna;
      }
    }

    if (colPrioridad && (colCategoria || colDepartamento)) {
      return {
        fila,
        colDepartamento,
        colCategoria: colCategoria ?? (colDepartamento as number) + 1,
        colPrioridad
      };
    }
  }

  return null;
}

function insertarCamino(raices: Map<string, BorradorNodo>, camino: string[], prioridad: GlpiPrioridad): void {
  let nivel = raices;
  camino.forEach((nombre, indice) => {
    const esHoja = indice === camino.length - 1;
    let nodo = nivel.get(nombre);
    if (!nodo) {
      nodo = { nombre, prioridad: esHoja ? prioridad : 'baja', hijas: new Map() };
      nivel.set(nombre, nodo);
    } else if (esHoja) {
      nodo.prioridad = prioridad;
    }
    nivel = nodo.hijas;
  });
}

function aNodo(nodo: BorradorNodo): GlpiCategoriaNodo {
  return {
    nombre: nodo.nombre,
    prioridad: nodo.prioridad,
    hijas: [...nodo.hijas.values()].map(aNodo)
  };
}

function mapearPrioridad(valor: string): GlpiPrioridad | null {
  const texto = normalizar(valor).replace(/_/g, ' ');
  if (texto === 'muy alta' || texto === 'muyalta') {
    return 'muy_alta';
  }
  if (texto === 'alta') {
    return 'alta';
  }
  if (texto === 'media') {
    return 'media';
  }
  if (texto === 'baja') {
    return 'baja';
  }
  return null;
}

function normalizar(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function textoCelda(valor: ExcelJS.CellValue): string {
  if (valor == null) {
    return '';
  }
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean') {
    return String(valor).replace(/\s+/g, ' ').trim();
  }
  if (valor instanceof Date) {
    return '';
  }
  if (typeof valor === 'object') {
    if ('richText' in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text ?? '').join('').replace(/\s+/g, ' ').trim();
    }
    if ('text' in valor && typeof valor.text === 'string') {
      return valor.text.replace(/\s+/g, ' ').trim();
    }
    if ('result' in valor && valor.result != null && typeof valor.result !== 'object') {
      return String(valor.result).replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

function validarContenidoXlsx(buffer: ArrayBuffer): string | null {
  if (buffer.byteLength === 0) {
    return 'El archivo está vacío.';
  }
  if (buffer.byteLength > GLPI_EXCEL_MAX_BYTES) {
    return 'El Excel supera el tamaño permitido (2 MB).';
  }

  const bytes = new Uint8Array(buffer);
  if (bytes.length < 30 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return 'El archivo no es un libro de Excel (.xlsx).';
  }

  let offset = 0;
  let sinComprimir = 0;
  let entradas = 0;
  let esLibro = false;

  while (offset + 30 <= bytes.length && entradas < GLPI_EXCEL_MAX_ENTRADAS_ZIP) {
    if (bytes[offset] !== 0x50 || bytes[offset + 1] !== 0x4b || bytes[offset + 2] !== 0x03 || bytes[offset + 3] !== 0x04) {
      break;
    }

    const comprimido = leerU32(bytes, offset + 18);
    const expandido = leerU32(bytes, offset + 22);
    const largoNombre = leerU16(bytes, offset + 26);
    const largoExtra = leerU16(bytes, offset + 28);
    const inicioNombre = offset + 30;
    const finNombre = inicioNombre + largoNombre;
    if (comprimido === 0xffffffff || expandido === 0xffffffff || finNombre > bytes.length) {
      return 'El archivo Excel está dañado o usa un formato no permitido.';
    }
    if (comprimido === 0 && expandido === 0) {
      return 'El Excel no trae el tamaño de sus hojas. Guárdalo de nuevo desde Excel.';
    }

    const nombre = new TextDecoder().decode(bytes.subarray(inicioNombre, finNombre));
    if (nombre === '[Content_Types].xml' || nombre.endsWith('xl/workbook.xml')) {
      esLibro = true;
    }

    sinComprimir += expandido;
    if (sinComprimir > GLPI_EXCEL_MAX_DESCOMPRIMIDO) {
      return 'El Excel expandido supera el tamaño permitido.';
    }

    const siguiente = finNombre + largoExtra + comprimido;
    if (siguiente <= offset) {
      return 'El archivo Excel está dañado.';
    }
    offset = siguiente;
    entradas++;
  }

  if (!esLibro) {
    return 'El archivo no es un libro de Excel (.xlsx).';
  }

  return null;
}

function leerU16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function leerU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]
      | (bytes[offset + 1] << 8)
      | (bytes[offset + 2] << 16)
      | (bytes[offset + 3] << 24)) >>> 0
  );
}

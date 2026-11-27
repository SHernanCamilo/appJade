export type TipoCampoFormulario =
  | 'text'
  | 'time'
  | 'date'
  | 'datetime'
  | 'radio'
  | 'checkbox'
  | 'textarea'
  | 'tabla';

export interface CampoFormularioDef {
  key: string;
  seccion: string;
  label: string;
  tipo: TipoCampoFormulario;
  requeridoPorDefecto: boolean;
  opcionesPorDefecto?: OpcionCatalogoCampo[];
}

export interface FormularioParametrizable {
  codigo: string;
  titulo: string;
  descripcion: string;
  parametrizable: boolean;
  campos: CampoFormularioDef[];
}

export interface OpcionCatalogoCampo {
  codigo: string;
  descripcion: string;
  departamento?: string;
  municipio?: string;
}

export const CAMPOS_CATALOGO_CODIGO = ['procedimientos', 'medicamentos', 'destino1Reps', 'parentesco', 'cupsTraslado'] as const;

export const CUPS_TRASLADO_PRIMARIO_DEFECTO: OpcionCatalogoCampo[] = [
  { codigo: '601T01', descripcion: 'TRASLADO ASISTENCIAL BÁSICO TERRESTRE PRIMARIO' }
];

export const CUPS_TRASLADO_SECUNDARIO_DEFECTO: OpcionCatalogoCampo[] = [
  { codigo: '601T02', descripcion: 'TRASLADO ASISTENCIAL BÁSICO TERRESTRE SECUNDARIO' },
  { codigo: '602T02', descripcion: 'TRASLADO ASISTENCIAL MEDICALIZADO TERRESTRE SECUNDARIO' },
  { codigo: '602E02', descripcion: 'TRASLADO ASISTENCIAL MEDICALIZADO AÉREO SECUNDARIO' }
];

export function etiquetaCups(op: OpcionCatalogoCampo): string {
  const codigo = (op.codigo ?? '').trim();
  const descripcion = (op.descripcion ?? '').trim();
  if (!codigo) {
    return descripcion;
  }
  if (!descripcion || descripcion.toLocaleLowerCase('es').startsWith(codigo.toLocaleLowerCase('es'))) {
    return descripcion || codigo;
  }
  return `${codigo} - ${descripcion}`;
}

/** Lista inicial de parentesco. En parámetros se puede agregar, quitar o renombrar. */
export const PARENTESCO_DEFECTO: OpcionCatalogoCampo[] = [
  { codigo: 'pareja', descripcion: 'Parej@' },
  { codigo: 'esposo', descripcion: 'Espos@' },
  { codigo: 'madre', descripcion: 'Madre' },
  { codigo: 'padre', descripcion: 'Padre' },
  { codigo: 'hijo', descripcion: 'Hij@' },
  { codigo: 'hermano', descripcion: 'Herman@' },
  { codigo: 'abuelo', descripcion: 'Abuel@' },
  { codigo: 'nieto', descripcion: 'Niet@' },
  { codigo: 'tio', descripcion: 'Tí@' },
  { codigo: 'sobrino', descripcion: 'Sobrin@' },
  { codigo: 'primo', descripcion: 'Prim@' },
  { codigo: 'suegro', descripcion: 'Suegr@' },
  { codigo: 'cunado', descripcion: 'Cuñad@' },
  { codigo: 'amigo', descripcion: 'Amig@' },
  { codigo: 'otro', descripcion: 'Otro' }
];

export function esCampoCatalogo(key: string): boolean {
  return (CAMPOS_CATALOGO_CODIGO as readonly string[]).includes(key);
}

export interface CampoParametro {
  key: string;
  visible: boolean;
  requerido: boolean;
  label: string;
  opciones?: OpcionCatalogoCampo[];
}

export interface CampoParametroRow extends CampoParametro {
  seccion: string;
  tipo: TipoCampoFormulario;
  opciones: OpcionCatalogoCampo[];
}

export interface FormParametrosGuardados {
  formulario: string;
  campos: CampoParametro[];
  updatedAt?: string | null;
}

function opcionesIniciales(
  key: string,
  raw: OpcionCatalogoCampo[] | null | undefined,
  porDefecto?: OpcionCatalogoCampo[]
): OpcionCatalogoCampo[] {
  if (!esCampoCatalogo(key)) {
    return [];
  }
  const guardadas = normalizarOpcionesCatalogo(raw);
  if (guardadas.length) {
    return guardadas;
  }
  if (porDefecto?.length) {
    return porDefecto.map(op => ({ ...op }));
  }
  if (key === 'parentesco') {
    return PARENTESCO_DEFECTO.map(op => ({ ...op }));
  }
  return [];
}

function normalizarOpcionesDeCampo(
  key: string,
  raw: OpcionCatalogoCampo[] | null | undefined
): OpcionCatalogoCampo[] {
  return normalizarOpcionesCatalogo(raw).map(op => {
    if (key === 'parentesco') {
      const descripcion = op.descripcion || op.codigo;
      return { codigo: op.codigo || descripcion, descripcion };
    }
    if (key === 'destino1Reps') {
      return {
        codigo: op.codigo,
        descripcion: op.descripcion,
        departamento: op.departamento ?? '',
        municipio: op.municipio ?? ''
      };
    }
    return { codigo: op.codigo, descripcion: op.descripcion };
  });
}

export function normalizarOpcionesCatalogo(
  raw: OpcionCatalogoCampo[] | null | undefined
): OpcionCatalogoCampo[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map(o => ({
      codigo: String(o?.codigo ?? '').trim(),
      descripcion: String(o?.descripcion ?? '').trim(),
      departamento: String(o?.departamento ?? '').trim(),
      municipio: String(o?.municipio ?? '').trim()
    }))
    .filter(o => o.codigo !== '' || o.descripcion !== '');
}

export function mergeCamposCatalogo(
  catalogo: CampoFormularioDef[],
  guardados: CampoParametro[] | null | undefined
): CampoParametroRow[] {
  const map = new Map((guardados ?? []).map(c => [c.key, c]));
  return catalogo.map(def => {
    const saved = map.get(def.key);
    return {
      key: def.key,
      seccion: def.seccion,
      tipo: def.tipo,
      visible: saved?.visible ?? true,
      requerido: saved?.requerido ?? def.requeridoPorDefecto,
      label: (saved?.label ?? def.label).trim() || def.label,
      opciones: opcionesIniciales(def.key, saved?.opciones, def.opcionesPorDefecto)
    };
  });
}

export function toCamposPayload(rows: CampoParametroRow[]): CampoParametro[] {
  return rows.map(row => ({
    key: row.key,
    visible: row.visible,
    requerido: row.visible ? row.requerido : false,
    label: row.label.trim(),
    ...(esCampoCatalogo(row.key)
      ? { opciones: normalizarOpcionesDeCampo(row.key, row.opciones) }
      : {})
  }));
}

export function camposAMapa(campos: CampoParametro[] | null | undefined): Map<string, CampoParametro> {
  return new Map((campos ?? []).map(c => [c.key, c]));
}

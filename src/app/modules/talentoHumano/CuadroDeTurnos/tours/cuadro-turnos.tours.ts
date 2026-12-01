import { PasoGuia } from '../../../../core/services/tour.service';

/** Ids de las guias. Si cambia el contenido de una, sube el sufijo para que vuelva a mostrarse. */
export const GUIA_CUADRO = 'cuadro-turnos-v1';
export const GUIA_CONFIG_TURNOS = 'config-turnos-v2';
export const GUIA_REPORTES = 'reportes-turnos-v1';

/** Recorrido de la pantalla principal del Cuadro de Turnos. */
export function pasosCuadro(vista: 'equipo' | 'calendario'): PasoGuia[] {
  const comunes: PasoGuia[] = [
    {
      titulo: 'Bienvenido al Cuadro de Turnos',
      descripcion: 'En tres pasos programas los turnos: 1) elige la unidad funcional, 2) elige el mes y 3) asigna los turnos del personal. Esta guía te muestra cada parte.'
    },
    {
      selector: '[data-tour="cuadro-unidad"]',
      titulo: 'Unidad funcional',
      descripcion: 'Aquí eliges la unidad que vas a programar. Si tienes varias sucursales a tu cargo, primero eliges la sucursal y luego la unidad.',
      lado: 'bottom', alinear: 'start'
    },
    {
      selector: '[data-tour="cuadro-periodo"]',
      titulo: 'Mes del cuadro',
      descripcion: 'Cambia de mes con las flechas, vuelve al mes actual con «Hoy» o toca el nombre del mes para saltar a otro año.',
      lado: 'bottom'
    },
    {
      selector: '[data-tour="cuadro-estado"]',
      titulo: 'Estado del cuadro',
      descripcion: 'Un cuadro en borrador se puede editar. Cuando está publicado, solo se admiten cambios de turno, y cuando está cerrado o bloqueado ya no se modifica.',
      lado: 'bottom'
    },
    {
      selector: '[data-tour="cuadro-vistas"]',
      titulo: 'Dos formas de ver el cuadro',
      descripcion: '«Equipo» muestra a todas las personas de la unidad en una sola tabla. «Calendario» muestra el mes de una persona, o de hasta tres a la vez.',
      lado: 'bottom', alinear: 'end'
    },
    {
      selector: '[data-tour="cuadro-kpis"]',
      titulo: 'Indicadores del mes',
      descripcion: 'Resumen rápido: horas programadas, días sin cobertura y personas que superan la jornada semanal.',
      lado: 'bottom'
    }
  ];

  const equipo: PasoGuia[] = [
    {
      selector: '[data-tour="roster-filtros"]',
      titulo: 'Busca y filtra',
      descripcion: 'Encuentra a una persona por nombre o documento, o filtra solo quienes tienen alertas de jornada. A la derecha está la leyenda de íconos y colores.',
      lado: 'bottom', alinear: 'start'
    },
    {
      selector: '[data-tour="roster-celda"]',
      titulo: 'Asigna turnos con un clic',
      descripcion: 'Cada celda es un día de una persona. El ícono indica la franja (sol: día, atardecer: tarde, luna: noche) y la taza, un descanso. Haz clic para asignar, cambiar o quitar el turno.',
      lado: 'bottom'
    },
    {
      selector: '[data-tour="roster-horas"]',
      titulo: 'Horas del mes',
      descripcion: 'Total de horas y días trabajados por persona. El triángulo amarillo avisa que alguna semana supera la jornada máxima.',
      lado: 'right'
    },
    {
      selector: '[data-tour="roster-cobertura"]',
      titulo: 'Cobertura diaria',
      descripcion: 'Cuántas personas trabajan cada día. En rojo aparecen los días hábiles sin nadie programado.',
      lado: 'top'
    }
  ];

  const calendario: PasoGuia[] = [
    {
      selector: '[data-tour="equipo-panel"]',
      titulo: 'Elige a las personas',
      descripcion: 'Marca hasta tres personas. Si eliges varias, el turno que guardes se asigna a todas a la vez.',
      lado: 'left'
    },
    {
      selector: '[data-tour="calendario"]',
      titulo: 'Calendario del mes',
      descripcion: 'Los festivos aparecen con su nombre y los domingos en amarillo. Haz doble clic en un día, o usa el lápiz, para asignar o editar su turno.',
      lado: 'top'
    }
  ];

  const cierre: PasoGuia[] = [
    {
      selector: '[data-tour="cuadro-acciones"]',
      titulo: 'Acciones del cuadro',
      descripcion: 'Descarga el formato de Excel, carga turnos de forma masiva o consulta el resumen de horas. Algunas acciones dependen de tus permisos.',
      lado: 'bottom', alinear: 'end'
    },
    {
      selector: '[data-tour="cuadro-guia"]',
      titulo: '¿Quieres repetir esta guía?',
      descripcion: 'Puedes abrirla de nuevo cuando quieras con este botón. Todos los cambios de turno quedan registrados con quién los hizo y por qué.',
      lado: 'bottom', alinear: 'end'
    }
  ];

  return [...comunes, ...(vista === 'equipo' ? equipo : calendario), ...cierre];
}

/** Recorrido de Configuración de Turnos (jornada, recargos, cierre del cuadro y festivos). */
export function pasosConfiguracion(): PasoGuia[] {
  return [
    {
      titulo: 'Configuración de turnos',
      descripcion: 'Aquí defines las reglas con las que se valida y se calcula el cuadro. Cada empresa tiene sus propios parámetros y todos tienen fecha de vigencia.'
    },
    {
      selector: '[data-tour="config-empresa"]',
      titulo: 'Empresa',
      descripcion: 'Los parámetros se guardan por empresa. Cambia la empresa aquí y todas las pestañas se actualizan.',
      lado: 'bottom', alinear: 'end'
    },
    {
      selector: '.config-tabs .p-tablist',
      titulo: 'Tres secciones',
      descripcion: 'Jornada y recargos, cierre del cuadro y festivos. Empieza siempre por la jornada.',
      lado: 'bottom', alinear: 'start'
    },
    {
      selector: '[data-tour="param-nueva"]',
      titulo: 'Configura o agrega una vigencia',
      descripcion: 'Cada vez que cambie la norma o la política de la empresa, agrega una vigencia nueva con su fecha de inicio. La anterior se cierra sola y los cuadros viejos siguen calculándose con la regla de su época.',
      lado: 'bottom', alinear: 'end'
    },
    {
      selector: '[data-tour="param-vigente"]',
      titulo: 'Jornada vigente',
      descripcion: 'La jornada máxima por día, semana y mes, los límites de horas extra y los descansos mínimos. Al asignar un turno, el cuadro avisa o bloquea el que no cumple estos valores.',
      lado: 'right'
    },
    {
      selector: '[data-tour="param-franja"]',
      titulo: 'Franja diurna y nocturna',
      descripcion: 'La barra muestra las 24 horas del día. Las horas de un turno que caen en la franja nocturna se cuentan como nocturnas; desde el 25 de diciembre de 2025 esa franja empieza a las 7:00 p. m.',
      lado: 'right'
    },
    {
      selector: '[data-tour="param-recargos"]',
      titulo: 'Recargos',
      descripcion: 'Porcentajes de recargo nocturno, horas extra y dominical o festivo. Hoy se usan en Reportes para estimar las horas con recargo de cada persona.',
      lado: 'left'
    }
  ];
}

/** Recorrido de Reportes de Turnos. */
export function pasosReportes(tab: 'resumen' | 'matriz'): PasoGuia[] {
  const comunes: PasoGuia[] = [
    {
      titulo: 'Reportes de turnos',
      descripcion: 'Consulta cuántas horas trabaja cada persona, cuántas llevan recargo y si cada día hay personal suficiente. Todo sale del cuadro de turnos del mes.'
    },
    {
      selector: '[data-tour="rep-tabs"]',
      titulo: 'Dos reportes',
      descripcion: '«Resumen de horas» muestra los totales y gráficos de una unidad. «Matriz mensual» muestra el detalle día por día y se puede exportar.',
      lado: 'bottom', alinear: 'start'
    }
  ];

  const resumen: PasoGuia[] = [
    {
      selector: '[data-tour="rep-filtros"]',
      titulo: 'Unidad y mes',
      descripcion: 'Elige la unidad funcional (agrupadas por sucursal) y el mes. El reporte se actualiza solo.',
      lado: 'bottom', alinear: 'start'
    },
    {
      selector: '[data-tour="rep-kpis"]',
      titulo: 'Indicadores',
      descripcion: 'Horas programadas, horas con recargo, posibles horas extra y días sin cobertura.',
      lado: 'bottom'
    },
    {
      selector: '[data-tour="rep-dona"]',
      titulo: 'Distribución de horas',
      descripcion: 'Qué parte del mes es ordinaria, nocturna, dominical o festiva.',
      lado: 'right'
    },
    {
      selector: '[data-tour="rep-cobertura"]',
      titulo: 'Cobertura diaria',
      descripcion: 'Cuántas personas trabajan cada día. Las barras rojas son días hábiles sin nadie programado.',
      lado: 'left'
    },
    {
      selector: '[data-tour="rep-tabla"]',
      titulo: 'Horas por persona',
      descripcion: 'Ordena por cualquier columna. «Posibles extras» son las horas que superan la jornada semanal, y al pasar el cursor sobre el aviso ves cuáles semanas.',
      lado: 'top'
    },
    {
      selector: '[data-tour="rep-exportar"]',
      titulo: 'Exporta a Excel',
      descripcion: 'Descarga esta tabla con los totales para compartirla o revisarla con nómina.',
      lado: 'bottom', alinear: 'end'
    }
  ];

  return [...comunes, ...(tab === 'resumen' ? resumen : [])];
}

import { PasoGuia } from '../../../core/services/tour.service';

export const GUIA_TALENTO_HUMANO = 'talento-humano-v1';

/** Recorrido de la pagina principal de Talento Humano y de sus modulos. */
export function pasosTalentoHumano(): PasoGuia[] {
  return [
    {
      titulo: 'Talento Humano',
      descripcion: 'Desde aquí entras a los eventos y novedades del personal y al cuadro de turnos. Solo ves los módulos a los que tienes permiso.'
    },
    {
      selector: '[data-tour="th-tarjetas"]',
      titulo: 'Módulos disponibles',
      descripcion: 'Cada tarjeta agrupa las opciones de un módulo. Haz clic en una opción para abrirla.',
      lado: 'top'
    },
    {
      selector: '[data-tour="th-tarjetas"] .menu-item',
      titulo: 'Entra a una opción',
      descripcion: 'Dentro de cada pantalla encontrarás el botón «Guía» con un recorrido propio. En el Cuadro de Turnos te explica cómo elegir la unidad, programar los turnos y revisar las horas.',
      lado: 'right'
    },
    {
      selector: '[data-tour="th-guia"]',
      titulo: 'Vuelve cuando quieras',
      descripcion: 'Este botón repite la guía de la pantalla en la que estés.',
      lado: 'bottom', alinear: 'end'
    }
  ];
}

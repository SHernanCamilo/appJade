import { Routes } from '@angular/router';
import { moduleGuard } from '../../core/guards/module.guard';

export const HERRAMIENTAS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [moduleGuard],
    loadComponent: () => import('./herramientas.component').then(m => m.HerramientasComponent),
    data: { moduleCode: 'HERR', title: 'Herramientas' }
  },
  {
    path: 'gestorProyectos',
    canActivate: [moduleGuard],
    data: { moduleCode: 'HERR-GP' },
    loadComponent: () => import('./gestorProyectos/shell/gp-shell.component').then(m => m.GpShellComponent),
    children: [
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      {
        path: 'inicio',
        loadComponent: () => import('./gestorProyectos/inicio/inicio.component').then(m => m.InicioGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-INICIO', title: 'Gestor de Proyectos - Inicio' }
      },
      {
        path: 'mis-tareas',
        loadComponent: () => import('./gestorProyectos/mis-tareas/mis-tareas.component').then(m => m.MisTareasGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-MIS', title: 'Gestor de Proyectos - Mis tareas' }
      },
      {
        path: 'tareas',
        loadComponent: () => import('./gestorProyectos/tareas/tareas.component').then(m => m.TareasGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-TAREAS', title: 'Gestor de Proyectos - Tareas del equipo' }
      },
      {
        path: 'tablero',
        loadComponent: () => import('./gestorProyectos/tablero/tablero.component').then(m => m.TableroGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-TABLERO', title: 'Gestor de Proyectos - Tablero' }
      },
      {
        path: 'calendario',
        loadComponent: () => import('./gestorProyectos/calendario/calendario.component').then(m => m.CalendarioGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-CALENDARIO', title: 'Gestor de Proyectos - Calendario' }
      },
      {
        path: 'actividad',
        loadComponent: () => import('./gestorProyectos/actividad/actividad.component').then(m => m.ActividadGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-ACTIVIDAD', title: 'Gestor de Proyectos - Actividad' }
      },
      {
        path: 'reportes',
        loadComponent: () => import('./gestorProyectos/reportes/reportes.component').then(m => m.ReportesGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP-REPORTES', title: 'Gestor de Proyectos - Analítica' }
      },
      {
        path: 'configuracion',
        loadComponent: () => import('./gestorProyectos/configuracion/configuracion.component').then(m => m.ConfiguracionGestorProyectosComponent),
        canActivate: [moduleGuard],
        data: { moduleCode: 'HERR-GP', title: 'Gestor de Proyectos - Configuración' }
      }
    ]
  }
];

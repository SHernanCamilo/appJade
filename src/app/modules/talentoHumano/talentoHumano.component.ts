import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CardModule } from 'primeng/card';
import { RippleModule } from 'primeng/ripple';
import { SidebarService } from '../../complements/shared/sidebar/sidebar.service';
import { ModuleDashboardCard, ModuleDashboardService } from '../../core/services/module-dashboard.service';
import { TourService } from '../../core/services/tour.service';
import { GUIA_TALENTO_HUMANO, pasosTalentoHumano } from './tours/talento-humano.tours';

@Component({
  selector: 'app-talento-humano',
  standalone: true,
  imports: [CommonModule, RouterModule, CardModule, RippleModule],
  templateUrl: './talentoHumano.component.html',
  styleUrl: './talentoHumano.component.css'
})
export class talentoHumanoComponent implements OnInit {
  private readonly sidebarService = inject(SidebarService);
  private readonly moduleDashboardService = inject(ModuleDashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tour = inject(TourService);

  dashboardCards: ModuleDashboardCard[] = [];

  ngOnInit(): void {
    this.sidebarService.modulos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.dashboardCards = this.moduleDashboardService.buildDashboardCards('/talentoHumano');
        if (this.dashboardCards.length) {
          // La primera vez que entra, se le muestra el recorrido (cuando las tarjetas ya estan pintadas).
          setTimeout(() => this.tour.iniciarSiPrimeraVez(GUIA_TALENTO_HUMANO, pasosTalentoHumano()), 700);
        }
      });
  }

  iniciarGuia(): void {
    this.tour.iniciar(pasosTalentoHumano(), { id: GUIA_TALENTO_HUMANO });
  }
}

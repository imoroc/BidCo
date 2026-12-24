import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { ListadoFiltrado, TAMANO_PAGINA } from '../../utils/listado-filtrado';

import { HeaderComponent } from '../../components/header/header.component';
import { FilterComponent } from '../../components/filter/filter.component';
import { EstadoListadoComponent } from '../../components/estado-listado/estado-listado.component';
import { CargarMasComponent } from '../../components/cargar-mas/cargar-mas.component';
import { ProductItemComponent } from '../../components/product-item/product-item.component';
import { FooterComponent } from "../../components/footer/footer.component";

import { AuthService } from '../../services/auth.service';
import { SorteoService, SorteoResponseDto, Filtro } from '../../services/raffle.service';
import { SesionActivaService } from '../../services/sesion-activa.service';

@Component({
  selector: 'app-raffle',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    RouterLink,
    HeaderComponent,
    FilterComponent,
    ProductItemComponent,
    EstadoListadoComponent,
    CargarMasComponent,
    FooterComponent
],
  templateUrl: './raffle.component.html',
  styleUrl: './raffle.component.css'
})
export class RaffleComponent implements OnInit {
    private readonly sesionActiva = inject(SesionActivaService);
    private readonly destroyRef = inject(DestroyRef);
    listado = new ListadoFiltrado<SorteoResponseDto>(params => this.sorteoService.getSorteosPorFiltro(params), this.destroyRef, s => s.fechaFin, TAMANO_PAGINA);
    isLoggedIn = false;
    isExpert = false;
    userPoints = 0;

    constructor(private readonly authService: AuthService, private readonly sorteoService: SorteoService) {}

    ngOnInit() {
        this.sesionActiva.estado$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ conectado, esExperto }) => {
            this.isLoggedIn = conectado;
            this.isExpert = esExperto;
        });

        this.authService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
            if (user) this.userPoints = user.puntos ?? 0;
        });
    }

    handleFilterApplied(filtro: Filtro) {
        this.listado.cargar(filtro);
    }
}

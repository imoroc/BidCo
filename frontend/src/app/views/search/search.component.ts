import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, ActivatedRoute } from '@angular/router';

import { map, distinctUntilChanged, tap } from 'rxjs/operators';

import { HeaderComponent } from '../../components/header/header.component';
import { EstadoListadoComponent } from '../../components/estado-listado/estado-listado.component';
import { FilterComponent } from '../../components/filter/filter.component';
import { CargarMasComponent } from '../../components/cargar-mas/cargar-mas.component';
import { ProductItemComponent } from '../../components/product-item/product-item.component';
import { FooterComponent } from "../../components/footer/footer.component";

import { SubastaService, SubastaResponseDTO, Filtro } from '../../services/auction.service';
import { ListadoFiltrado, TAMANO_PAGINA } from '../../utils/listado-filtrado';
import { AuthService } from '../../services/auth.service';
import { SesionActivaService } from '../../services/sesion-activa.service';
;

@Component({
  selector: 'app-search',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [
    CurrencyPipe,
    RouterLink,
    HeaderComponent,
    FilterComponent,
    ProductItemComponent,
    EstadoListadoComponent,
    CargarMasComponent,
    FooterComponent
],
  templateUrl: './search.component.html',
  styleUrl: './search.component.css'
})

export class SearchComponent implements OnInit {
    private readonly sesionActiva = inject(SesionActivaService);
    private readonly destroyRef = inject(DestroyRef);
    listado = new ListadoFiltrado<SubastaResponseDTO>(params => this.subastaService.getSubastasFiltradasPorNombre(params, this.searchTerm || ''), this.destroyRef, p => p.fechaFinal, TAMANO_PAGINA);
    isLoggedIn = false;
    isExpert = false;
    saldoUser = 0;
    private filtro?: Filtro;
    searchTerm: string|null = "";

    constructor(private readonly authService: AuthService, private readonly subastaService: SubastaService, private readonly activatedRoute: ActivatedRoute) {}

    ngOnInit() {
        this.sesionActiva.estado$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ conectado, esExperto }) => {
            this.isLoggedIn = conectado;
            this.isExpert = esExperto;
        });

        this.authService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
            if (user) this.saldoUser = user.saldo ?? 0;
        })


        this.activatedRoute.queryParamMap.pipe(
            map(params => params.get('search')),
            distinctUntilChanged(),
            takeUntilDestroyed(this.destroyRef),
            tap(searchTerm => this.searchTerm = searchTerm)
        ).subscribe(() => {
            if (this.filtro) this.listado.cargar(this.filtro);
        })
    }

    handleFilterApplied(filtro: Filtro) {
        this.filtro = filtro;
        this.listado.cargar(filtro);
    }
}

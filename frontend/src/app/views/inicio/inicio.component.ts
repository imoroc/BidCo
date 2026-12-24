import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { FooterComponent } from '../../components/footer/footer.component';
import { HeaderComponent } from '../../components/header/header.component';
import { ProductItemComponent } from '../../components/product-item/product-item.component';
import { SubastaResponseDTO, SubastaService } from '../../services/auction.service';
import { SesionActivaService } from '../../services/sesion-activa.service';
import { ListadoFiltrado } from '../../utils/listado-filtrado';

const DESTACADAS = 4;
/** Las vencidas llegan primero al ordenar por cierre y se ocultan: se piden páginas amplias para saltarlas. */
const TAMANO_PAGINA_INICIO = 50;

@Component({
  selector: 'app-inicio',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [RouterLink, HeaderComponent, FooterComponent, ProductItemComponent],
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.css'
})
export class InicioComponent {
  private readonly subastas = inject(SubastaService);
  readonly sesion = toSignal(inject(SesionActivaService).estado$, { requireSync: true });
  readonly listado = new ListadoFiltrado<SubastaResponseDTO>(
    params => this.subastas.getSubastasFiltradasNormal(params), inject(DestroyRef), s => s.fechaFinal, TAMANO_PAGINA_INICIO);
  readonly destacadas = computed(() => this.listado.items().slice(0, DESTACADAS));

  readonly secciones = [
    { titulo: 'Subastas', texto: 'Ves la puja más alta en directo. Gana quien más ofrezca al cierre.', ruta: '/auction' },
    { titulo: 'Subastas a ciegas', texto: 'Nadie ve las demás pujas. Ofrece lo que de verdad vale para ti.', ruta: '/blind-auctions' },
    { titulo: 'Sorteos', texto: 'Participa con los puntos que consigues al crear y al ganar subastas.', ruta: '/raffle' }
  ];

  constructor() {
    this.listado.cargar({ minPrice: 0, maxPrice: 2_000_000_000, categories: [], dateOrder: 'asc' });
  }
}

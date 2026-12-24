import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { InicioComponent } from './inicio.component';

describe('InicioComponent', () => {
  let fixture: ComponentFixture<InicioComponent>;
  let http: HttpTestingController;

  const subasta = (id: number, dias: number) => ({
    subastaID: id, nombreArticulo: `Artículo ${id}`, imagen: 'logo.svg', precioInicial: 10, precioFinal: 0,
    subastaNormal: true, fechaFinal: new Date(Date.now() + dias * 86_400_000).toISOString()
  });

  function responder(cuerpo: object[]) {
    http.expectOne(peticion => peticion.url.endsWith('/subastas/filtro-normal')).flush(cuerpo);
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [InicioComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(InicioComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('enseña las cuatro subastas abiertas que cierran antes y descarta las vencidas', () => {
    responder([subasta(1, -1), subasta(2, 1), subasta(3, 2), subasta(4, 3), subasta(5, 4), subasta(6, 5)]);
    const enlaces: HTMLAnchorElement[] = [...fixture.nativeElement.querySelectorAll('.tarjeta')];
    expect(enlaces.map(e => e.getAttribute('href'))).toEqual([2, 3, 4, 5].map(id => `/auction/product/${id}`));
  });

  it('sin subastas abiertas lo dice', () => {
    responder([]);
    expect(fixture.nativeElement.textContent).toContain('Ahora mismo no hay subastas abiertas');
  });

  it('a una visita le ofrece crear la cuenta', () => {
    responder([]);
    expect(fixture.nativeElement.querySelector('.acciones a[href="/register"]')).not.toBeNull();
  });
});

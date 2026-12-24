import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IMAGEN_SIN_FOTO } from '../../utils/imagen';
import { ProductItemComponent } from './product-item.component';

describe('ProductItemComponent', () => {
  let component: ProductItemComponent;
  let fixture: ComponentFixture<ProductItemComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductItemComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProductItemComponent);
    component = fixture.componentInstance;
    component.product = {
      subastaID: 1,
      nombreArticulo: 'Artículo de prueba',
      imagen: 'prueba.jpg',
      precioInicial: 10,
      precioFinal: 10,
      subastaNormal: true,
      fechaFinal: new Date(Date.now() + 3 * 86_400_000).toISOString()
    };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra una imagen genérica si el artículo no tiene foto', () => {
    const otra = TestBed.createComponent(ProductItemComponent);
    otra.componentInstance.product = { ...component.product, imagen: null };
    otra.detectChanges();

    expect(otra.nativeElement.querySelector('img').src).toContain(IMAGEN_SIN_FOTO);
  });

  it('muestra la cuenta atrás en días, horas y minutos', () => {
    expect(component.countdown()).toMatch(/^\d+d \d+h \d+m$/);
  });
});

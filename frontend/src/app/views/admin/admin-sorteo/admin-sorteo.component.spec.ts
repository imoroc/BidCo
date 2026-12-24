import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { enDiasISO } from '../../../utils/fechas';
import { AdminSorteoComponent } from './admin-sorteo.component';

describe('AdminSorteoComponent', () => {
  let component: AdminSorteoComponent;
  let fixture: ComponentFixture<AdminSorteoComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminSorteoComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(AdminSorteoComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  const rellenar = () => {
    Object.assign(component.sorteo, {
      nombreArticulo: 'Cámara', descripcion: 'De carrete', categoria: 'tecnologia', puntosNecesarios: 10, fechaFin: enDiasISO(7)
    });
    component.selectedFile = new File(['x'], 'camara.png', { type: 'image/png' });
  };

  it('no envía un formulario vacío y dice qué falta', () => {
    component.submit();
    fixture.detectChanges();
    http.expectNone(() => true);
    expect(component.errores.length).toBe(6);
    expect(fixture.nativeElement.querySelector('.alert-error').getAttribute('role')).toBe('alert');
  });

  const incorrectos: [string, Partial<AdminSorteoComponent['sorteo']>, string][] = [
    ['un fin anterior al inicio', { fechaInicio: enDiasISO(9) }, 'no puede ser anterior a la de inicio'],
    ['un fin a más de un año', { fechaFin: enDiasISO(366) }, 'en los próximos 365 días'],
    ['un coste con decimales', { puntosNecesarios: 1.5 }, 'número entero']
  ];
  for (const [caso, cambio, motivo] of incorrectos) {
    it(`rechaza ${caso}`, () => {
      rellenar();
      Object.assign(component.sorteo, cambio);
      component.submit();
      http.expectNone(() => true);
      expect(component.errores.length).toBe(1);
      expect(component.errores[0]).toContain(motivo);
    });
  }

  it('un doble envío publica un solo sorteo y deja el formulario limpio', () => {
    rellenar();
    component.submit();
    component.submit();
    http.expectOne(r => r.url.endsWith('/admin/sorteos')).flush(null);
    expect(component.message).toContain('publicado');
    expect(component.sorteo.nombreArticulo).toBe('');
    expect(component.selectedFile).toBeNull();
  });

  it('un fallo no se presenta como un éxito', () => {
    rellenar();
    component.submit();
    http.expectOne(r => r.method === 'POST').flush({ message: 'Imagen no válida' }, { status: 400, statusText: 'Bad Request' });
    expect(component.message).toBe('');
    expect(component.errores).toEqual(['Imagen no válida']);
  });
});

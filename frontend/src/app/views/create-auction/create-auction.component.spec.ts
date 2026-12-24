import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { enDiasISO } from '../../utils/fechas';
import { CreateAuctionComponent } from './create-auction.component';

describe('CreateAuctionComponent', () => {
  let component: CreateAuctionComponent;
  let fixture: ComponentFixture<CreateAuctionComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CreateAuctionComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(CreateAuctionComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.next({ usuarioID: 5 } as never);
    Object.assign(component.subasta, { nombreArticulo: 'Reloj', descripcion: 'De bolsillo', categoria: 'moda', fechaFinal: enDiasISO(5) });
    component.imagenPreview = 'data:,';
    fixture.detectChanges();
  });

  const publicacion = () => http.expectOne(r => r.method === 'POST' && r.url.endsWith('/subastas'));

  it('un doble envío publica una sola subasta y refresca los puntos', () => {
    const refrescar = spyOn(TestBed.inject(AuthService), 'refrescarPerfil');
    const navegar = spyOn(TestBed.inject(Router), 'navigate');
    component.onSubmit();
    component.onSubmit();
    publicacion().flush({});
    expect(refrescar).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledOnceWith(['/']);
  });

  it('solo admite cierres entre una hora y noventa días', () => {
    component.subasta.fechaFinal = enDiasISO(-1);
    component.onSubmit();
    expect(component.errores).toEqual(['La subasta debe cerrar dentro de al menos una hora.']);
    component.subasta.fechaFinal = enDiasISO(92);
    component.onSubmit();
    expect(component.errores).toEqual(['La subasta debe cerrar en los próximos 90 días.']);
    http.expectNone(r => r.method === 'POST');
  });

  it('enseña el motivo del servidor, como el máximo de subastas al día', () => {
    component.onSubmit();
    publicacion().flush({ message: 'Has llegado al máximo de 10 subastas al día' }, { status: 429, statusText: 'Too Many Requests' });
    expect(component.errores).toEqual(['Has llegado al máximo de 10 subastas al día']);
    expect(component.envio.enCurso()).toBeFalse();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SesionStore } from '../../services/sesion.store';
import { tokenDePrueba, vaciarAlmacenes } from '../../testing/sesion';
import { ExpertLoginComponent } from './expert-login.component';

describe('ExpertLoginComponent', () => {
  let component: ExpertLoginComponent;
  let fixture: ComponentFixture<ExpertLoginComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    vaciarAlmacenes();
    TestBed.configureTestingModule({
      imports: [ExpertLoginComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(ExpertLoginComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(vaciarAlmacenes);

  for (const [recordar, almacen] of [[true, 'localStorage'], [false, 'sessionStorage']] as const) {
    it(`con «Mantener sesión» a ${recordar} la guarda en ${almacen}`, () => {
      const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
      component.remember = recordar;
      component.login();
      component.login();
      http.expectOne(r => r.url.endsWith('/trabajadores/login')).flush({ token: tokenDePrueba(8) });
      http.expectOne(r => r.url.endsWith('/trabajadores/8')).flush({ trabajadorID: 8 });

      expect(window[almacen].getItem('authTokenExpert')).toBe(tokenDePrueba(8));
      expect(TestBed.inject(SesionStore).rol()).toBe('expert');
      expect(navegar).toHaveBeenCalledOnceWith('/auction');
    });
  }

  it('distingue unas credenciales incorrectas del límite de intentos y del servidor caído', () => {
    const mensajes = [401, 429, 0].map(status => {
      component.login();
      const peticion = http.expectOne(r => r.url.endsWith('/login'));
      if (status === 0) peticion.error(new ProgressEvent('error'));
      else peticion.flush(status === 429 ? { message: 'Demasiados intentos' } : null, { status, statusText: 'Error' });
      return component.loginError;
    });
    expect(mensajes[0]).toContain('Credenciales incorrectas');
    expect(mensajes[1]).toBe('Demasiados intentos');
    expect(mensajes[2]).toContain('No se ha podido conectar');
  });
});

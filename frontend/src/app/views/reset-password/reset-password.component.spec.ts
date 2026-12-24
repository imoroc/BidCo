import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { Location } from '@angular/common';
import { ResetPasswordComponent } from './reset-password.component';

describe('ResetPasswordComponent', () => {
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let ubicacion: Location;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'abc' }) } } }
      ]
    });
    ubicacion = TestBed.inject(Location);
    ubicacion.go('/reset-password?token=abc');
    fixture = TestBed.createComponent(ResetPasswordComponent);
    fixture.detectChanges();
  });

  it('quita el token de la barra de direcciones y lo sigue usando al guardar', () => {
    expect(ubicacion.path()).toBe('/reset-password');

    const component = fixture.componentInstance;
    component.contrasena = component.repetir = 'n'.repeat(12);
    component.guardar();
    component.guardar();
    const peticion = TestBed.inject(HttpTestingController).expectOne(r => r.method === 'POST');
    expect(peticion.request.body).toEqual({ token: 'abc', contrasena: 'n'.repeat(12) });
    peticion.flush({ mensaje: 'ok' });
    expect(component.hecho()).toBeTrue();
  });

  it('no deja guardar una contraseña que el servidor rechazaría', () => {
    const component = fixture.componentInstance;
    component.contrasena = component.repetir = 'ñ'.repeat(40);
    expect(component.valido()).toBeFalse();
  });
});

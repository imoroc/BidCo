import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { ToastService } from './toast.service';
import { VersionNuevaService } from './version-nueva.service';

@Component({ template: '' })
class VistaComponent {}

describe('VersionNuevaService', () => {
  const fallo = { error: new TypeError('Failed to fetch dynamically imported module: /chunk-A.js'), url: '/raffle' };
  let servicio: VersionNuevaService;
  let abrir: jasmine.Spy;

  beforeEach(() => {
    sessionStorage.removeItem('recargaPorVersion');
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'otra', component: VistaComponent }])] });
    servicio = TestBed.inject(VersionNuevaService);
    abrir = spyOn(servicio, 'abrir');
  });

  afterEach(() => sessionStorage.removeItem('recargaPorVersion'));

  it('recarga en la página pedida cuando falta el fichero de una vista', () => {
    servicio.alFallarNavegacion(fallo);
    expect(abrir).toHaveBeenCalledOnceWith('/raffle');
  });

  it('si sigue fallando tras recargar avisa en lugar de recargar sin fin', () => {
    servicio.alFallarNavegacion(fallo);
    servicio.alFallarNavegacion(fallo);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(ToastService).toasts()[0].tipo).toBe('error');
  });

  it('una navegación correcta permite volver a recargar más adelante', async () => {
    servicio.alFallarNavegacion(fallo);
    await TestBed.inject(Router).navigateByUrl('/otra');
    servicio.alFallarNavegacion(fallo);
    expect(abrir).toHaveBeenCalledTimes(2);
  });

  it('sin conexión no recarga: se perdería la página que se está viendo', () => {
    spyOnProperty(navigator, 'onLine').and.returnValue(false);
    servicio.alFallarNavegacion(fallo);
    expect(abrir).not.toHaveBeenCalled();
    expect(TestBed.inject(ToastService).toasts().length).toBe(1);
  });

  it('no interviene en los demás errores de navegación', () => {
    servicio.alFallarNavegacion({ error: new Error('otro'), url: '/raffle' });
    expect(abrir).not.toHaveBeenCalled();
    expect(TestBed.inject(ToastService).toasts().length).toBe(0);
  });
});

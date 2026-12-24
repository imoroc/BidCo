import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AdminLoginComponent } from './admin-login.component';

describe('AdminLoginComponent', () => {
  let component: AdminLoginComponent;
  let fixture: ComponentFixture<AdminLoginComponent>;
  let http: HttpTestingController;
  let navegar: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(AdminLoginComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
    fixture.detectChanges();
  });

  const aceptar = () => {
    component.login();
    http.expectOne(r => r.url.endsWith('/admin/login')).flush(null);
    return http.expectOne(r => r.url.endsWith('/admin/sesion'));
  };

  it('entra cuando el navegador devuelve la cookie de sesión', () => {
    aceptar().flush(null, { status: 204, statusText: 'No Content' });
    expect(navegar).toHaveBeenCalledOnceWith('/admin');
  });

  it('si el navegador ha descartado la cookie lo explica en lugar de entrar', () => {
    aceptar().flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(navegar).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('bloquea las cookies de terceros');
  });

  it('un doble envío cuenta como un solo intento', () => {
    component.login();
    component.login();
    http.expectOne(r => r.url.endsWith('/admin/login')).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(component.error).toContain('Credenciales incorrectas');
    expect(component.envio.enCurso()).toBeFalse();
  });
});

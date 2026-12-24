import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { ToastService } from '../../services/toast.service';
import { tokenDePrueba, vaciarAlmacenes } from '../../testing/sesion';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let component: RegisterComponent;
  let fixture: ComponentFixture<RegisterComponent>;
  let http: HttpTestingController;
  let navegar: jasmine.Spy;

  const refrescar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vaciarAlmacenes();
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
    Object.assign(component, {
      username: 'ana.perez', email: 'ana@example.com', password: 'a'.repeat(12), repeatPassword: 'a'.repeat(12),
      city: 'Oviedo', postalCode: '33001', calle: 'Uría', numeroPiso: '3'
    });
    await refrescar();
  });

  afterEach(vaciarAlmacenes);

  const enviar = () => fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
  const alta = () => http.expectOne(r => r.method === 'POST' && r.url.endsWith('/usuarios'));
  const acceso = () => http.expectOne(r => r.url.endsWith('/usuarios/login'));

  it('un doble envío crea una sola cuenta y entra con ella', () => {
    enviar();
    enviar();
    alta().flush({ correoVerificado: false });
    acceso().flush({ token: tokenDePrueba(5) });
    http.expectOne(r => r.url.endsWith('/usuarios/5')).flush({ usuarioID: 5 });
    expect(navegar).toHaveBeenCalledOnceWith('/auction');
    expect(TestBed.inject(ToastService).toasts()[0].mensaje).toContain('verificar tu cuenta');
  });

  it('si la cuenta se crea pero no se puede entrar, lo dice y lleva al acceso', () => {
    enviar();
    alta().flush({ correoVerificado: true });
    acceso().flush(null, { status: 429, statusText: 'Too Many Requests' });
    expect(component.formError).toBe('');
    expect(TestBed.inject(ToastService).toasts()[0].mensaje).toContain('Tu cuenta está creada');
    expect(navegar).toHaveBeenCalledOnceWith('/login');
  });

  it('distingue un problema de conexión de un dato rechazado', () => {
    enviar();
    alta().error(new ProgressEvent('error'));
    expect(component.formError).toContain('No se ha podido conectar');
    enviar();
    alta().flush({ message: 'El correo ya está registrado' }, { status: 409, statusText: 'Conflict' });
    expect(component.formError).toBe('El correo ya está registrado');
  });

  for (const [campo, valor, motivo] of [
    ['username', 'ana@example.com', 'Nombre de usuario no válido'],
    ['password', 'a'.repeat(5), 'al menos 10 caracteres'],
    ['password', 'ñ'.repeat(40), 'demasiado larga'],
    ['email', 'ana', 'Escribe un correo válido']
  ] as const) {
    it(`señala el campo ${campo} con el valor «${valor.slice(0, 15)}» sin llamar al servidor`, async () => {
      component[campo] = valor;
      await refrescar();
      enviar();
      fixture.detectChanges();
      http.expectNone(() => true);
      const entrada: HTMLInputElement = fixture.nativeElement.querySelector(`input[name="${campo}"]`);
      expect(entrada.getAttribute('aria-invalid')).toBe('true');
      expect(fixture.nativeElement.querySelector(`[id="${campo}-error"]`).textContent).toContain(motivo);
    });
  }
});

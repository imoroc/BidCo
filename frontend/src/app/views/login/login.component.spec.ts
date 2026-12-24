import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { tokenDePrueba, vaciarAlmacenes } from '../../testing/sesion';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let http: HttpTestingController;
  let navegar: jasmine.Spy;

  beforeEach(() => {
    vaciarAlmacenes();
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/my-bids' }) } } }
      ]
    });
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
    fixture.detectChanges();
  });

  afterEach(vaciarAlmacenes);

  const responderPerfil = () => http.expectOne(r => r.url.endsWith('/usuarios/5')).flush({ usuarioID: 5 });
  const fallar = (ruta: string, status: number, cuerpo: object | null = null) => {
    http.expectOne(r => r.url.endsWith(ruta)).flush(cuerpo, { status, statusText: 'Error' });
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('[role="alert"]').textContent;
  };

  it('no sale de la página hasta tener el perfil, y vuelve a la ruta pedida', () => {
    component.login();
    component.login();
    http.expectOne(r => r.url.endsWith('/usuarios/login')).flush({ token: tokenDePrueba(5) });
    expect(navegar).not.toHaveBeenCalled();

    responderPerfil();
    expect(TestBed.inject(AuthService).isLoggedIn()).toBeTrue();
    expect(navegar).toHaveBeenCalledOnceWith('/my-bids');
  });

  it('explica por qué no se ha podido entrar', () => {
    component.login();
    expect(fallar('/login', 401)).toContain('Credenciales incorrectas');
    component.login();
    expect(fallar('/login', 429, { message: 'Demasiados intentos' })).toContain('Demasiados intentos');
    component.login();
    expect(fallar('/login', 503)).toContain('puede estar arrancando');
  });

  it('entra en la cuenta de demostración sin credenciales', () => {
    fixture.nativeElement.querySelector('.demo button').click();
    const peticion = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/usuarios/demo'));
    expect(peticion.request.body).toBeNull();
    peticion.flush({ token: tokenDePrueba(5) });
    responderPerfil();
    expect(navegar).toHaveBeenCalled();
  });

  it('avisa si la cuenta de demostración está desactivada', () => {
    component.entrarEnDemo();
    expect(fallar('/demo', 404)).toContain('no está disponible');
  });
});

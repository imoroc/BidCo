import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService, UsuarioResponse } from '../../../services/auth.service';
import { SesionStore } from '../../../services/sesion.store';
import { tokenDePrueba, vaciarAlmacenes } from '../../../testing/sesion';
import { ProfileDatosComponent } from './profile-datos.component';

describe('ProfileDatosComponent', () => {
  let component: ProfileDatosComponent;
  let fixture: ComponentFixture<ProfileDatosComponent>;

  afterEach(vaciarAlmacenes);

  beforeEach(async () => {
    vaciarAlmacenes();
    await TestBed.configureTestingModule({
      imports: [ProfileDatosComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProfileDatosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('cambio de correo', () => {
    const guardar = () => {
      component.saveChanges();
      return TestBed.inject(HttpTestingController).expectOne(r => r.method === 'PUT').request.body;
    };

    beforeEach(() => {
      component.guardado = { ...component.user, usuarioID: 5, correoElectronico: 'ana@example.com' };
      component.user = { ...component.guardado };
    });

    it('no pide ni envía la contraseña si el correo es el mismo', () => {
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#contrasenaParaCorreo')).toBeNull();
      expect(guardar().contrasenaActual).toBeUndefined();
    });

    it('pide la contraseña y la envía si cambia', () => {
      component.user.correoElectronico = 'otra@example.com';
      component.contrasenaParaCorreo = 'c'.repeat(12);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#contrasenaParaCorreo')).not.toBeNull();
      expect(guardar().contrasenaActual).toBe('c'.repeat(12));
    });
  });

  /** Sesión ya abierta, como al llegar a esta página. */
  function entrar(datos: Partial<UsuarioResponse> = {}): AuthService {
    const ana = { ...component.user, usuarioID: 5, nombreUsuario: 'ana', correoElectronico: 'ana@example.com', saldo: 20, ...datos };
    const auth = TestBed.inject(AuthService);
    TestBed.inject(SesionStore).abrir('user', tokenDePrueba(5), ana, true);
    auth.currentUser.next(ana);
    fixture.detectChanges();
    return auth;
  }
  const http = () => TestBed.inject(HttpTestingController);

  describe('cambio de contraseña', () => {
    const rellenar = () => {
      component.currentPassword = 'a'.repeat(12);
      component.newPassword = 'b'.repeat(12);
      component.confirmPassword = 'b'.repeat(12);
    };

    beforeEach(() => {
      entrar();
      rellenar();
    });

    it('guarda el token nuevo sin perder el perfil: la sesión sigue tras recargar', () => {
      component.updatePassword();
      http().expectOne(r => r.method === 'PATCH' && r.url.endsWith('/usuarios/5/password')).flush({ token: 'token-nuevo' });

      const sesion = TestBed.inject(SesionStore);
      expect(sesion.tokenDe('user')).toBe('token-nuevo');
      expect(sesion.perfilDe<UsuarioResponse>('user')?.usuarioID).toBe(5);
      expect(component.updatePasswdMessage).toContain('actualizada');
      expect(component.newPassword).toBe('');
    });

    it('conserva el token y explica el motivo si el servidor rechaza el cambio', () => {
      component.updatePassword();
      http().expectOne(r => r.method === 'PATCH')
        .flush({ message: 'Contraseña actual incorrecta' }, { status: 400, statusText: 'Bad Request' });

      expect(TestBed.inject(SesionStore).tokenDe('user')).toBe(tokenDePrueba(5));
      expect(component.errorPasswdMessage).toBe('Contraseña actual incorrecta');
    });

    it('un doble envío hace una sola petición', () => {
      component.updatePassword();
      component.updatePassword();
      expect(http().match(r => r.method === 'PATCH').length).toBe(1);
    });

    it('no envía una contraseña que el servidor rechazaría', () => {
      component.newPassword = component.confirmPassword = 'corta';
      component.updatePassword();
      http().expectNone(r => r.method === 'PATCH');
      expect(component.errorPasswdMessage).toContain('al menos 10');
    });
  });

  it('recargar saldo no da por guardado lo que está a medio escribir', () => {
    const auth = entrar();
    component.user.ciudad = 'Gijón';
    component.cantidadRecarga = 30;
    component.recargarSaldo();
    component.recargarSaldo();

    http().expectOne(r => r.url.endsWith('/recargar-saldo')).flush(50);
    expect(auth.currentUser.value?.saldo).toBe(50);
    expect(auth.currentUser.value?.ciudad).toBe('');
    expect(component.user.ciudad).toBe('Gijón');
  });

  it('la cuenta de demostración no puede cambiar sus datos, pero sí recargar saldo', async () => {
    entrar({ demo: true });
    await fixture.whenStable();
    const elemento: HTMLElement = fixture.nativeElement;
    const activo = (selector: string) => !elemento.querySelector(selector)!.matches(':disabled');
    expect(elemento.textContent).toContain('Es una cuenta de demostración compartida: sus datos no se pueden cambiar');
    expect(activo('#ciudad')).toBeFalse();
    expect(activo('#newPassword')).toBeFalse();
    expect(activo('#cantidadRecarga')).toBeTrue();
  });
});

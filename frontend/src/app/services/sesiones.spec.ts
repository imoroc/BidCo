import { Component } from '@angular/core';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { environment } from '../../environments/environment';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { avisarDeOtraPestana, tokenDePrueba, vaciarAlmacenes } from '../testing/sesion';
import { adminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AuthExpertService } from './auth.expert.service';
import { AuthService } from './auth.service';
import { SesionActivaService } from './sesion-activa.service';
import { SesionCaducadaService } from './sesion-caducada.service';
import { SesionStore } from './sesion.store';
import { ToastService } from './toast.service';
import { userGuard } from './user.guard';

@Component({ template: '' })
class VistaComponent {}

const NO_AUTORIZADO = { status: 401, statusText: 'Unauthorized' };

/** Sesiones con los interceptores y las guardas reales: aquí se comprueba que encajan entre sí. */
describe('Sesiones', () => {
  const ana = { usuarioID: 5, nombreUsuario: 'ana', saldo: 10 } as never;
  const eva = { trabajadorID: 8, nombreUsuario: 'eva', correoElectronico: 'eva@example.com' };
  const token = tokenDePrueba(5);

  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    vaciarAlmacenes();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'privada', component: VistaComponent, canActivate: [userGuard] },
          { path: 'admin', component: VistaComponent, canActivate: [adminGuard] },
          { path: '**', component: VistaComponent }
        ])
      ]
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    vaciarAlmacenes();
  });

  const guardada = (rol: 'user' | 'expert', suToken: string, perfil: unknown) =>
    TestBed.inject(SesionStore).abrir(rol, suToken, perfil, true);
  const perfilPedido = (ruta = '/usuarios/5') => http.expectOne(r => r.url.endsWith(ruta) && r.method === 'GET');

  /** Sesión de Ana guardada de antes, con el perfil ya refrescado. */
  function conAna(): AuthService {
    guardada('user', token, ana);
    const auth = TestBed.inject(AuthService);
    perfilPedido().flush(ana);
    return auth;
  }

  describe('al entrar', () => {
    it('no abre la sesión hasta tener el perfil', () => {
      const auth = TestBed.inject(AuthService);
      let recibido: unknown;
      TestBed.inject(SesionActivaService).entrarComoUsuario(token).subscribe(perfil => recibido = perfil);

      const peticion = perfilPedido();
      expect(peticion.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
      expect(auth.isLoggedIn()).toBeFalse();
      expect(localStorage.length).toBe(0);

      peticion.flush(ana);
      expect(recibido).toEqual(ana);
      expect(auth.isLoggedIn()).toBeTrue();
      expect(auth.currentUser.value).toEqual(ana);
    });

    it('si el perfil no carga no queda una sesión a medias', () => {
      const auth = TestBed.inject(AuthService);
      const error = jasmine.createSpy('error');
      TestBed.inject(SesionActivaService).entrarComoUsuario(token).subscribe({ error });

      perfilPedido().flush(null, { status: 500, statusText: 'Error' });
      expect(error).toHaveBeenCalled();
      expect(auth.isLoggedIn()).toBeFalse();
      expect(localStorage.length).toBe(0);
    });

    it('un experto cierra la sesión de usuario abierta, que tendría prioridad sobre la suya', () => {
      const auth = conAna();
      const tokenExperto = tokenDePrueba(8);
      TestBed.inject(SesionActivaService).entrarComoExperto(tokenExperto, false).subscribe();

      const peticion = perfilPedido('/trabajadores/8');
      expect(peticion.request.headers.get('Authorization')).toBe(`Bearer ${tokenExperto}`);
      peticion.flush(eva);

      expect(auth.isLoggedIn()).toBeFalse();
      expect(TestBed.inject(SesionStore).rol()).toBe('expert');
      // Sin «Mantener sesión» no sobrevive a cerrar el navegador.
      expect(localStorage.length).toBe(0);
    });
  });

  describe('al abrir la web', () => {
    it('muestra el perfil guardado y lo refresca', () => {
      guardada('user', token, ana);
      const auth = TestBed.inject(AuthService);
      expect(auth.currentUser.value).toEqual(ana);

      perfilPedido().flush({ ...ana as object, saldo: 99 });
      expect(auth.currentUser.value?.saldo).toBe(99);
    });

    it('completa una sesión guardada sin perfil', () => {
      localStorage.setItem('authToken', token);
      const auth = TestBed.inject(AuthService);
      expect(auth.isLoggedIn()).toBeFalse();
      perfilPedido().flush(ana);
      expect(auth.isLoggedIn()).toBeTrue();
    });

    it('descarta un token ilegible', () => {
      localStorage.setItem('authToken', 'roto');
      TestBed.inject(AuthService);
      expect(localStorage.getItem('authToken')).toBeNull();
    });

    it('si ha caducado se cierra sin sacar de una página pública', async () => {
      await router.navigateByUrl('/subastas');
      guardada('user', token, ana);
      const auth = TestBed.inject(AuthService);
      perfilPedido().flush(null, NO_AUTORIZADO);
      expect(auth.isLoggedIn()).toBeFalse();
      expect(router.url).toBe('/subastas');
    });
  });

  it('un perfil que llega después de salir no vuelve a abrir la sesión', () => {
    const auth = conAna();
    auth.refrescarPerfil();
    const peticion = perfilPedido();
    auth.logout();

    expect(peticion.cancelled).toBeTrue();
    auth.guardarPerfil(ana);
    expect(auth.currentUser.value).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  describe('cuando el servidor responde 401', () => {
    const pedir = () => TestBed.inject(HttpClient).get(`${environment.apiUrl}/algo`).subscribe({ error: () => {} });
    const rechazar = () => http.expectOne(r => r.url.endsWith('/algo')).flush(null, NO_AUTORIZADO);

    it('cierra la sesión de usuario y lleva a su acceso', async () => {
      const auth = conAna();
      pedir();
      rechazar();
      await router.navigateByUrl(router.getCurrentNavigation()!.finalUrl ?? router.getCurrentNavigation()!.extractedUrl);
      expect(auth.isLoggedIn()).toBeFalse();
      expect(router.url).toBe('/login');
      expect(TestBed.inject(ToastService).toasts()[0].mensaje).toContain('ha caducado');
    });

    it('cierra la sesión de experto con su servicio y lleva a su acceso', () => {
      const navegar = spyOn(router, 'navigate').and.resolveTo(true);
      guardada('expert', tokenDePrueba(8), eva);
      const expertos = TestBed.inject(AuthExpertService);
      perfilPedido('/trabajadores/8').flush(eva);

      pedir();
      rechazar();
      expect(expertos.isLoggedIn()).toBeFalse();
      expect(expertos.currentUser.value).toBeNull();
      expect(navegar).toHaveBeenCalledOnceWith(['/expert']);
    });

    it('la respuesta tardía de una sesión anterior no cierra la nueva', () => {
      const auth = conAna();
      pedir();
      TestBed.inject(SesionStore).renovarToken('user', tokenDePrueba(5, 1));
      rechazar();
      expect(auth.isLoggedIn()).toBeTrue();
    });

    it('unas credenciales incorrectas no cierran nada', () => {
      const navegar = spyOn(router, 'navigate');
      const auth = conAna();
      TestBed.inject(AuthExpertService).loginExpert({ identificador: 'eva', contraseña: 'x'.repeat(12), rol: true })
        .subscribe({ error: () => {} });
      http.expectOne(r => r.url.endsWith('/login')).flush(null, NO_AUTORIZADO);
      expect(auth.isLoggedIn()).toBeTrue();
      expect(navegar).not.toHaveBeenCalled();
    });
  });

  describe('entre pestañas', () => {
    it('salir en una cierra la sesión en las demás y las saca de las páginas privadas', async () => {
      const auth = conAna();
      TestBed.inject(SesionCaducadaService).vigilarOtrasPestanas();
      await router.navigateByUrl('/privada');
      const navegar = spyOn(router, 'navigate').and.resolveTo(true);

      vaciarAlmacenes();
      avisarDeOtraPestana('authToken');

      expect(auth.isLoggedIn()).toBeFalse();
      expect(navegar).toHaveBeenCalledOnceWith(['/login'], { queryParams: { returnUrl: '/privada' } });
    });

    it('entrar en una abre la sesión en las demás, también la de experto', () => {
      TestBed.inject(SesionCaducadaService).vigilarOtrasPestanas();
      const navegar = spyOn(router, 'navigate');
      const expertos = TestBed.inject(AuthExpertService);
      guardada('expert', tokenDePrueba(8), eva);
      avisarDeOtraPestana('authExpert');
      expect(expertos.currentUser.value).toEqual(eva);
      expect(navegar).not.toHaveBeenCalled();
    });
  });

  describe('de administración', () => {
    /** Deja que la navegación llegue hasta la guarda. */
    const turno = () => new Promise(resolver => setTimeout(resolver));
    const comprobacion = () => http.expectOne(r => r.url.endsWith('/admin/sesion'));

    it('tras recargar la página se recupera preguntando al servidor', async () => {
      const llegada = router.navigateByUrl('/admin');
      await turno();
      const peticion = comprobacion();
      expect(peticion.request.withCredentials).toBeTrue();
      peticion.flush(null, { status: 204, statusText: 'No Content' });
      await llegada;
      expect(router.url).toBe('/admin');
    });

    it('sin sesión lleva a su acceso, sin avisar de que haya caducado', async () => {
      const llegada = router.navigateByUrl('/admin');
      await turno();
      comprobacion().flush(null, NO_AUTORIZADO);
      await llegada;
      expect(router.url).toBe('/admin/login');
      expect(TestBed.inject(ToastService).toasts()).toEqual([]);
    });

    it('si caduca mientras se usa se lleva a su acceso y no al de usuarios', () => {
      const navegar = spyOn(router, 'navigate').and.resolveTo(true);
      const auth = conAna();
      const admin = TestBed.inject(AdminService);
      admin.comprobarSesion().subscribe();
      comprobacion().flush(null, { status: 204, statusText: 'No Content' });

      admin.retirarSubasta(3, 'motivo').subscribe({ error: () => {} });
      http.expectOne(r => r.url.endsWith('/retirar')).flush(null, NO_AUTORIZADO);

      expect(admin.sesionAbierta()).toBeFalse();
      expect(auth.isLoggedIn()).toBeTrue();
      expect(navegar).toHaveBeenCalledOnceWith(['/admin/login']);
    });
  });
});

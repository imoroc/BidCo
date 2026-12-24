import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService } from '../../../services/auth.service';
import { ProfilePrivacidadComponent } from './profile-privacidad.component';

describe('ProfilePrivacidadComponent', () => {
  let component: ProfilePrivacidadComponent;
  let fixture: ComponentFixture<ProfilePrivacidadComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilePrivacidadComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProfilePrivacidadComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('preferencias', () => {
    const ajustes = { privacidadAnonimoPujas: true, privacidadEstadisticas: false, privacidadPerfilVisible: false };
    const interruptores = () => [...fixture.nativeElement.querySelectorAll('input[role="switch"]')] as HTMLInputElement[];
    let http: HttpTestingController;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
      TestBed.inject(AuthService).currentUser.next({ usuarioID: 5 } as never);
      component.cargarPrivacidad();
    });

    const cargar = async () => {
      http.expectOne(r => r.method === 'GET').flush(ajustes);
      fixture.detectChanges();
      await fixture.whenStable();
    };

    it('no se pueden tocar ni guardar hasta conocer las reales', async () => {
      fixture.detectChanges();
      component.guardarPrivacidad();
      http.expectNone(r => r.method === 'PUT');
      expect(interruptores().length).toBe(0);

      await cargar();
      expect(interruptores().map(i => i.checked)).toEqual([true, false, false]);
    });

    it('si no se cargan lo explica y permite reintentar', async () => {
      http.expectOne(r => r.method === 'GET').flush(null, { status: 500, statusText: 'Error' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
      expect(interruptores().length).toBe(0);

      fixture.nativeElement.querySelector('.error-carga button').click();
      await cargar();
      expect(interruptores().length).toBe(3);
    });

    it('dos cambios seguidos se guardan en orden y, si uno falla, se enseña lo guardado', async () => {
      await cargar();
      const [anonimo, estadisticas] = interruptores();
      anonimo.click();
      estadisticas.click();

      http.expectOne(r => r.method === 'PUT').flush({});
      const segundo = http.expectOne(r => r.method === 'PUT');
      expect(segundo.request.body).toEqual({ ...ajustes, privacidadAnonimoPujas: false, privacidadEstadisticas: true });
      segundo.flush(null, { status: 500, statusText: 'Error' });

      expect(component.privacidad).toEqual({ ...ajustes, privacidadAnonimoPujas: false });
    });

    it('la cuenta de demostración las ve pero no las cambia', async () => {
      TestBed.inject(AuthService).currentUser.next({ usuarioID: 5, demo: true } as never);
      await cargar();
      expect(interruptores().every(i => i.matches(':disabled'))).toBeTrue();
      expect(fixture.nativeElement.querySelector('.btn-peligro').disabled).toBeTrue();
      expect(fixture.nativeElement.textContent).toContain('cuenta de demostración compartida');
    });
  });

  describe('eliminar cuenta', () => {
    const clave = 'x'.repeat(12);
    let http: HttpTestingController;
    let auth: AuthService;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
      auth = TestBed.inject(AuthService);
      auth.currentUser.next({ usuarioID: 5 } as never);
    });

    it('no llama a la API si falta la contraseña', () => {
      component.abrirEliminar();
      component.confirmarEliminar();

      http.expectNone(req => req.method === 'DELETE');
      expect(component.eliminando).toBeFalse();
    });

    it('envía la contraseña en el cuerpo, cierra la sesión y vuelve al inicio', () => {
      const navigate = spyOn(TestBed.inject(Router), 'navigate');
      const logout = spyOn(auth, 'logout');
      component.abrirEliminar();
      component.contrasenaEliminar = clave;

      component.confirmarEliminar();

      const req = http.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/usuarios/5'));
      expect(req.request.body).toEqual({ contrasena: clave });
      req.flush(null, { status: 204, statusText: 'No Content' });

      expect(logout).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/']);
    });

    it('conserva la sesión y permite reintentar si el servidor lo rechaza', () => {
      const logout = spyOn(auth, 'logout');
      component.abrirEliminar();
      component.contrasenaEliminar = clave;

      component.confirmarEliminar();
      http.expectOne(r => r.method === 'DELETE').flush(
        { message: 'No puedes eliminar la cuenta mientras tengas subastas o sorteos sin cerrar' },
        { status: 409, statusText: 'Conflict' });

      expect(logout).not.toHaveBeenCalled();
      expect(component.eliminando).toBeFalse();
      expect(component.mostrandoEliminar).toBeTrue();
    });

    it('cancelar limpia el formulario', () => {
      component.abrirEliminar();
      component.contrasenaEliminar = clave;

      component.cancelarEliminar();

      expect(component.mostrandoEliminar).toBeFalse();
      expect(component.contrasenaEliminar).toBe('');
    });
  });

  describe('descargar datos', () => {
    let http: HttpTestingController;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
      TestBed.inject(AuthService).currentUser.next({ usuarioID: 5 } as never);
    });

    it('pide la exportación y guarda el archivo recibido', () => {
      const guardar = spyOn(component, 'guardarArchivo');
      component.descargarDatos();

      const req = http.expectOne(r => r.method === 'GET' && r.url.endsWith('/usuarios/5/exportar'));
      expect(req.request.responseType).toBe('blob');
      const contenido = new Blob(['{}'], { type: 'application/json' });
      req.flush(contenido);

      expect(guardar).toHaveBeenCalledWith(contenido, 'bidco-mis-datos.json');
      expect(component.descargando).toBeFalse();
    });

    it('no guarda nada y permite reintentar si falla la descarga', () => {
      const guardar = spyOn(component, 'guardarArchivo');
      component.descargarDatos();

      http.expectOne(r => r.method === 'GET').flush(new Blob(), { status: 500, statusText: 'Error' });

      expect(guardar).not.toHaveBeenCalled();
      expect(component.descargando).toBeFalse();
    });
  });
});

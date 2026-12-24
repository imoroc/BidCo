import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { EN_SEGUNDO_PLANO } from '../services/autenticacion.base';
import { SesionCaducadaService } from '../services/sesion-caducada.service';

/** Aquí un 401 significa «credenciales incorrectas» o «no hay sesión», no que haya caducado. */
const SIN_SESION_PREVIA = /\/(login|admin\/sesion)\/?$/;

/** Peticiones de administración: van con la cookie de sesión y la cabecera contra CSRF. */
const esDeAdministracion = (req: HttpRequest<unknown>) =>
  req.url.startsWith(`${environment.apiUrl}/admin/`) || req.headers.has('X-Requested-With');

/**
 * Si la API responde 401 a una petición con sesión, la sesión ha caducado: se cierra la que corresponda
 * (administración, usuario o experto) y se lleva a su pantalla de acceso.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  // Los servicios se piden al fallar y no antes: la propia sesión hace peticiones mientras se construye.
  const injector = inject(Injector);

  return next(req).pipe(
    catchError((error: unknown) => {
      const caducada = error instanceof HttpErrorResponse && error.status === 401
        && req.url.startsWith(environment.apiUrl) && !SIN_SESION_PREVIA.test(req.url);
      if (caducada) {
        const sesiones = injector.get(SesionCaducadaService);
        if (esDeAdministracion(req)) {
          sesiones.cerrarAdministracion();
        } else {
          sesiones.cerrar(req.headers.get('Authorization'), req.context.get(EN_SEGUNDO_PLANO));
        }
      }
      return throwError(() => error);
    })
  );
};

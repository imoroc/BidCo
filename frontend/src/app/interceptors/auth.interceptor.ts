import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SesionStore } from '../services/sesion.store';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Never attach local credentials to third-party or unrelated URLs.
  // Una petición que ya trae su token lo conserva: al entrar, el perfil se pide antes de abrir la sesión.
  if (!req.url.startsWith(environment.apiUrl) || req.headers.has('Authorization')) {
    return next(req);
  }

  const token = inject(SesionStore).token();

  if (!token) {
    return next(req);
  }

  return next(req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`
    }
  }));
};

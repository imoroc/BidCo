import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AdminService } from './admin.service';

/** Exige sesión de administración. Tras recargar la página se le pregunta al servidor, que es quien la guarda. */
export const adminGuard: CanActivateFn = () => {
  const admin = inject(AdminService);
  const acceso = inject(Router).createUrlTree(['/admin/login']);
  if (admin.sesionAbierta()) {
    return true;
  }
  return admin.comprobarSesion().pipe(
    map(abierta => abierta || acceso),
    catchError(() => of(acceso))
  );
};

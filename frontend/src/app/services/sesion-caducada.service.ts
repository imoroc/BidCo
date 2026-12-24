import { Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router } from '@angular/router';

import { AdminService } from './admin.service';
import { AuthExpertService } from './auth.expert.service';
import { AuthService } from './auth.service';
import { SesionStore } from './sesion.store';
import { ToastService } from './toast.service';
import { userGuard } from './user.guard';

const CADUCADA = 'Tu sesión ha caducado. Vuelve a entrar.';

/** Qué hacer cuando una sesión deja de valer: la ha rechazado el servidor o se ha cerrado en otra pestaña. */
@Injectable({ providedIn: 'root' })
export class SesionCaducadaService {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly expertAuth = inject(AuthExpertService);
  private readonly admin = inject(AdminService);
  private readonly sesion = inject(SesionStore);
  private readonly toast = inject(ToastService);

  /** Al cerrar la sesión en otra pestaña, esta no puede seguir enseñando una página privada. */
  vigilarOtrasPestanas(): void {
    this.sesion.cambiosEnOtraPestana$.subscribe(() => this.salirDePaginaPrivada());
  }

  /**
   * El servidor ha rechazado una petición con esta cabecera Authorization. Si no es la de la sesión abierta
   * (respuesta tardía de una anterior), no hay nada que cerrar.
   */
  cerrar(autorizacion: string | null, enSegundoPlano: boolean): void {
    if (autorizacion === this.cabecera('user')) {
      this.auth.logout();
      if (enSegundoPlano) {
        this.salirDePaginaPrivada();
      } else {
        this.irAlAcceso('/login');
      }
    } else if (autorizacion === this.cabecera('expert')) {
      this.expertAuth.logout();
      if (!enSegundoPlano) {
        this.irAlAcceso('/expert');
      }
    }
  }

  cerrarAdministracion(): void {
    this.admin.olvidarSesion();
    this.irAlAcceso('/admin/login');
  }

  private cabecera(rol: 'user' | 'expert'): string | undefined {
    const token = this.sesion.tokenDe(rol);
    return token ? `Bearer ${token}` : undefined;
  }

  private irAlAcceso(ruta: string): void {
    this.toast.info(CADUCADA);
    this.router.navigate([ruta]);
  }

  private salirDePaginaPrivada(): void {
    if (!this.auth.isLoggedIn() && this.exigeSesion(this.router.routerState.snapshot.root)) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
    }
  }

  private exigeSesion(ruta: ActivatedRouteSnapshot): boolean {
    return !!ruta.routeConfig?.canActivate?.includes(userGuard) || ruta.children.some(hija => this.exigeSesion(hija));
  }
}

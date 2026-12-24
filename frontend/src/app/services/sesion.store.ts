import { Injectable } from '@angular/core';
import { Observable, filter, fromEvent, map } from 'rxjs';

export type RolSesion = 'user' | 'expert';

/** Claves de la sesión en el navegador. Se mantienen para no cerrar las sesiones ya iniciadas. */
const CLAVES: Record<RolSesion, { token: string; perfil: string }> = {
  user: { token: 'authToken', perfil: 'authUser' },
  expert: { token: 'authTokenExpert', perfil: 'authExpert' }
};
const TODAS_LAS_CLAVES = new Set(Object.values(CLAVES).flatMap(({ token, perfil }) => [token, perfil]));

/**
 * Único punto de acceso al almacenamiento de la sesión: ningún otro fichero debe leer ni escribir
 * estas claves a mano. Los servicios de autenticación siguen siendo dos, pero comparten este almacén.
 */
@Injectable({ providedIn: 'root' })
export class SesionStore {
  /** Otra pestaña ha abierto, renovado o cerrado una sesión. El navegador no avisa de los cambios de esta. */
  readonly cambiosEnOtraPestana$: Observable<void> = fromEvent<StorageEvent>(window, 'storage').pipe(
    // La clave es null si se vacía el almacén entero.
    filter(evento => evento.key === null || TODAS_LAS_CLAVES.has(evento.key)),
    map(() => undefined)
  );

  /** Token de la sesión activa (usuario o, si no hay, experto), o null sin sesión. */
  token(): string | null {
    return this.tokenDe('user') ?? this.tokenDe('expert');
  }

  /** Rol de la sesión activa: el de usuario tiene prioridad, igual que el token. */
  rol(): RolSesion | null {
    if (this.tokenDe('user')) {
      return 'user';
    }
    return this.tokenDe('expert') ? 'expert' : null;
  }

  /**
   * Con `recordar` la sesión sobrevive a cerrar el navegador; sin él dura lo que dure la pestaña.
   * Sustituye por completo a la sesión anterior de ese rol.
   */
  abrir(rol: RolSesion, token: string, perfil: unknown, recordar: boolean): void {
    this.limpiar(rol);
    const almacen = recordar ? localStorage : sessionStorage;
    almacen.setItem(CLAVES[rol].token, token);
    almacen.setItem(CLAVES[rol].perfil, JSON.stringify(perfil));
  }

  /** Cambia el token (p. ej. tras cambiar la contraseña) sin tocar el perfil ni dónde estaba guardada la sesión. */
  renovarToken(rol: RolSesion, token: string): void {
    this.almacen(rol).setItem(CLAVES[rol].token, token);
  }

  tokenDe(rol: RolSesion): string | null {
    return this.almacen(rol).getItem(CLAVES[rol].token);
  }

  /** Perfil guardado, o null si no hay o no se puede leer (el almacén lo puede haber tocado cualquiera). */
  perfilDe<T>(rol: RolSesion): T | null {
    try {
      return JSON.parse(this.almacen(rol).getItem(CLAVES[rol].perfil) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }

  guardarPerfil(rol: RolSesion, perfil: unknown): void {
    this.almacen(rol).setItem(CLAVES[rol].perfil, JSON.stringify(perfil));
  }

  limpiar(rol: RolSesion): void {
    for (const almacen of [localStorage, sessionStorage]) {
      almacen.removeItem(CLAVES[rol].token);
      almacen.removeItem(CLAVES[rol].perfil);
    }
  }

  private almacen(rol: RolSesion): Storage {
    return sessionStorage.getItem(CLAVES[rol].token) ? sessionStorage : localStorage;
  }
}

import { HttpClient, HttpContext, HttpErrorResponse, HttpContextToken } from '@angular/common/http';
import { Directive, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { jwtDecode } from 'jwt-decode';
import { BehaviorSubject, Observable, Subscription, defer, distinctUntilChanged, tap } from 'rxjs';

import { RolSesion, SesionStore } from './sesion.store';

/** Petición que no ha pedido el usuario: si la sesión ha caducado se cierra sin sacarle de una página pública. */
export const EN_SEGUNDO_PLANO = new HttpContextToken<boolean>(() => false);

/**
 * Sesión de un rol (usuario o experto): lo que está en `SesionStore` manda y aquí se publica como observables.
 * La sesión se abre de una vez, con el token y el perfil ya cargado, así que nadie ve una a medias.
 */
// Directive sin selector: es lo que pide Angular para heredar de una clase abstracta que usa inject().
@Directive()
export abstract class Autenticacion<P extends object> {
  protected readonly http = inject(HttpClient);
  private readonly sesion = inject(SesionStore);
  private readonly loggedIn = new BehaviorSubject<boolean>(false);
  private peticionPerfil?: Subscription;

  readonly currentUser = new BehaviorSubject<P | null>(null);
  readonly currentUser$ = this.currentUser.asObservable();
  readonly isLoggedIn$ = this.loggedIn.pipe(distinctUntilChanged());

  protected constructor(
    private readonly rol: RolSesion,
    protected readonly apiUrl: string,
    private readonly idDe: (perfil: P) => number
  ) {
    this.sincronizar();
    this.sesion.cambiosEnOtraPestana$.pipe(takeUntilDestroyed()).subscribe(() => this.sincronizar());
    if (this.isLoggedIn()) {
      this.refrescarPerfil();
    } else {
      this.recuperarPerfil();
    }
  }

  /** Lectura síncrona de la sesión (usada por userGuard). */
  isLoggedIn(): boolean {
    return this.loggedIn.value;
  }

  /** Carga el perfil del token recibido y solo entonces abre la sesión. Si falla, no queda nada guardado. */
  abrirSesion(token: string, recordar: boolean): Observable<P> {
    return this.pedirPerfil(token).pipe(tap(perfil => {
      this.peticionPerfil?.unsubscribe();
      this.sesion.abrir(this.rol, token, perfil, recordar);
      this.sincronizar();
    }));
  }

  /** Vuelve a pedir el perfil (p. ej. tras pujar o verificar el correo). Sin sesión no hace nada. */
  refrescarPerfil(): void {
    const token = this.sesion.tokenDe(this.rol);
    if (!token || !this.isLoggedIn()) {
      return;
    }
    // La petición nueva sustituye a la anterior: su respuesta podría llegar después con un saldo ya viejo.
    this.peticionPerfil?.unsubscribe();
    this.peticionPerfil = this.pedirPerfil(token, true).subscribe({
      next: perfil => this.guardarPerfil(perfil),
      error: () => {
        // Si falla se conserva lo que hay; un 401 ya lo trata el interceptor.
      }
    });
  }

  /** Guarda los datos nuevos del perfil. Ignora los que llegan tarde, de una sesión que ya no es la abierta. */
  guardarPerfil(perfil: P): void {
    const actual = this.currentUser.value;
    if (!actual || this.idDe(actual) !== this.idDe(perfil)) {
      return;
    }
    this.sesion.guardarPerfil(this.rol, perfil);
    this.currentUser.next(perfil);
  }

  logout(): void {
    this.peticionPerfil?.unsubscribe();
    this.sesion.limpiar(this.rol);
    this.sincronizar();
  }

  /** Publica lo que hay en el almacén, que puede haber cambiado desde otra pestaña. */
  private sincronizar(): void {
    const perfil = this.sesion.tokenDe(this.rol) ? this.sesion.perfilDe<P>(this.rol) : null;
    this.currentUser.next(perfil);
    this.loggedIn.next(perfil !== null);
  }

  /** Un token sin perfil (sesión guardada a medias por una versión anterior) se completa o se descarta. */
  private recuperarPerfil(): void {
    const token = this.sesion.tokenDe(this.rol);
    if (!token) {
      return;
    }
    this.peticionPerfil = this.pedirPerfil(token, true).subscribe({
      next: perfil => {
        this.sesion.guardarPerfil(this.rol, perfil);
        this.sincronizar();
      },
      error: error => {
        // Un token ilegible no sirve; con un fallo del servidor se conserva para probar en la próxima carga.
        if (!(error instanceof HttpErrorResponse)) {
          this.logout();
        }
      }
    });
  }

  private pedirPerfil(token: string, enSegundoPlano = false): Observable<P> {
    return defer(() => this.http.get<P>(`${this.apiUrl}/${Number(jwtDecode(token).sub)}`, {
      headers: { Authorization: `Bearer ${token}` },
      context: new HttpContext().set(EN_SEGUNDO_PLANO, enSegundoPlano)
    }));
  }
}

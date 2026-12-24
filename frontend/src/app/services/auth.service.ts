import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { UserService } from './user.service';
import { ExpertoResponse, ExpertService } from './expert.service';
import { jwtDecode } from 'jwt-decode';
import { environment } from '../../environments/environment';
import { SesionStore } from './sesion.store';

export interface UsuarioResponse {
  usuarioID: number;
  nombreUsuario: string;
  correoElectronico: string;
  contrasena?: string;
  ciudad: string;
  codigoPostal: string;
  calle: string;
  numeroPiso: number;
  letraPiso?: string;
  pais: string;
  saldo?: number;
  puntos?: number;
  correoVerificado?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private loggedIn = new BehaviorSubject<boolean>(false);
  public currentUser = new BehaviorSubject<UsuarioResponse | null>(null);
  private userRole = new BehaviorSubject<string | null>(null);

  public isLoggedIn$ = this.loggedIn.asObservable();
  public currentUser$ = this.currentUser.asObservable();
  public userRole$ = this.userRole.asObservable();

  private userApiUrl: string = `${environment.apiUrl}/usuarios`;

  constructor(
    private http: HttpClient,
    private userService: UserService,
    private expertService: ExpertService,
    private sesion: SesionStore
  ) {
    const token = this.sesion.tokenUsuario();
    const userData = this.sesion.perfilUsuario();

    if (token && userData) {
      this.loggedIn.next(true);
      this.currentUser.next(JSON.parse(userData));

      this.loadUserProfile(this.currentUser.value!.usuarioID).subscribe({
        next: (updatedUser) => {
          this.sesion.guardarPerfilUsuario(updatedUser);
          this.currentUser.next(updatedUser);
        },
        error: () => {
          // Si falla la recarga del perfil, no cerramos sesión
        }
      });
    }
  }

  loginUser(loginData: { identificador: string; contrasena: string }) {
    return this.http.post<{ token: string }>(
      `${this.userApiUrl}/login`,
      loginData,
      { withCredentials: true }
    );
  }

  setUserFromToken(token: string, recordar = true): void {
    this.sesion.guardarTokenUsuario(token, recordar);
    this.loggedIn.next(true);
    this.userService
      .getUserById(+(jwtDecode(token).sub ?? 0))
      .subscribe({
        next: (user) => this.setUser(user),
        error: () => this.logout()
      });
  }

  loadUserProfile(userID: number): Observable<UsuarioResponse> {
    const token = this.sesion.tokenUsuario();
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    return this.http.get<UsuarioResponse>(`${this.userApiUrl}/${userID}`, { headers });
  }

  /** Vuelve a pedir el perfil (p. ej. tras verificar el correo). Sin sesión no hace nada. */
  refrescarUsuario(): void {
    const actual = this.currentUser.value;
    if (!actual) {
      return;
    }
    this.loadUserProfile(actual.usuarioID).subscribe({
      next: (usuario) => this.setUser(usuario),
      error: () => {
        // Si falla no se cierra sesión: el aviso se actualizará en la próxima carga.
      }
    });
  }

  setUser(user: UsuarioResponse): void {
    this.currentUser.next(user);
    this.sesion.guardarPerfilUsuario(user);
    this.setUserRole('user');
  }

  setUserRole(role: string | null): void {
    this.userRole.next(role);
  }

  /** Lectura síncrona de la sesión de usuario (usada por userGuard). */
  isLoggedIn(): boolean {
    return this.loggedIn.getValue();
  }

  // Método público para leer el rol de forma síncrona (usado por AdminGuard)
  getCurrentRole(): string | null {
    return this.userRole.getValue();
  }

  logout(): void {
    this.loggedIn.next(false);
    this.currentUser.next(null);
    this.setUserRole(null);
    this.sesion.limpiarUsuario();
  }
}
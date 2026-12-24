import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Autenticacion } from './autenticacion.base';
import { UsuarioResponse } from './user.service';

export type { UsuarioResponse };

@Injectable({ providedIn: 'root' })
export class AuthService extends Autenticacion<UsuarioResponse> {
  constructor() {
    super('user', `${environment.apiUrl}/usuarios`, usuario => usuario.usuarioID);
  }

  loginUser(loginData: { identificador: string; contrasena: string }): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(`${this.apiUrl}/login`, loginData);
  }
}

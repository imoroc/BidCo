import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Autenticacion } from './autenticacion.base';

export interface ExpertoResponse {
  trabajadorID: number;
  nombreUsuario: string;
  correoElectronico: string;
}

@Injectable({ providedIn: 'root' })
export class AuthExpertService extends Autenticacion<ExpertoResponse> {
  constructor() {
    super('expert', `${environment.apiUrl}/trabajadores`, experto => experto.trabajadorID);
  }

  loginExpert(loginData: { identificador: string; contraseña: string; rol: boolean }): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(`${this.apiUrl}/login`, loginData);
  }
}

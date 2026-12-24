import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { mensajeDeError } from '../utils/errores-api';

export interface MensajeRespuesta {
  mensaje: string;
}

/** Recuperación de contraseña por correo: endpoints públicos, sin sesión. */
@Injectable({ providedIn: 'root' })
export class RecuperacionService {
  private readonly apiUrl = `${environment.apiUrl}/usuarios`;

  constructor(private readonly http: HttpClient) {}

  solicitar(correo: string): Observable<MensajeRespuesta> {
    return this.http.post<MensajeRespuesta>(`${this.apiUrl}/recuperar-contrasena`, { correo });
  }

  restablecer(token: string, contrasena: string): Observable<MensajeRespuesta> {
    return this.http.post<MensajeRespuesta>(`${this.apiUrl}/restablecer-contrasena`, { token, contrasena });
  }
}

/** Mensaje legible para un error de estos endpoints; el servidor ya envía textos claros en 400, 429 y 503. */
export function mensajeDeRecuperacion(err: unknown): string {
  return mensajeDeError(err, 'No se ha podido completar la operación. Inténtalo de nuevo más tarde.');
}

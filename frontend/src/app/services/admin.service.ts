// src/app/services/admin.service.ts
import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AdminLoginDTO {
  username: string;
  password: string;
  rol: boolean;
}

export interface SorteoDTO {
  nombreArticulo:     string;
  descripcion:        string;
  fechaInicio:        string;         // Formato "YYYY-MM-DD"
  fechaFin:           string;         // Formato "YYYY-MM-DD"
  puntosNecesarios:   number;
  imagen:             File | null;    // Para adjuntar la imagen en FormData
  categoria:          string;
}

export interface ExpertDTO {
  nombreUsuario:     string;
  correoElectronico: string;
  contrasena:        string;
  experto:           boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly api = `${environment.apiUrl}/admin`;

  // Cabecera exigida por el backend en las peticiones de administración (protección CSRF).
  private readonly adminHeaders = new HttpHeaders({ 'X-Requested-With': 'BidCo' });

  /** La sesión vive en una cookie que el navegador no deja leer: aquí solo se anota si el servidor la ha aceptado. */
  private readonly _sesionAbierta = signal(false);
  readonly sesionAbierta = this._sesionAbierta.asReadonly();

  constructor(private readonly http: HttpClient) {}

  loginAdmin(dto: AdminLoginDTO): Observable<void> {
    return this.http.post<void>(
      `${this.api}/login`,
      dto, 
      { withCredentials: true }
    );
  }

  /**
   * Pregunta al servidor si la cookie de administración vale. Es false si no hay sesión o si el navegador no
   * envía la cookie; cualquier otro fallo (sin red, servidor arrancando) se propaga.
   */
  comprobarSesion(): Observable<boolean> {
    return this.http.get<void>(`${this.api}/sesion`, { withCredentials: true }).pipe(
      map(() => true),
      catchError(err => err?.status === 401 ? of(false) : throwError(() => err)),
      tap(abierta => this._sesionAbierta.set(abierta))
    );
  }

  olvidarSesion(): void {
    this._sesionAbierta.set(false);
  }

  /** Cierra la sesión en el servidor: borrar solo el estado del navegador dejaría viva la cookie. */
  cerrarSesion(): Observable<void> {
    this.olvidarSesion();
    return this.http.post<void>(`${this.api}/logout`, null, { withCredentials: true, headers: this.adminHeaders });
  }

  createSorteo(sorteo: any, imagen: File | null) {
    const formData = new FormData();
    formData.append('sorteo', new Blob([JSON.stringify({
      nombreArticulo: sorteo.nombreArticulo,
      descripcion: sorteo.descripcion,
      fechaInicio: sorteo.fechaInicio,
      fechaFin: sorteo.fechaFin,
      puntosNecesarios: sorteo.puntosNecesarios,
      categoria: sorteo.categoria
    })], { type: 'application/json' }));
  
    if (imagen) {
      formData.append('imagen', imagen, imagen.name);
    }

    return this.http.post<void>(`${this.api}/sorteos`, formData, { withCredentials: true, headers: this.adminHeaders });
  }
  

  /** Retira una subasta por moderación. Solo la administración; el motivo llega al creador por correo. */
  retirarSubasta(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(
      `${this.api}/subastas/${id}/retirar`,
      { motivo },
      { withCredentials: true, headers: this.adminHeaders }
    );
  }

  createExpert(dto: ExpertDTO): Observable<void> {
    return this.http.post<void>(
      `${environment.apiUrl}/trabajadores`, // Corregido: antes era relativo
      dto,
      { withCredentials: true, headers: this.adminHeaders }
    );
  }
}
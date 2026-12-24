import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ComentarioCreateDTO {
  comentario: string;
  precioEstimado: number;
  subastaID: number;
  trabajadorId: number;
}

export interface ComentarioResponseDTO {
  comentarioID: number;
  comentario: string;
  precioEstimado: number;
  subastaID: number;
  trabajadorID: number;
  /** Nombre del experto que la firma. */
  autor: string;
}

@Injectable({
  providedIn: 'root'
})
export class CommentService {
  private readonly apiUrl = `${environment.apiUrl}/comentarios`;

  constructor(private readonly http: HttpClient) {}

  // ✅ Obtener comentarios por subasta con nuevo endpoint
  getComments(auctionId: number): Observable<ComentarioResponseDTO[]> {
    return this.http.get<ComentarioResponseDTO[]>(`${this.apiUrl}/subasta/${auctionId}`);
  }

  // Crear comentario nuevo
  createComment(comment: ComentarioCreateDTO): Observable<ComentarioResponseDTO> {
    return this.http.post<ComentarioResponseDTO>(`${this.apiUrl}/nuevo`, comment);
  }

  // Editar comentario existente
  editComment(id: number, newComment: ComentarioCreateDTO): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/editar/${id}`, newComment);
  }
}

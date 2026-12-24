import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SubastaResponseDTO {
    subastaID: number;
    nombreArticulo: string;
    precioFinal: string;
    categoria: string;
    subastaNormal: boolean;
    fechaFinal: string;
}

/** Ficha completa de una subasta (el listado no incluye la descripción). */
export interface SubastaDetalleDTO extends SubastaResponseDTO {
    descripcion: string;
}

export interface SubastaEdicionDTO {
    nombreArticulo: string;
    descripcion: string;
    categoria: string;
}

export interface Filtro {
    minPrice: number, 
    maxPrice: number, 
    categories: string[], 
    dateOrder: string,
    /** Solo en el cliente: la API no lo recibe. Por defecto se ocultan las vencidas. */
    mostrarVencidas?: boolean
}

@Injectable({
    providedIn: 'root'
})
export class SubastaService {
    private readonly subastasUrl = `${environment.apiUrl}/subastas`;

    constructor(private readonly http: HttpClient) {}

    obtenerSubasta(id: number): Observable<SubastaDetalleDTO> {
        return this.http.get<SubastaDetalleDTO>(`${this.subastasUrl}/${id}`);
    }

    actualizarSubasta(id: number, datos: SubastaEdicionDTO): Observable<SubastaResponseDTO> {
        return this.http.put<SubastaResponseDTO>(`${this.subastasUrl}/${id}`, datos);
    }

    cancelarSubasta(id: number): Observable<void> {
        return this.http.delete<void>(`${this.subastasUrl}/${id}`);
    }

    getSubastasFiltradasNormal(filtro: HttpParams): Observable<SubastaResponseDTO[]> {
        return this.http.get<SubastaResponseDTO[]>(`${this.subastasUrl}/filtro-normal`, {params: filtro});
    }

    getSubastasFiltradasCiega(filtro: HttpParams): Observable<SubastaResponseDTO[]> {
        return this.http.get<SubastaResponseDTO[]>(`${this.subastasUrl}/filtro-ciega`, {params: filtro});
    }

    getSubastasFiltradasMisSubastas(filtro: HttpParams, id: number): Observable<SubastaResponseDTO[]> {
        var params = new HttpParams();
        params = filtro.append("id", id);
        return this.http.get<SubastaResponseDTO[]>(`${this.subastasUrl}/filtro-mis-subastas`, {params: params});
    }

    getSubastasFiltradasMisPujas(filtro: HttpParams, id: number): Observable<SubastaResponseDTO[]> {
        var params = new HttpParams();
        params = filtro.append("id", id);
        return this.http.get<SubastaResponseDTO[]>(`${this.subastasUrl}/filtro-mis-pujas`, {params: params});
    }

    getSubastasFiltradasPorNombre(filtro: HttpParams, searchTerm: string): Observable<SubastaResponseDTO[]> {
        var params = new HttpParams();
        params = filtro.append("searchTerm", searchTerm);
        return this.http.get<SubastaResponseDTO[]>(`${this.subastasUrl}/filtro-nombre`, {params: params});
    }
}

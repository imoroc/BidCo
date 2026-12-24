import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SubastaResponseDto {
    subastaID: number;
    nombreArticulo: string;
    descripcion: string;
    fechaInicial: string;
    fechaFinal: string;
    precioInicial: number;
    precioFinal: number;
    imagen: string;
    creadorId: number;
    comentarios: any[];
    pujas: any[];
    privacidad_anonimo: boolean;
    /** false en las subastas a ciegas (el precio final no se muestra). */
    subastaNormal?: boolean;
    /** Ya está cerrada y alguien ganó; quién, solo se sabe enmascarado. */
    tieneGanador?: boolean;
}

export interface SorteoResponseDto {
    sorteoID: number;
    nombreArticulo: string;
    descripcion: string;
    fechaInicio: string;
    fechaFin: string;
    puntosNecesarios: number;
    imagen: string;
    /** Nombre enmascarado; null si no ha terminado o no participó nadie. */
    ganador: string | null;
    tieneGanador: boolean;
}

/** Lo que ha ganado el usuario con sesión, por identificador. */
export interface GanadosDto {
    subastas: number[];
    sorteos: number[];
}

export interface PerfilPublicoDto {
    nombreUsuario: string;
    privacidadAnonimoPujas: boolean;
}

export interface PujaCreateDTO {
    importe: number;
    fecha: string;
    subastaId: number;
    pujadorId: number;
}

export interface PujaResponseDTO {
    pujaID: number;
    importe: number;
    fecha: string;
    ganadora: boolean;
    subastaID: number;
    pujadorID: number;
}

export interface PujaSorteoCreateDTO {
    puntos: number;
    fecha: string;
    sorteoId: number;
    pujadorId: number;
}

/** Una puja tal como la ve cualquiera (historial y puja más alta): el pujador llega ya enmascarado. */
export interface PujaHistorialDto {
    pujador: string;
    importe: number;
    fecha: string;
}

export interface PujaSorteoResponseDTO {
    pujaID: number;
    puntos: number;
    fecha: string;
    sorteoID: number;
    pujadorID: number;
}

@Injectable({ providedIn: 'root' })
export class ProductoService {
    private readonly subastaUrl = `${environment.apiUrl}/subastas`;
    private readonly pujaSubastaUrl = `${environment.apiUrl}/pujas`;
    private readonly sorteoUrl = `${environment.apiUrl}/sorteos`;
    private readonly pujaSorteoUrl = `${environment.apiUrl}/pujas-sorteo`;
    private readonly usuarioUrl = `${environment.apiUrl}/usuarios`;

    constructor(private readonly http: HttpClient) {}

    getSubastaPorId(id: number): Observable<any> {
        return this.http.get(`${this.subastaUrl}/${id}`);
    }

    getSorteoPorId(id: number): Observable<any> {
        return this.http.get(`${this.sorteoUrl}/${id}`);
    }

    getPerfilPublicoPorId(id: number): Observable<PerfilPublicoDto> {
        return this.http.get<PerfilPublicoDto>(`${this.usuarioUrl}/${id}/publico`);
    }

    crearPuja(puja: PujaCreateDTO): Observable<PujaResponseDTO> {
        return this.http.post<PujaResponseDTO>(this.pujaSubastaUrl, puja);
    }

    /** 404 si no hay pujas; 403 en una subasta a ciegas que sigue abierta. */
    obtenerPujaMaximaPorSubasta(subastaId: number): Observable<PujaHistorialDto> {
        return this.http.get<PujaHistorialDto>(`${this.pujaSubastaUrl}/mayor/${subastaId}`);
    }

    obtenerHistorialPujas(subastaId: number): Observable<PujaHistorialDto[]> {
        return this.http.get<PujaHistorialDto[]>(`${this.pujaSubastaUrl}/historial/${subastaId}`);
    }

    obtenerGanados(usuarioId: number): Observable<GanadosDto> {
        return this.http.get<GanadosDto>(`${this.usuarioUrl}/${usuarioId}/ganados`);
    }

    finalizarSubasta(id: number) {
        return this.http.put<void>(`${this.subastaUrl}/final/${id}`, {});
    }

    crearPujaSorteo(puja: PujaSorteoCreateDTO) {
        return this.http.post<PujaSorteoResponseDTO>(this.pujaSorteoUrl, puja);
    }

    finalizarSorteo(id: number) {
        return this.http.put<SorteoResponseDto>(`${this.sorteoUrl}/final/${id}`, {});
    }
}

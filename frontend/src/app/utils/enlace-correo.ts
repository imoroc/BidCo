import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Token de un enlace recibido por correo. Lo quita de la barra de direcciones y del historial: quien use
 * después el navegador, o vea la pantalla, podría aprovecharlo. Llamar al construir el componente.
 */
export function leerTokenDelEnlace(): string {
    const token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';
    if (token) {
        const location = inject(Location);
        location.replaceState(location.path().split('?')[0]);
    }
    return token;
}

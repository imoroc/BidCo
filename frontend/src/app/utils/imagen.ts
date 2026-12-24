/** Se muestra si un artículo no tiene foto: sin ella, `ngSrc` falla y deja a medias el listado entero. */
export const IMAGEN_SIN_FOTO = '/icon-512.png';

const TIPOS_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const TAMANO_MAXIMO = 8 * 1024 * 1024;

/** Motivo por el que el servidor rechazaría la imagen; cadena vacía si vale. */
export function errorDeImagen(archivo: File): string {
    if (!TIPOS_PERMITIDOS.has(archivo.type)) {
        return 'La imagen debe ser JPG, PNG o WEBP.';
    }
    return archivo.size > TAMANO_MAXIMO ? 'La imagen no puede superar los 8 MB.' : '';
}

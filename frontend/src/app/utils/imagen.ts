const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO = 8 * 1024 * 1024;

/** Motivo por el que el servidor rechazaría la imagen; cadena vacía si vale. */
export function errorDeImagen(archivo: File): string {
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
        return 'La imagen debe ser JPG, PNG o WEBP.';
    }
    return archivo.size > TAMANO_MAXIMO ? 'La imagen no puede superar los 8 MB.' : '';
}

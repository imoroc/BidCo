/** Las mismas reglas que aplica el servidor a los nombres de usuario y las contraseñas nuevos. */
const NOMBRE_USUARIO = /^[\p{L}\p{N}._-]{3,50}$/u;
export const CONTRASENA_MIN = 10;
/** bcrypt solo tiene en cuenta los primeros 72 bytes: una letra con tilde ocupa dos y un emoji, cuatro. */
const CONTRASENA_MAX_BYTES = 72;

export const AYUDA_USUARIO = 'De 3 a 50 letras o números; también puntos, guiones y guiones bajos. Sin espacios ni @.';
export const AYUDA_CONTRASENA = `Al menos ${CONTRASENA_MIN} caracteres. Como máximo ${CONTRASENA_MAX_BYTES}, algo menos si lleva tildes o emojis.`;

/** Motivo por el que el nombre no vale, o null si es correcto. */
export function errorNombreUsuario(nombre: string): string | null {
    return NOMBRE_USUARIO.test(nombre.trim()) ? null : `Nombre de usuario no válido. ${AYUDA_USUARIO}`;
}

/** Motivo por el que la contraseña no vale, o null si es correcta. */
export function errorContrasena(contrasena: string): string | null {
    if (contrasena.length < CONTRASENA_MIN) {
        return `La contraseña debe tener al menos ${CONTRASENA_MIN} caracteres.`;
    }
    return new TextEncoder().encode(contrasena).length > CONTRASENA_MAX_BYTES
        ? `La contraseña es demasiado larga: no puede ocupar más de ${CONTRASENA_MAX_BYTES} bytes.`
        : null;
}

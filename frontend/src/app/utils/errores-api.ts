/** Lo que interesa de un fallo de HttpClient; `error` es el cuerpo de la respuesta, si lo hay. */
interface FalloApi {
    status?: number;
    error?: { message?: unknown; errors?: Record<string, unknown> } | null;
}

/** Fallos que se deben a que el servidor aún está arrancando (plan gratuito de Render). */
export const ESTADOS_TRANSITORIOS = [0, 502, 503, 504];

const SIN_CONEXION = 'No se ha podido conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo en un momento.';
const ARRANCANDO = 'El servidor no está disponible ahora mismo; puede estar arrancando. Inténtalo de nuevo en un minuto.';

/** Motivo que envía el servidor. Si es un error de validación, el de cada campo, que es más concreto. */
function motivoDelServidor(cuerpo: FalloApi['error']): string {
    const deCampos = Object.values(cuerpo?.errors ?? {}).filter(texto => typeof texto === 'string');
    const motivo = deCampos.length > 0 ? deCampos.join('. ') : cuerpo?.message;
    return typeof motivo === 'string' ? motivo.trim() : '';
}

/** Texto para el usuario: el motivo del servidor, el problema de conexión o, si no se sabe, `porDefecto`. */
export function mensajeDeError(fallo: unknown, porDefecto: string): string {
    const { status, error } = (fallo ?? {}) as FalloApi;
    if (status === 0) {
        return SIN_CONEXION;
    }
    const motivo = motivoDelServidor(error);
    if (motivo) {
        return motivo;
    }
    return ESTADOS_TRANSITORIOS.includes(status ?? -1) ? ARRANCANDO : porDefecto;
}

/** Texto para un inicio de sesión fallido, común a usuarios, expertos y administración. */
export function mensajeDeAcceso(fallo: unknown): string {
    if ((fallo as FalloApi)?.status === 401) {
        return 'Credenciales incorrectas. Revisa tu identificador y contraseña.';
    }
    return mensajeDeError(fallo, 'No se ha podido iniciar sesión. Inténtalo de nuevo.');
}

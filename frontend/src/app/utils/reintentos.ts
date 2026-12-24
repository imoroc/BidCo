import { MonoTypeOperatorFunction, defer, retry, throwError, timer } from 'rxjs';

import { ESTADOS_TRANSITORIOS } from './errores-api';

/** Lo que puede tardar en arrancar el servidor (plan gratuito de Render), con margen. */
export const TIEMPO_ARRANQUE_MS = 90_000;
const ESPERA_MAXIMA_MS = 8000;

/**
 * Repite una lectura mientras el servidor arranca, con espera creciente. Los demás errores, y los de red si el
 * navegador sabe que no hay conexión, se propagan de inmediato. No usar con peticiones que modifican datos.
 */
export function reintentarSiArranca<T>(): MonoTypeOperatorFunction<T> {
    return origen => defer(() => {
        const limite = Date.now() + TIEMPO_ARRANQUE_MS;
        return origen.pipe(retry({
            delay: (error, intento) => {
                const espera = Math.min(intento * 2000, ESPERA_MAXIMA_MS);
                const reintentar = ESTADOS_TRANSITORIOS.includes(error?.status)
                    && navigator.onLine !== false
                    && Date.now() + espera <= limite;
                return reintentar ? timer(espera) : throwError(() => error);
            }
        }));
    });
}

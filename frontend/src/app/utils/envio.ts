import { signal } from '@angular/core';
import { Observable, Observer, defer, finalize } from 'rxjs';

/**
 * Envío de un formulario sin repeticiones: mientras hay una petición en curso, las siguientes se ignoran.
 * La plantilla usa `enCurso()` para desactivar el botón; la comprobación de aquí cubre además la tecla
 * Intro y los clics que llegan antes de repintar.
 */
export class EnvioUnico {
    private readonly _enCurso = signal(false);
    readonly enCurso = this._enCurso.asReadonly();

    /** Devuelve false, sin llamar a `peticion`, si ya había un envío en curso. */
    enviar<T>(peticion: () => Observable<T>, observador: Partial<Observer<T>>): boolean {
        if (this._enCurso()) {
            return false;
        }
        this._enCurso.set(true);
        defer(peticion).pipe(finalize(() => this._enCurso.set(false))).subscribe(observador);
        return true;
    }
}

import { fakeAsync, tick } from '@angular/core/testing';
import { Observable, defer, of, throwError } from 'rxjs';

import { TIEMPO_ARRANQUE_MS, reintentarSiArranca } from './reintentos';

describe('reintentarSiArranca', () => {
    let intentos: number;
    beforeEach(() => intentos = 0);

    /** Falla con `status` hasta el intento `aLa`, que responde bien. */
    const origen = (status: number, aLa = Infinity): Observable<string> => defer(() => {
        intentos++;
        return intentos >= aLa ? of('datos') : throwError(() => ({ status }));
    });

    it('insiste durante todo el arranque del servidor y entrega la respuesta', fakeAsync(() => {
        let recibido = '';
        // El undécimo intento llega pasado más de un minuto.
        origen(503, 11).pipe(reintentarSiArranca()).subscribe(datos => recibido = datos);
        tick(60_000);
        expect(recibido).toBe('');
        tick(TIEMPO_ARRANQUE_MS - 60_000);
        expect(recibido).toBe('datos');
    }));

    it('se rinde al agotar el tiempo', fakeAsync(() => {
        const error = jasmine.createSpy('error');
        origen(0).pipe(reintentarSiArranca()).subscribe({ error });
        tick(60_000);
        expect(error).not.toHaveBeenCalled();
        tick(TIEMPO_ARRANQUE_MS - 60_000);
        expect(error).toHaveBeenCalledOnceWith({ status: 0 });
    }));

    it('no repite un error que no se arregla esperando', () => {
        const error = jasmine.createSpy('error');
        origen(404).pipe(reintentarSiArranca()).subscribe({ error });
        expect(error).toHaveBeenCalled();
        expect(intentos).toBe(1);
    });

    it('no insiste si el dispositivo no tiene conexión', () => {
        spyOnProperty(navigator, 'onLine').and.returnValue(false);
        const error = jasmine.createSpy('error');
        origen(0).pipe(reintentarSiArranca()).subscribe({ error });
        expect(error).toHaveBeenCalled();
    });
});

import { Subject, of, throwError } from 'rxjs';

import { EnvioUnico } from './envio';

describe('EnvioUnico', () => {
    it('ignora los envíos que llegan con otro en curso', () => {
        const respuesta = new Subject<number>();
        const peticion = jasmine.createSpy('peticion').and.returnValue(respuesta);
        const envio = new EnvioUnico();

        expect(envio.enviar(peticion, {})).toBeTrue();
        expect(envio.enCurso()).toBeTrue();
        expect(envio.enviar(peticion, {})).toBeFalse();
        expect(peticion).toHaveBeenCalledTimes(1);
    });

    it('al terminar permite enviar otra vez', () => {
        const envio = new EnvioUnico();
        const recibidos: number[] = [];
        envio.enviar(() => of(1), { next: valor => recibidos.push(valor) });
        envio.enviar(() => of(2), { next: valor => recibidos.push(valor) });

        expect(recibidos).toEqual([1, 2]);
        expect(envio.enCurso()).toBeFalse();
    });

    it('un error también libera el formulario', () => {
        const envio = new EnvioUnico();
        const alFallar = jasmine.createSpy('error');
        envio.enviar(() => throwError(() => ({ status: 500 })), { error: alFallar });

        expect(alFallar).toHaveBeenCalledOnceWith({ status: 500 });
        expect(envio.enCurso()).toBeFalse();
    });
});

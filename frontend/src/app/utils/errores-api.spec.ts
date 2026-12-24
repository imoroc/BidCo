import { mensajeDeAcceso, mensajeDeError } from './errores-api';

describe('mensajeDeError', () => {
    const casos: [descripcion: string, fallo: unknown, esperado: string | RegExp][] = [
        ['usa el motivo del servidor', { status: 409, error: { message: 'Ya existe' } }, 'Ya existe'],
        ['prefiere el motivo de cada campo al genérico de validación',
            { status: 400, error: { message: 'Error de validación', errors: { nombre: 'Falta el nombre', correo: 'Correo no válido' } } },
            'Falta el nombre. Correo no válido'],
        ['sin red no culpa a los datos', { status: 0, error: new Event('error') }, /No se ha podido conectar/],
        ['explica que el servidor puede estar arrancando', { status: 503, error: null }, /arrancando/],
        ['respeta el motivo de un 503', { status: 503, error: { message: 'Correo no disponible' } }, 'Correo no disponible'],
        ['con un error desconocido usa el texto por defecto', { status: 500, error: null }, 'Por defecto'],
        ['admite un fallo que no es de HTTP', undefined, 'Por defecto']
    ];

    casos.forEach(([descripcion, fallo, esperado]) => {
        it(descripcion, () => expect(mensajeDeError(fallo, 'Por defecto')).toMatch(esperado));
    });
});

describe('mensajeDeAcceso', () => {
    it('distingue las credenciales incorrectas de un bloqueo y de un servidor caído', () => {
        expect(mensajeDeAcceso({ status: 401, error: { message: 'x' } })).toContain('Credenciales incorrectas');
        expect(mensajeDeAcceso({ status: 429, error: { message: 'Demasiados intentos. Espera 5 minutos' } })).toContain('Espera 5 minutos');
        expect(mensajeDeAcceso({ status: 0 })).toContain('conectar');
        expect(mensajeDeAcceso({ status: 500 })).toContain('No se ha podido iniciar sesión');
    });
});

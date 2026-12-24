import { errorContrasena, errorNombreUsuario } from './credenciales';

describe('credenciales', () => {
    ['ana', 'José.Núñez', 'user_1-a', 'ñ'.repeat(50), ' ana '].forEach(nombre => {
        it(`acepta el nombre de usuario «${nombre}»`, () => expect(errorNombreUsuario(nombre)).toBeNull());
    });

    ['', 'an', 'ana lópez', 'ana@example.com', 'a'.repeat(51), 'ana<b>'].forEach(nombre => {
        it(`rechaza el nombre de usuario «${nombre}»`, () => expect(errorNombreUsuario(nombre)).toContain('no válido'));
    });

    it('la contraseña necesita diez caracteres', () => {
        expect(errorContrasena('a'.repeat(9))).toContain('al menos 10');
        expect(errorContrasena('a'.repeat(10))).toBeNull();
    });

    it('el máximo de la contraseña se cuenta en bytes', () => {
        expect(errorContrasena('a'.repeat(72))).toBeNull();
        expect(errorContrasena('a'.repeat(73))).toContain('demasiado larga');
        expect(errorContrasena('ñ'.repeat(36))).toBeNull();
        expect(errorContrasena('ñ'.repeat(37))).toContain('demasiado larga');
    });
});

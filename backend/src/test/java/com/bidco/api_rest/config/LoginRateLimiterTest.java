package com.bidco.api_rest.config;

import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.exception.TooManyRequestsException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;

class LoginRateLimiterTest {

    private RelojManual reloj;
    private LoginRateLimiter limitador;

    @BeforeEach
    void preparar() {
        reloj = new RelojManual();
        limitador = new LoginRateLimiter(reloj);
    }

    private void fallar(String clave, int veces) {
        for (int i = 0; i < veces; i++) {
            limitador.recordFailure(clave);
        }
    }

    @Test
    void laClaveNormalizaElIdentificadorYIncluyeLaDireccion() {
        assertEquals("login:ana@example.com@10.0.0.1",
                limitador.key("login", "  Ana@Example.com ", "10.0.0.1"));
        assertEquals("login:@10.0.0.1", limitador.key("login", null, "10.0.0.1"));
    }

    @Test
    void laClaveRecortaIdentificadoresMuyLargos() {
        String clave = limitador.key("login", "a".repeat(500), "10.0.0.1");

        assertEquals("login:".length() + 100 + "@10.0.0.1".length(), clave.length());
    }

    @Test
    void permiteMenosFallosDelMaximo() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES - 1);

        assertDoesNotThrow(() -> limitador.assertAllowed(clave));
    }

    @Test
    void bloqueaAlLlegarAlMaximoDeFallos() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES);

        assertThrows(TooManyRequestsException.class, () -> limitador.assertAllowed(clave));
    }

    @Test
    void elBloqueoNoAfectaAOtrasCuentasNiAOtrasDirecciones() {
        String bloqueada = limitador.key("login", "ana", "ip1");
        fallar(bloqueada, LoginRateLimiter.MAX_FAILURES);

        assertDoesNotThrow(() -> limitador.assertAllowed(limitador.key("login", "luis", "ip1")));
        assertDoesNotThrow(() -> limitador.assertAllowed(limitador.key("login", "ana", "ip2")));
    }

    @Test
    void unInicioDeSesionCorrectoReiniciaLosFallos() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES);

        limitador.reset(clave);

        assertDoesNotThrow(() -> limitador.assertAllowed(clave));
    }

    @Test
    void elBloqueoCaducaAlTerminarLaVentana() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES);

        reloj.avanzar(LoginRateLimiter.WINDOW.plusSeconds(1));

        assertDoesNotThrow(() -> limitador.assertAllowed(clave));
    }

    @Test
    void sigueBloqueadoJustoAntesDeQueTermineLaVentana() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES);

        reloj.avanzar(LoginRateLimiter.WINDOW);

        assertThrows(TooManyRequestsException.class, () -> limitador.assertAllowed(clave));
    }

    @Test
    void unFalloTrasCaducarLaVentanaEmpiezaLaCuentaDeNuevo() {
        String clave = limitador.key("login", "ana", "ip");
        fallar(clave, LoginRateLimiter.MAX_FAILURES - 1);
        reloj.avanzar(LoginRateLimiter.WINDOW.plusSeconds(1));

        fallar(clave, 1);

        assertDoesNotThrow(() -> limitador.assertAllowed(clave));
    }

    private void intentar(String direccion, RuntimeException resultado) {
        limitador.ejecutar("login", "ana", direccion, AuthenticationFailedException.class, () -> {
            if (resultado != null) {
                throw resultado;
            }
            return "ok";
        });
    }

    private void intentarSinAcierto(String direccion, int veces) {
        for (int i = 0; i < veces; i++) {
            assertThrows(AuthenticationFailedException.class,
                    () -> intentar(direccion, new AuthenticationFailedException("no")));
        }
    }

    @Test
    void unaCuentaSeBloqueaAunqueElAtaqueVengaDeMuchasDirecciones() {
        for (int i = 0; i < LoginRateLimiter.MAX_POR_CUENTA; i++) {
            intentarSinAcierto("ip" + i, 1);
        }

        assertThrows(TooManyRequestsException.class, () -> intentar("ip-nueva", null));
    }

    @Test
    void unAciertoPerdonaSuDireccionPeroNoLosFallosDeLaCuenta() {
        for (int i = 0; i < LoginRateLimiter.MAX_POR_CUENTA - 1; i++) {
            intentarSinAcierto("ip" + i, 1);
        }
        intentar("propia", null);
        intentarSinAcierto("otra", 1);

        assertThrows(TooManyRequestsException.class, () -> intentar("nueva", null));
    }

    @Test
    void unAtaqueRepartidoNoDejaFueraAQuienYaEntrabaDesdeSuDireccion() {
        intentar("propia", null);
        for (int i = 0; i < LoginRateLimiter.MAX_POR_CUENTA; i++) {
            intentarSinAcierto("ip" + i, 1);
        }

        assertDoesNotThrow(() -> intentar("propia", null));
        intentarSinAcierto("propia", LoginRateLimiter.MAX_FAILURES);
        assertThrows(TooManyRequestsException.class, () -> intentar("propia", null));

        reloj.avanzar(LoginRateLimiter.MEMORIA_DE_DIRECCION);
        for (int i = 0; i < LoginRateLimiter.MAX_POR_CUENTA; i++) {
            intentarSinAcierto("ip" + i, 1);
        }
        assertThrows(TooManyRequestsException.class, () -> intentar("propia", null));
    }

    @Test
    void unErrorAjenoALasCredencialesNoCuenta() {
        for (int i = 0; i < LoginRateLimiter.MAX_FAILURES * 2; i++) {
            assertThrows(IllegalStateException.class, () -> intentar("ip", new IllegalStateException("base caída")));
        }

        assertDoesNotThrow(() -> intentar("ip", null));
    }

    @Test
    void losIntentosSimultaneosCuentanAntesDeConocerSuResultado() {
        AtomicInteger comprobados = new AtomicInteger();
        // Cada intento lanza otro antes de terminar: ninguno ha fallado todavía cuando empieza el siguiente.
        Supplier<String>[] operacion = new Supplier[1];
        operacion[0] = () -> {
            comprobados.incrementAndGet();
            limitador.ejecutar("login", "ana", "ip", AuthenticationFailedException.class, operacion[0]);
            throw new AuthenticationFailedException("no");
        };

        assertThrows(TooManyRequestsException.class, operacion[0]::get);

        // La primera llamada es directa; las demás pasan por el limitador.
        assertEquals(LoginRateLimiter.MAX_FAILURES + 1, comprobados.get());
    }
}

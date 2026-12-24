package com.bidco.api_rest.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.*;

class RateLimitFilterTest {

    private static final int GENERAL_POR_MINUTO = 20;

    private RelojManual reloj;
    private RateLimitFilter filtro;

    @BeforeEach
    void preparar() {
        reloj = new RelojManual();
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, GENERAL_POR_MINUTO);
    }

    private MockHttpServletResponse enviar(String metodo, String ruta, String ip) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(metodo, ruta);
        request.setRemoteAddr(ip);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filtro.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    void elRegistroAdmiteCincoPeticionesPorHoraYRechazaLaSiguiente() throws Exception {
        for (int i = 0; i < 5; i++) {
            assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
        }

        MockHttpServletResponse rechazada = enviar("POST", "/api/usuarios", "10.0.0.1");

        assertEquals(429, rechazada.getStatus());
        assertNotNull(rechazada.getHeader("Retry-After"));
        assertTrue(Long.parseLong(rechazada.getHeader("Retry-After")) > 0);
        assertTrue(rechazada.getContentAsString().contains("\"status\":429"));
    }

    @Test
    void cadaIpTieneSuPropioCupo() throws Exception {
        for (int i = 0; i < 5; i++) {
            enviar("POST", "/api/usuarios", "10.0.0.1");
        }

        assertEquals(429, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
        assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.2").getStatus());
    }

    @Test
    void elCupoSeLiberaCuandoTerminaLaVentana() throws Exception {
        for (int i = 0; i < 5; i++) {
            enviar("POST", "/api/usuarios", "10.0.0.1");
        }
        assertEquals(429, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());

        reloj.avanzar(Duration.ofMinutes(61));

        assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
    }

    @Test
    void laRecargaDeSaldoSeLimitaPorIpAunqueCambieElIdDeUsuario() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertEquals(200, enviar("PATCH", "/api/usuarios/" + (i + 1) + "/recargar-saldo", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("PATCH", "/api/usuarios/99/recargar-saldo", "10.0.0.1").getStatus());
    }

    @Test
    void laSubidaDeImagenesLimitaLaCreacionDeSubastas() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertEquals(200, enviar("POST", "/api/subastas", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("POST", "/api/subastas", "10.0.0.1").getStatus());
    }

    @Test
    void laSubidaDeImagenesDelAdminCompartenCupoConLaCreacionDeSubastas() throws Exception {
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, 1000);
        for (int i = 0; i < 5; i++) {
            enviar("POST", "/api/subastas", "10.0.0.1");
            enviar("POST", "/api/admin/sorteos", "10.0.0.1");
        }

        assertEquals(429, enviar("POST", "/api/admin/sorteos", "10.0.0.1").getStatus());
        assertEquals(429, enviar("POST", "/api/subastas", "10.0.0.1").getStatus());
    }

    @Test
    void elRestablecimientoDeContrasenaAdmiteDiezIntentosPorHora() throws Exception {
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, 1000);
        for (int i = 0; i < 10; i++) {
            assertEquals(200, enviar("POST", "/api/usuarios/restablecer-contrasena", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("POST", "/api/usuarios/restablecer-contrasena", "10.0.0.1").getStatus());
        assertEquals(200, enviar("POST", "/api/usuarios/restablecer-contrasena", "10.0.0.2").getStatus());
    }

    @Test
    void elCambioDeContrasenaSeLimitaPorIpAunqueCambieElIdDeUsuario() throws Exception {
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, 1000);
        for (int i = 0; i < 10; i++) {
            assertEquals(200, enviar("PATCH", "/api/usuarios/" + (i + 1) + "/password", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("PATCH", "/api/usuarios/99/password", "10.0.0.1").getStatus());
    }

    @Test
    void losComentariosAdmitenVeintePorMinutoYSeLiberanDespues() throws Exception {
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, 1000);
        for (int i = 0; i < 20; i++) {
            assertEquals(200, enviar("POST", "/api/comentarios/nuevo", "10.0.0.1").getStatus());
        }
        assertEquals(429, enviar("POST", "/api/comentarios/nuevo", "10.0.0.1").getStatus());

        reloj.avanzar(Duration.ofMinutes(2));

        assertEquals(200, enviar("POST", "/api/comentarios/nuevo", "10.0.0.1").getStatus());
    }

    @Test
    void lasPujasDeSubastaYDeSorteoCompartenCupo() throws Exception {
        // Tope general alto para que solo actúe la regla de pujas (30 por minuto).
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), true, 1000);
        for (int i = 0; i < 15; i++) {
            enviar("POST", "/api/pujas", "10.0.0.1");
            enviar("POST", "/api/pujas-sorteo", "10.0.0.1");
        }

        assertEquals(429, enviar("POST", "/api/pujas", "10.0.0.1").getStatus());
        assertEquals(429, enviar("POST", "/api/pujas-sorteo", "10.0.0.1").getStatus());
    }

    @Test
    void unaRutaSinReglaPropiaSoloSeLimitaPorElTopeGeneral() throws Exception {
        for (int i = 0; i < GENERAL_POR_MINUTO; i++) {
            assertEquals(200, enviar("GET", "/api/subastas", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("GET", "/api/subastas", "10.0.0.1").getStatus());
    }

    @Test
    void elPreflightDeCorsNoCuenta() throws Exception {
        for (int i = 0; i < GENERAL_POR_MINUTO * 2; i++) {
            assertEquals(200, enviar("OPTIONS", "/api/usuarios", "10.0.0.1").getStatus());
        }

        assertEquals(200, enviar("GET", "/api/subastas", "10.0.0.1").getStatus());
    }

    @Test
    void elPingCuentaComoCualquierOtraRuta() throws Exception {
        for (int i = 0; i < GENERAL_POR_MINUTO; i++) {
            assertEquals(200, enviar("GET", "/api/ping", "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("GET", "/api/ping", "10.0.0.1").getStatus());
    }

    @Test
    void elRegistroTieneAdemasUnTopeDiario() throws Exception {
        for (int i = 0; i < 15; i++) {
            if (i % 5 == 0) {
                reloj.avanzar(Duration.ofMinutes(61));
            }
            assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
        }
        reloj.avanzar(Duration.ofMinutes(61));

        assertEquals(429, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
        reloj.avanzar(Duration.ofDays(1));
        assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
    }

    @Test
    void desactivadoNoLimitaNada() throws Exception {
        filtro = new RateLimitFilter(new RequestRateLimiter(reloj), false, 1);

        for (int i = 0; i < 50; i++) {
            assertEquals(200, enviar("POST", "/api/usuarios", "10.0.0.1").getStatus());
        }
    }

    @Test
    void probarMuchasCuentasDesdeUnaIpSeLimitaEntreTodosLosAccesos() throws Exception {
        String[] accesos = {"/api/usuarios/login", "/api/trabajadores/login", "/api/admin/login"};
        for (int i = 0; i < 30; i++) {
            if (i == GENERAL_POR_MINUTO) {
                reloj.avanzar(Duration.ofMinutes(1));
            }
            assertEquals(200, enviar("POST", accesos[i % accesos.length], "10.0.0.1").getStatus());
        }

        assertEquals(429, enviar("POST", accesos[0], "10.0.0.1").getStatus());
        assertEquals(200, enviar("POST", accesos[0], "10.0.0.2").getStatus());
    }

    @Test
    void unHeadGastaElMismoCupoQueElGet() throws Exception {
        for (int i = 0; i < 10; i++) {
            enviar("HEAD", "/api/usuarios/7/exportar", "10.0.0.1");
        }

        assertEquals(429, enviar("GET", "/api/usuarios/7/exportar", "10.0.0.1").getStatus());
    }
}

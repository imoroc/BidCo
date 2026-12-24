package com.bidco.api_rest.config;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class RutaCanonicaFilterTest {

    private final MockFilterChain chain = new MockFilterChain();

    private int estado(String ruta) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        new RutaCanonicaFilter().doFilter(new MockHttpServletRequest("GET", ruta), response, chain);
        return response.getStatus();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/", "/api/ping", "/api/usuarios/7/recargar-saldo", "/actuator/health",
            "/swagger-ui.html", "/v3/api-docs/swagger-config"})
    void dejaPasarLasRutasNormales(String ruta) throws Exception {
        assertEquals(200, estado(ruta));
        assertNotNull(chain.getRequest());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/usuarios/7/recargar-sald%6f", "/api/usuarios/7/recargar-saldo;x=1", "/api//usuarios",
            "/api/../actuator", "/api/./usuarios", "/api/usuarios%2F7", "/api/usuarios\\7", "/api/usuarios/7%00"})
    void rechazaLasFormasAlternativas(String ruta) throws Exception {
        assertEquals(400, estado(ruta));
        assertNull(chain.getRequest());
    }
}

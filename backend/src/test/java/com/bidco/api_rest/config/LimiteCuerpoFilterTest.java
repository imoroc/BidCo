package com.bidco.api_rest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class LimiteCuerpoFilterTest {

    private static final int MAXIMO = LimiteCuerpoFilter.MAXIMO_BYTES;

    private final LimiteCuerpoFilter filtro = new LimiteCuerpoFilter();
    private final MockHttpServletResponse respuesta = new MockHttpServletResponse();
    private int leidos = -1;
    private final FilterChain leerTodo =
            (peticion, r) -> leidos = ((HttpServletRequest) peticion).getInputStream().readAllBytes().length;

    @ParameterizedTest
    @CsvSource({
            "POST, /api/usuarios/login, application/json",
            "PUT, /api/loquesea, application/x-www-form-urlencoded",
            // Un archivo solo se admite en las rutas que lo esperan.
            "POST, /api/usuarios/login, multipart/form-data; boundary=x",
            "PUT, /api/subastas, multipart/form-data; boundary=x"
    })
    void rechazaUnCuerpoGrandeSinLlegarALeerlo(String metodo, String ruta, String tipo) throws Exception {
        filtro.doFilter(peticion(metodo, ruta, tipo, MAXIMO + 1), respuesta, leerTodo);

        assertEquals(413, respuesta.getStatus());
        assertEquals(-1, leidos);
    }

    @Test
    void dejaPasarUnCuerpoDeTamanoNormal() throws Exception {
        filtro.doFilter(peticion("POST", "/api/usuarios/login", "application/json", MAXIMO), respuesta, leerTodo);

        assertEquals(200, respuesta.getStatus());
        assertEquals(MAXIMO, leidos);
    }

    @ParameterizedTest
    @CsvSource({"/api/subastas", "/api/admin/sorteos"})
    void noLimitaLasRutasQueRecibenUnaImagen(String ruta) throws Exception {
        filtro.doFilter(peticion("POST", ruta, "multipart/form-data; boundary=x", MAXIMO * 2), respuesta, leerTodo);

        assertEquals(MAXIMO * 2, leidos);
    }

    @Test
    void sinLongitudDeclaradaCortaLaLecturaAlPasarseDelMaximo() throws Exception {
        filtro.doFilter(sinLongitud(MAXIMO), respuesta, leerTodo);
        assertEquals(MAXIMO, leidos);

        assertThrows(IOException.class, () -> filtro.doFilter(sinLongitud(MAXIMO + 1), respuesta, leerTodo));
        assertThrows(IOException.class, () -> filtro.doFilter(sinLongitud(MAXIMO + 1), respuesta,
                (peticion, r) -> peticion.getReader().readAllAsString()));
        assertThrows(IOException.class, () -> filtro.doFilter(sinLongitud(MAXIMO + 1), respuesta, (peticion, r) -> {
            while (peticion.getInputStream().read() >= 0) {
                // Byte a byte también cuenta.
            }
        }));
    }

    private static MockHttpServletRequest peticion(String metodo, String ruta, String tipo, int bytes) {
        MockHttpServletRequest peticion = new MockHttpServletRequest(metodo, ruta);
        peticion.setContentType(tipo);
        peticion.setContent(new byte[bytes]);
        return peticion;
    }

    private static MockHttpServletRequest sinLongitud(int bytes) {
        MockHttpServletRequest peticion = new MockHttpServletRequest("POST", "/api/usuarios/login") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        peticion.setContent(new byte[bytes]);
        return peticion;
    }
}

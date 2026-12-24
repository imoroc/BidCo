package com.bidco.api_rest.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class IpClienteFilterTest {

    private static final String DIRECTA = "203.0.113.9";

    private static String ipVista(IpClienteFilter filtro, String cabecera, String valor) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/ping");
        request.setRemoteAddr(DIRECTA);
        if (cabecera != null) {
            request.addHeader(cabecera, valor);
        }
        MockFilterChain chain = new MockFilterChain();
        filtro.doFilter(request, new MockHttpServletResponse(), chain);
        return chain.getRequest().getRemoteAddr();
    }

    @Test
    void enRenderUsaLaCabeceraDeCloudflare() throws Exception {
        assertEquals("198.51.100.7", ipVista(new IpClienteFilter("", true), "CF-Connecting-IP", "198.51.100.7"));
    }

    @Test
    void fueraDeRenderNoSeFiaDeEsaCabecera() throws Exception {
        assertEquals(DIRECTA, ipVista(new IpClienteFilter("", false), "CF-Connecting-IP", "198.51.100.7"));
    }

    @Test
    void ignoraLaCabeceraQueEscribeElCliente() throws Exception {
        assertEquals(DIRECTA, ipVista(new IpClienteFilter("", true), "X-Forwarded-For", "198.51.100.7"));
    }

    @Test
    void sePuedeIndicarLaCabeceraDeOtroProxy() throws Exception {
        assertEquals("198.51.100.7", ipVista(new IpClienteFilter("X-Real-IP", true), "X-Real-IP", " 198.51.100.7 "));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "no-es-una-ip", "198.51.100.7, 10.0.0.1", "example.com"})
    void unValorQueNoEsUnaIpSeDescarta(String valor) throws Exception {
        assertEquals(DIRECTA, ipVista(new IpClienteFilter("", true), "CF-Connecting-IP", valor));
        assertNull(IpClienteFilter.normalizar(valor));
    }

    @Test
    void lasIpv6DeLaMismaRedCuentanComoUna() {
        String una = IpClienteFilter.normalizar("2001:db8:1:2::1");

        assertEquals(una, IpClienteFilter.normalizar("2001:db8:1:2:aaaa:bbbb:cccc:dddd"));
        assertNotEquals(una, IpClienteFilter.normalizar("2001:db8:1:3::1"));
    }
}

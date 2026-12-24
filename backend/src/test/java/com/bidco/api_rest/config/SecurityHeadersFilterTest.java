package com.bidco.api_rest.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SecurityHeadersFilterTest {

    private static MockHttpServletResponse responder(String ruta) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        new SecurityHeadersFilter().doFilter(new MockHttpServletRequest("GET", ruta), response, new MockFilterChain());
        return response;
    }

    @Test
    void laApiExigeHttpsYNoSeCacheaNiSeIncrusta() throws Exception {
        MockHttpServletResponse response = responder("/api/ping");

        assertTrue(response.getHeader("Strict-Transport-Security").startsWith("max-age=63072000"));
        assertEquals("nosniff", response.getHeader("X-Content-Type-Options"));
        assertEquals("DENY", response.getHeader("X-Frame-Options"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertEquals("default-src 'none'; frame-ancestors 'none'", response.getHeader("Content-Security-Policy"));
    }

    @Test
    void laDocumentacionConservaSusScripts() throws Exception {
        assertNull(responder("/swagger-ui.html").getHeader("Content-Security-Policy"));
    }
}

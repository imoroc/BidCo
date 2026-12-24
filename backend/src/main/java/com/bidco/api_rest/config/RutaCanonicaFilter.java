package com.bidco.api_rest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.regex.Pattern;

/**
 * Rechaza las rutas escritas de una forma distinta a la normal. Los filtros de permisos y de límites comparan el
 * texto de la URL, pero Spring la decodifica y le quita los parámetros antes de elegir el controlador: con
 * {@code /recargar-sald%6f} o {@code /recargar-saldo;x=1} se llegaría al mismo sitio sin pasar por su regla. Ninguna
 * ruta de la API necesita esos caracteres; los datos variables van en la consulta o en el cuerpo.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2)
public class RutaCanonicaFilter extends OncePerRequestFilter {

    private static final Pattern CANONICA = Pattern.compile("(?:/[A-Za-z0-9_-][A-Za-z0-9._-]*)*/?");

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (!CANONICA.matcher(request.getRequestURI()).matches()) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write("{\"status\":400,\"message\":\"La ruta no es válida.\"}");
            return;
        }
        chain.doFilter(request, response);
    }
}

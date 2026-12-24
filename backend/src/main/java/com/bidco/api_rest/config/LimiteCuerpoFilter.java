package com.bidco.api_rest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Limita el tamaño del cuerpo de las peticiones. Tomcat y Spring solo limitan los formularios y los archivos: un JSON
 * se lee entero en memoria, así que uno de varios megabytes, sin necesidad de sesión, bastaría para agotarla. Va antes
 * que cualquier filtro que lea el cuerpo.
 *
 * <p>Las dos rutas que reciben una imagen quedan fuera: las limita {@code spring.servlet.multipart}.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 3)
public class LimiteCuerpoFilter extends OncePerRequestFilter {

    /** De sobra para el JSON más largo que admite la API: una descripción de 5000 caracteres. */
    static final int MAXIMO_BYTES = 64 * 1024;
    private static final Pattern RUTAS_CON_IMAGEN = Pattern.compile("/api/(subastas|admin/sorteos)");

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String tipo = request.getContentType();
        return tipo != null
                && tipo.toLowerCase(Locale.ROOT).startsWith("multipart/form-data")
                && "POST".equals(request.getMethod())
                && RUTAS_CON_IMAGEN.matcher(request.getRequestURI()).matches();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        long declarado = request.getContentLengthLong();
        if (declarado > MAXIMO_BYTES) {
            response.setStatus(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write("{\"status\":413,\"message\":\"La petición es demasiado grande.\"}");
            return;
        }
        // Sin longitud declarada (envío por fragmentos) se cuenta lo que se va leyendo.
        chain.doFilter(declarado < 0 ? new PeticionContada(request) : request, response);
    }

    private static final class PeticionContada extends HttpServletRequestWrapper {

        private ServletInputStream cuerpo;

        PeticionContada(HttpServletRequest request) {
            super(request);
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (cuerpo == null) {
                cuerpo = new CuerpoContado(super.getInputStream());
            }
            return cuerpo;
        }

        @Override
        public BufferedReader getReader() throws IOException {
            String juego = getCharacterEncoding();
            return new BufferedReader(new InputStreamReader(getInputStream(),
                    juego != null ? juego : StandardCharsets.UTF_8.name()));
        }
    }

    private static final class CuerpoContado extends ServletInputStream {

        private final ServletInputStream origen;
        private long leidos;

        CuerpoContado(ServletInputStream origen) {
            this.origen = origen;
        }

        @Override
        public int read() throws IOException {
            int valor = origen.read();
            contar(valor < 0 ? 0 : 1);
            return valor;
        }

        @Override
        public int read(byte[] destino, int desde, int cuantos) throws IOException {
            int n = origen.read(destino, desde, cuantos);
            contar(Math.max(n, 0));
            return n;
        }

        private void contar(int n) throws IOException {
            leidos += n;
            if (leidos > MAXIMO_BYTES) {
                throw new IOException("El cuerpo de la petición supera el máximo permitido");
            }
        }

        @Override
        public boolean isFinished() {
            return origen.isFinished();
        }

        @Override
        public boolean isReady() {
            return origen.isReady();
        }

        @Override
        public void setReadListener(ReadListener listener) {
            origen.setReadListener(listener);
        }
    }
}

package com.bidco.api_rest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.Arrays;

/**
 * Hace que {@code getRemoteAddr()} devuelva la IP real del cliente, de la que dependen todos los límites de
 * peticiones e intentos.
 *
 * <p>{@code X-Forwarded-For} no sirve por sí sola: el cliente puede enviarla y el proxy añade la suya detrás, así que
 * fiarse del primer valor permite cambiar de «IP» en cada petición. Se usa la cabecera que fija el propio proxy
 * ({@code CLIENT_IP_HEADER}), que sobrescribe la que traiga el cliente. En Render, detrás de Cloudflare, es
 * {@code CF-Connecting-IP} y se activa sola. Sin cabecera configurada, o si no trae una IP, queda la dirección que
 * resuelve Tomcat, que descarta los valores añadidos por el cliente.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class IpClienteFilter extends OncePerRequestFilter {

    static final String CABECERA_CLOUDFLARE = "CF-Connecting-IP";
    private static final int BYTES_PREFIJO_IPV6 = 8;

    private final String cabecera;

    public IpClienteFilter(@Value("${app.client-ip-header:}") String cabecera, @Value("${RENDER:false}") boolean enRender) {
        this.cabecera = cabecera.isBlank() && enRender ? CABECERA_CLOUDFLARE : cabecera.trim();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String declarada = cabecera.isEmpty() ? null : normalizar(request.getHeader(cabecera));
        String ip = declarada != null ? declarada : normalizar(request.getRemoteAddr());
        chain.doFilter(ip == null ? request : new HttpServletRequestWrapper(request) {
            @Override
            public String getRemoteAddr() {
                return ip;
            }
        }, response);
    }

    /**
     * IP en su forma canónica, o {@code null} si el texto no es una IP. De una IPv6 se conserva el prefijo /64, que es
     * lo que se asigna a cada conexión: con la dirección entera, cualquiera tendría millones de «IP» distintas.
     */
    static String normalizar(String texto) {
        if (texto == null) {
            return null;
        }
        final InetAddress direccion;
        try {
            direccion = InetAddress.ofLiteral(texto.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
        if (!(direccion instanceof Inet6Address)) {
            return direccion.getHostAddress();
        }
        byte[] bytes = direccion.getAddress();
        Arrays.fill(bytes, BYTES_PREFIJO_IPV6, bytes.length, (byte) 0);
        try {
            return InetAddress.getByAddress(bytes).getHostAddress() + "/64";
        } catch (java.net.UnknownHostException e) {
            throw new IllegalStateException("Una IPv6 siempre tiene 16 bytes", e);
        }
    }
}

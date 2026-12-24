package com.bidco.api_rest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Limita las peticiones a la API por dirección IP: un tope general para todas las rutas y topes más
 * estrictos para las que escriben datos o consumen recursos externos (registro, pujas, recarga de
 * saldo, subida de imágenes, restablecimiento y cambio de contraseña, y comentarios). Una ruta puede tener varias
 * reglas y tiene que cumplirlas todas. La solicitud de recuperación de contraseña se limita además por correo e IP en
 * su controlador. Se ejecuta tras
 * CORS y antes de la autenticación, de modo que el 429
 * también llega legible al navegador.
 *
 * <p>La IP se toma de {@code getRemoteAddr()}, que {@link IpClienteFilter} deja con la del cliente real.
 */
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Duration MINUTO = Duration.ofMinutes(1);
    private static final Duration HORA = Duration.ofHours(1);
    private static final Duration DIA = Duration.ofDays(1);
    private static final Duration CUARTO_DE_HORA = Duration.ofMinutes(15);

    record Regla(String nombre, String metodo, Pattern ruta, int maximo, Duration ventana) {
        boolean aplica(String metodoPeticion, String rutaPeticion) {
            // Un HEAD ejecuta el mismo controlador que el GET.
            String equivalente = "HEAD".equalsIgnoreCase(metodoPeticion) ? "GET" : metodoPeticion;
            return metodo.equalsIgnoreCase(equivalente) && ruta.matcher(rutaPeticion).matches();
        }
    }

    static final List<Regla> REGLAS = List.of(
            // LoginRateLimiter cuenta por cuenta; esta regla frena a quien prueba una contraseña en muchas.
            new Regla("acceso", "POST", Pattern.compile("^/api/((usuarios|trabajadores|admin)/login|usuarios/demo)$"), 30, CUARTO_DE_HORA),
            new Regla("perfil", "PUT", Pattern.compile("^/api/usuarios/\\d+$"), 20, HORA),
            new Regla("registro", "POST", Pattern.compile("^/api/usuarios$"), 5, HORA),
            // Estas tres envían correos: el tope diario evita que una sola conexión gaste el cupo del proveedor.
            new Regla("registro-dia", "POST", Pattern.compile("^/api/usuarios$"), 15, DIA),
            new Regla("recuperar-dia", "POST", Pattern.compile("^/api/usuarios/recuperar-contrasena$"), 15, DIA),
            new Regla("reenviar-dia", "POST", Pattern.compile("^/api/usuarios/\\d+/reenviar-verificacion$"), 10, DIA),
            new Regla("pujas", "POST", Pattern.compile("^/api/pujas(-sorteo)?$"), 30, MINUTO),
            new Regla("recarga", "PATCH", Pattern.compile("^/api/usuarios/\\d+/recargar-saldo$"), 10, HORA),
            new Regla("imagenes", "POST", Pattern.compile("^/api/(subastas|admin/sorteos)$"), 10, HORA),
            new Regla("restablecer", "POST", Pattern.compile("^/api/usuarios/restablecer-contrasena$"), 10, HORA),
            new Regla("password", "PATCH", Pattern.compile("^/api/usuarios/\\d+/password$"), 10, HORA),
            new Regla("verificar-correo", "POST", Pattern.compile("^/api/usuarios/verificar-correo$"), 10, HORA),
            new Regla("reenviar-verificacion", "POST", Pattern.compile("^/api/usuarios/\\d+/reenviar-verificacion$"), 5, HORA),
            new Regla("exportar-datos", "GET", Pattern.compile("^/api/usuarios/\\d+/exportar$"), 10, HORA),
            new Regla("eliminar-cuenta", "DELETE", Pattern.compile("^/api/usuarios/\\d+$"), 10, HORA),
            new Regla("comentarios", "POST", Pattern.compile("^/api/comentarios/nuevo$"), 20, MINUTO)
    );

    private final RequestRateLimiter limiter;
    private final boolean activo;
    private final int generalPorMinuto;

    public RateLimitFilter(RequestRateLimiter limiter, boolean activo, int generalPorMinuto) {
        this.limiter = limiter;
        this.activo = activo;
        this.generalPorMinuto = generalPorMinuto;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !activo || "OPTIONS".equalsIgnoreCase(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String ip = request.getRemoteAddr();
        String metodo = request.getMethod();
        String ruta = request.getRequestURI();

        long espera = limiter.tryAcquire("general:" + ip, generalPorMinuto, MINUTO);
        if (espera == 0) {
            for (Regla regla : REGLAS) {
                if (regla.aplica(metodo, ruta)) {
                    espera = limiter.tryAcquire(regla.nombre() + ":" + ip, regla.maximo(), regla.ventana());
                    if (espera > 0) {
                        RegistroSeguridad.sospechoso("limite-" + regla.nombre(), null, ip);
                        break;
                    }
                }
            }
        }

        if (espera > 0) {
            rechazar(response, espera);
            return;
        }
        chain.doFilter(request, response);
    }

    private void rechazar(HttpServletResponse response, long espera) throws IOException {
        response.setStatus(429);
        response.setHeader("Retry-After", String.valueOf(espera));
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"status\":429,\"message\":\"Demasiadas peticiones. Inténtalo de nuevo en unos segundos.\"}");
    }
}

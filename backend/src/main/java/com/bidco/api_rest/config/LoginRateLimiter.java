package com.bidco.api_rest.config;

import com.bidco.api_rest.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * Limita los intentos fallidos de inicio de sesión, de cambio de contraseña y de
 * recuperación de contraseña por cuenta e IP para frenar ataques de fuerza bruta.
 *
 * <p>Limitaciones conocidas, que conviene tener presentes al desplegar:
 * <ul>
 *   <li>El estado vive en memoria. Con varias instancias de la API cada una cuenta
 *       por separado, así que el límite efectivo sería de {@link #MAX_FAILURES} por instancia.</li>
 *   <li>Se pierde al reiniciar o redesplegar la aplicación, lo que reinicia los contadores.</li>
 *   <li>La clave incluye la dirección remota, que resuelve {@link IpClienteFilter}. Detrás de un proxy distinto
 *       del de Render hay que indicar su cabecera en {@code CLIENT_IP_HEADER}; si no, los clientes pueden
 *       acabar compartiendo clave.</li>
 * </ul>
 * Si se escala a más de una instancia, habría que mover el contador a un almacén
 * compartido (por ejemplo Redis o la propia base de datos).
 * Ver docs/decisiones-tecnicas.md.
 */
@Component
public class LoginRateLimiter {

    static final int MAX_FAILURES = 5;
    /** Tope por cuenta sumando todas las direcciones: frena un ataque repartido entre muchas IP. */
    static final int MAX_POR_CUENTA = 50;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final Duration MEMORIA_DE_DIRECCION = Duration.ofDays(30);
    private static final int MAX_TRACKED_KEYS = 10_000;

    private record Attempts(int failures, Instant windowStart) {}

    private final ConcurrentHashMap<String, Attempts> attempts = new ConcurrentHashMap<>();
    /** Direcciones desde las que se ha entrado bien en cada cuenta, con la fecha de la última vez. */
    private final ConcurrentHashMap<String, Instant> conocidas = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public String key(String scope, String identifier, String remoteAddress) {
        String id = identifier == null ? "" : identifier.trim().toLowerCase(Locale.ROOT);
        if (id.length() > 100) {
            id = id.substring(0, 100);
        }
        return scope + ":" + id + "@" + remoteAddress;
    }

    /**
     * Ejecuta una comprobación de contraseña contando el intento antes de hacerla: así un aluvión de peticiones
     * simultáneas no pasa entero mientras la primera aún no ha fallado. Un acierto borra los fallos de esa
     * dirección; los de la cuenta se conservan, porque pueden ser de un ataque en curso. Un error que no sea de
     * credenciales no cuenta.
     *
     * @param fallo excepción con la que la operación avisa de que las credenciales no son correctas
     */
    public <T> T ejecutar(String ambito, String identificador, String direccion,
                          Class<? extends RuntimeException> fallo, Supplier<T> operacion) {
        String porDireccion = key(ambito, identificador, direccion);
        String porCuenta = key(ambito, identificador, "*");
        String cuenta = identificador == null ? null : identificador.trim().toLowerCase(Locale.ROOT);
        try {
            consumirIntento(porDireccion, porCuenta);
        } catch (TooManyRequestsException e) {
            RegistroSeguridad.sospechoso(ambito + "-bloqueado", cuenta, direccion);
            throw e;
        }
        try {
            T resultado = operacion.get();
            reset(porDireccion);
            devolver(porCuenta);
            recordar(porDireccion);
            RegistroSeguridad.normal(ambito + "-correcto", cuenta, direccion);
            return resultado;
        } catch (RuntimeException e) {
            if (fallo.isInstance(e)) {
                RegistroSeguridad.sospechoso(ambito + "-fallido", cuenta, direccion);
            } else {
                devolver(porDireccion);
                devolver(porCuenta);
            }
            throw e;
        }
    }

    /**
     * El tope de la cuenta no se aplica a una dirección desde la que ya se ha entrado bien hace poco: si no, bastaría con
     * fallar a propósito desde varias para dejar fuera a su dueño.
     */
    private void consumirIntento(String porDireccion, String porCuenta) {
        consumir(porDireccion, MAX_FAILURES);
        try {
            consumir(porCuenta, esConocida(porDireccion) ? Integer.MAX_VALUE : MAX_POR_CUENTA);
        } catch (TooManyRequestsException e) {
            devolver(porDireccion);
            throw e;
        }
    }

    private boolean esConocida(String porDireccion) {
        Instant ultima = conocidas.get(porDireccion);
        return ultima != null && clock.instant().isBefore(ultima.plus(MEMORIA_DE_DIRECCION));
    }

    private void recordar(String porDireccion) {
        Instant now = clock.instant();
        if (conocidas.size() >= MAX_TRACKED_KEYS) {
            conocidas.values().removeIf(ultima -> now.isAfter(ultima.plus(MEMORIA_DE_DIRECCION)));
        }
        if (conocidas.size() < MAX_TRACKED_KEYS) {
            conocidas.put(porDireccion, now);
        }
    }

    /** Comprueba y cuenta un intento en un solo paso. */
    public void consumir(String key, int maximo) {
        limpiarSiHaceFalta();
        Instant now = clock.instant();
        attempts.compute(key, (clave, actual) -> {
            if (actual == null || isExpired(actual)) {
                return new Attempts(1, now);
            }
            if (actual.failures() >= maximo) {
                throw demasiados();
            }
            return new Attempts(actual.failures() + 1, actual.windowStart());
        });
    }

    private void devolver(String key) {
        attempts.computeIfPresent(key, (clave, actual) ->
                actual.failures() <= 1 ? null : new Attempts(actual.failures() - 1, actual.windowStart()));
    }

    private static TooManyRequestsException demasiados() {
        return new TooManyRequestsException("Demasiados intentos fallidos. Inténtalo de nuevo en unos minutos.");
    }

    private void limpiarSiHaceFalta() {
        if (attempts.size() > MAX_TRACKED_KEYS) {
            attempts.entrySet().removeIf(entry -> isExpired(entry.getValue()));
        }
    }

    public void assertAllowed(String key) {
        Attempts current = attempts.get(key);
        if (current == null) {
            return;
        }
        if (isExpired(current)) {
            attempts.remove(key, current);
            return;
        }
        if (current.failures() >= MAX_FAILURES) {
            throw demasiados();
        }
    }

    public void recordFailure(String key) {
        limpiarSiHaceFalta();
        Instant now = clock.instant();
        attempts.merge(key, new Attempts(1, now), (old, ignored) ->
                isExpired(old) ? new Attempts(1, now) : new Attempts(old.failures() + 1, old.windowStart()));
    }

    public void reset(String key) {
        attempts.remove(key);
    }

    private boolean isExpired(Attempts attempts) {
        return clock.instant().isAfter(attempts.windowStart().plus(WINDOW));
    }
}

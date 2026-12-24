package com.bidco.api_rest.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * Deja constancia de los accesos y de los cambios delicados, para poder reconstruir un ataque. Nunca escribe
 * contraseñas, tokens ni lo que alguien teclea como nombre o correo: de eso solo guarda una huella, que basta para ver
 * que varios intentos van contra la misma cuenta.
 */
public final class RegistroSeguridad {

    private static final Logger log = LoggerFactory.getLogger("seguridad");
    private static final Pattern ID = Pattern.compile("\\d{1,18}");

    private RegistroSeguridad() {
    }

    public static void normal(String evento, Object cuenta, String direccion) {
        log.info("evento={} cuenta={} ip={}", evento, huella(cuenta), direccion);
    }

    public static void sospechoso(String evento, Object cuenta, String direccion) {
        log.warn("evento={} cuenta={} ip={}", evento, huella(cuenta), direccion);
    }

    /** Un identificador interno se deja tal cual; cualquier otro texto se sustituye por el inicio de su hash. */
    static String huella(Object cuenta) {
        String texto = String.valueOf(cuenta);
        if (cuenta == null || ID.matcher(texto).matches()) {
            return texto;
        }
        try {
            byte[] resumen = MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8));
            return "#" + HexFormat.of().formatHex(resumen, 0, 4);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible", e);
        }
    }
}

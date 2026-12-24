package com.bidco.api_rest.config;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.text.ParseException;
import java.util.Date;

@Component
public class JwtUtil {

    private static final String CLAIM_ROL = "role";
    private static final String CLAIM_VERSION = "tv";
    private static final String ISSUER = "bidco-api";
    private static final int MAX_LONGITUD = 2_000;

    private final long expirationMillis;
    private final byte[] clave;
    private final JWSAlgorithm algoritmo;

    /** Datos de un token ya verificado. La versión es {@code null} si se emitió sin ella. */
    public record Identidad(String sujeto, String rol, Integer version) {
    }

    /** El token no lo ha emitido esta API, está manipulado o ha caducado. */
    public static class TokenNoValidoException extends RuntimeException {
        TokenNoValidoException(String motivo) {
            super(motivo);
        }

        TokenNoValidoException(String motivo, Exception causa) {
            super(motivo, causa);
        }
    }

    public JwtUtil(@Value("${jwt.secret}") String secret,
                   @Value("${jwt.expiration:86400000}") long expirationMillis) {
        if (expirationMillis <= 0) {
            throw new IllegalStateException("jwt.expiration debe ser mayor que 0");
        }
        this.expirationMillis = expirationMillis;
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET debe configurarse antes de iniciar la aplicación");
        }
        this.clave = secret.getBytes(StandardCharsets.UTF_8);
        if (clave.length < 32) {
            throw new IllegalStateException("JWT_SECRET debe contener al menos 32 bytes para HS256");
        }
        this.algoritmo = algoritmoPara(clave.length);
    }

    /** El HMAC más fuerte que admite la longitud de la clave. Es fijo: no depende de lo que declare el token. */
    private static JWSAlgorithm algoritmoPara(int bytes) {
        if (bytes >= 64) {
            return JWSAlgorithm.HS512;
        }
        return bytes >= 48 ? JWSAlgorithm.HS384 : JWSAlgorithm.HS256;
    }

    /** Token sin versión de sesión: el filtro lo trata como versión 0. */
    public String generateToken(String subject, String role) {
        return firmar(datos(subject, role));
    }

    /** Token con la versión de sesión con la que se emite. */
    public String generateToken(String subject, String role, int tokenVersion) {
        return firmar(datos(subject, role).claim(CLAIM_VERSION, tokenVersion));
    }

    private JWTClaimsSet.Builder datos(String subject, String role) {
        return new JWTClaimsSet.Builder()
                .issuer(ISSUER)
                .subject(subject)
                .claim(CLAIM_ROL, role)
                .issueTime(new Date())
                .expirationTime(new Date(System.currentTimeMillis() + expirationMillis));
    }

    private String firmar(JWTClaimsSet.Builder datos) {
        try {
            SignedJWT token = new SignedJWT(new JWSHeader(algoritmo), datos.build());
            token.sign(new MACSigner(clave));
            return token.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException("No se pudo firmar el token", e);
        }
    }

    /** Comprueba firma, algoritmo, emisor y caducidad. Solo admite tokens firmados: ni cifrados ni sin firma. */
    public Identidad verificar(String token) {
        if (token.length() > MAX_LONGITUD) {
            throw new TokenNoValidoException("El token es demasiado largo");
        }
        try {
            SignedJWT firmado = SignedJWT.parse(token);
            if (!algoritmo.equals(firmado.getHeader().getAlgorithm()) || !firmado.verify(new MACVerifier(clave))) {
                throw new TokenNoValidoException("La firma no es válida");
            }
            JWTClaimsSet datos = firmado.getJWTClaimsSet();
            if (!ISSUER.equals(datos.getIssuer())) {
                throw new TokenNoValidoException("El emisor no es esta API");
            }
            if (datos.getExpirationTime() == null || !datos.getExpirationTime().after(new Date())) {
                throw new TokenNoValidoException("El token ha caducado");
            }
            return new Identidad(datos.getSubject(), datos.getStringClaim(CLAIM_ROL), datos.getIntegerClaim(CLAIM_VERSION));
        } catch (ParseException | JOSEException e) {
            throw new TokenNoValidoException("El token no tiene el formato esperado", e);
        }
    }
}

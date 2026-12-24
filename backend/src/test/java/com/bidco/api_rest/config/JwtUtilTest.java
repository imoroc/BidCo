package com.bidco.api_rest.config;

import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtUtilTest {

    private static final String EMISOR = "bidco-api";

    private final String secreto = "k".repeat(40);
    private final SecretKey clave = Keys.hmacShaKeyFor(secreto.getBytes(StandardCharsets.UTF_8));
    private final JwtUtil jwtUtil = new JwtUtil(secreto, 60_000L);

    private void seRechaza(String token) {
        assertThrows(JwtException.class, () -> jwtUtil.getClaims(token));
    }

    @Test
    void aceptaLosTokensPropios() {
        assertEquals("7", jwtUtil.getClaims(jwtUtil.generateToken("7", "USER", 2)).getSubject());
    }

    @Test
    void rechazaUnTokenSinFirmar() {
        seRechaza(Jwts.builder().issuer(EMISOR).subject("7").compact());
    }

    @Test
    void rechazaUnTokenFirmadoConOtraClave() {
        seRechaza(new JwtUtil("x".repeat(40), 60_000L).generateToken("7", "USER"));
    }

    @Test
    void rechazaUnTokenCaducadoODeOtroEmisor() {
        seRechaza(Jwts.builder().issuer(EMISOR).subject("7").expiration(new Date(0)).signWith(clave).compact());
        seRechaza(Jwts.builder().issuer("otro").subject("7").signWith(clave).compact());
    }

    @Test
    void rechazaUnTokenComprimidoAunqueLaFirmaSeaValida() {
        seRechaza(Jwts.builder().issuer(EMISOR).subject("7").compressWith(Jwts.ZIP.DEF).signWith(clave).compact());
    }

    @Test
    void rechazaUnTokenCifrado() {
        SecretKey cifrado = Jwts.ENC.A256GCM.key().build();
        seRechaza(Jwts.builder().issuer(EMISOR).subject("7").compressWith(Jwts.ZIP.DEF)
                .encryptWith(cifrado, Jwts.ENC.A256GCM).compact());
    }

    @Test
    void rechazaUnTokenDesmesurado() {
        seRechaza(jwtUtil.generateToken("7".repeat(3_000), "USER"));
    }
}

package com.bidco.api_rest.config;

import com.nimbusds.jose.CompressionAlgorithm;
import com.nimbusds.jose.EncryptionMethod;
import com.nimbusds.jose.JWEAlgorithm;
import com.nimbusds.jose.JWEHeader;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.DirectEncrypter;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.EncryptedJWT;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.PlainJWT;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtUtilTest {

    private static final String EMISOR = "bidco-api";

    private final String secreto = "k".repeat(64);
    private final byte[] clave = secreto.getBytes(StandardCharsets.UTF_8);
    private final JwtUtil jwtUtil = new JwtUtil(secreto, 60_000L);

    private void seRechaza(String token) {
        assertThrows(JwtUtil.TokenNoValidoException.class, () -> jwtUtil.verificar(token));
    }

    private static JWTClaimsSet datos(String emisor, Date caducidad) {
        return new JWTClaimsSet.Builder().issuer(emisor).subject("7").claim("role", "USER")
                .expirationTime(caducidad).build();
    }

    private static Date dentroDeUnMinuto() {
        return new Date(System.currentTimeMillis() + 60_000);
    }

    private String firmado(JWSAlgorithm algoritmo, JWTClaimsSet datos) throws Exception {
        SignedJWT token = new SignedJWT(new JWSHeader(algoritmo), datos);
        token.sign(new MACSigner(clave));
        return token.serialize();
    }

    @Test
    void aceptaLosTokensPropios() {
        assertEquals(new JwtUtil.Identidad("7", "USER", 2), jwtUtil.verificar(jwtUtil.generateToken("7", "USER", 2)));
    }

    @Test
    void aceptaLosTokensFirmadosConLaMismaClaveYAlgoritmo() throws Exception {
        String token = firmado(JWSAlgorithm.HS512, datos(EMISOR, dentroDeUnMinuto()));

        assertEquals(new JwtUtil.Identidad("7", "USER", null), jwtUtil.verificar(token));
    }

    @Test
    void elAlgoritmoNoLoEligeElToken() throws Exception {
        seRechaza(firmado(JWSAlgorithm.HS256, datos(EMISOR, dentroDeUnMinuto())));
    }

    @Test
    void rechazaUnTokenSinFirmar() {
        seRechaza(new PlainJWT(datos(EMISOR, dentroDeUnMinuto())).serialize());
    }

    @Test
    void rechazaUnTokenFirmadoConOtraClave() {
        seRechaza(new JwtUtil("x".repeat(64), 60_000L).generateToken("7", "USER"));
    }

    @Test
    void rechazaUnTokenCaducadoSinCaducidadODeOtroEmisor() throws Exception {
        seRechaza(firmado(JWSAlgorithm.HS512, datos(EMISOR, new Date(0))));
        seRechaza(firmado(JWSAlgorithm.HS512, datos(EMISOR, null)));
        seRechaza(firmado(JWSAlgorithm.HS512, datos("otro", dentroDeUnMinuto())));
    }

    @Test
    void rechazaUnTokenCifradoYComprimido() throws Exception {
        JWEHeader cabecera = new JWEHeader.Builder(JWEAlgorithm.DIR, EncryptionMethod.A256CBC_HS512)
                .compressionAlgorithm(CompressionAlgorithm.DEF).build();
        EncryptedJWT cifrado = new EncryptedJWT(cabecera, datos(EMISOR, dentroDeUnMinuto()));
        cifrado.encrypt(new DirectEncrypter(clave));

        seRechaza(cifrado.serialize());
    }

    @Test
    void rechazaUnTokenDesmesuradoOSinFormato() {
        seRechaza(jwtUtil.generateToken("7".repeat(3_000), "USER"));
        seRechaza("no-es-un-token");
        seRechaza("");
    }
}

package com.bidco.api_rest.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@ExtendWith(OutputCaptureExtension.class)
class RegistroSeguridadTest {

    @Test
    void noEscribeLoQueSeTecleaComoCuenta(CapturedOutput salida) {
        RegistroSeguridad.sospechoso("login-fallido", "ana@example.com\nevento=falso", "10.0.0.1");

        assertTrue(salida.getOut().contains("evento=login-fallido cuenta=#"));
        assertTrue(salida.getOut().contains("ip=10.0.0.1"));
        assertFalse(salida.getOut().contains("ana@example.com"));
        assertFalse(salida.getOut().contains("evento=falso"));
    }

    @Test
    void laMismaCuentaDejaSiempreLaMismaHuella() {
        assertEquals(RegistroSeguridad.huella("ana"), RegistroSeguridad.huella("ana"));
        assertEquals("7", RegistroSeguridad.huella(7L));
        assertEquals("null", RegistroSeguridad.huella(null));
    }
}

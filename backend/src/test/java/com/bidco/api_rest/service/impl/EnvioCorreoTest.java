package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.RelojManual;
import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.service.contract.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class EnvioCorreoTest {

    private EmailService proveedor;
    private EnvioCorreo correo;

    @BeforeEach
    void preparar() {
        proveedor = mock(EmailService.class);
        correo = new EnvioCorreo(proveedor, new RequestRateLimiter(new RelojManual()));
    }

    @Test
    void agotarLosAvisosDelDiaNoImpideLosCorreosDeCuenta() throws InterruptedException {
        for (int i = 0; i < EnvioCorreo.MAX_AVISOS_AL_DIA + 20; i++) {
            correo.avisar("ana@correo.test", "Aviso", "");
        }
        correo.enviar("ana@correo.test", "Cuenta", "");
        correo.terminar();

        verify(proveedor, times(EnvioCorreo.MAX_AVISOS_AL_DIA)).enviar(anyString(), eq("Aviso"), anyString());
        verify(proveedor).enviar(anyString(), eq("Cuenta"), anyString());
    }

    @Test
    void conElProveedorBloqueadoLaColaNoCreceSinLimite() throws InterruptedException {
        CountDownLatch bloqueo = new CountDownLatch(1);
        AtomicInteger hechas = new AtomicInteger();
        for (int i = 0; i < EnvioCorreo.MAX_EN_COLA * 2; i++) {
            correo.enSegundoPlano(() -> {
                try {
                    bloqueo.await();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                hechas.incrementAndGet();
            });
        }
        bloqueo.countDown();
        correo.terminar();

        assertTrue(hechas.get() <= EnvioCorreo.MAX_EN_COLA + 2, "tareas aceptadas: " + hechas.get());
    }

    @Test
    void unFalloNoDetieneLosSiguientes() {
        correo.enSegundoPlano(() -> {
            throw new IllegalStateException("caído");
        });

        assertDoesNotThrow(() -> correo.enviar("ana@correo.test", "Cuenta", ""));

        verify(proveedor, timeout(2000)).enviar(anyString(), eq("Cuenta"), anyString());
        verify(proveedor, never()).enviar(anyString(), eq("Aviso"), anyString());
    }
}

package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.service.contract.EmailService;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Envía los correos en segundo plano, con pocos hilos y una cola limitada: si el proveedor va lento o alguien provoca
 * muchos avisos, no se acumulan sin fin en memoria.
 *
 * <p>El proveedor admite un número de correos al día. Los avisos de subastas tienen un tope propio, por debajo de ese
 * cupo, para que siempre quede sitio para los de recuperación de contraseña y verificación.
 */
@Component
public class EnvioCorreo {

    static final int MAX_AVISOS_AL_DIA = 100;
    static final int MAX_EN_COLA = 200;
    private static final int HILOS = 2;
    private static final Duration DIA = Duration.ofDays(1);
    private static final Logger log = LoggerFactory.getLogger(EnvioCorreo.class);

    private final EmailService emailService;
    private final RequestRateLimiter limitador;
    private final ThreadPoolExecutor hilos = new ThreadPoolExecutor(HILOS, HILOS, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(MAX_EN_COLA), tarea -> {
                Thread hilo = new Thread(tarea, "correo");
                hilo.setDaemon(true);
                return hilo;
            });

    public EnvioCorreo(EmailService emailService, RequestRateLimiter limitador) {
        this.emailService = emailService;
        this.limitador = limitador;
        hilos.allowCoreThreadTimeOut(true);
    }

    public boolean disponible() {
        return emailService.estaDisponible();
    }

    /** Correo que alguien necesita para usar su cuenta. */
    public void enviar(String destinatario, String asunto, String html) {
        enSegundoPlano(() -> emailService.enviar(destinatario, asunto, html));
    }

    /** Correo informativo: se descarta si ya se ha enviado el máximo de avisos del día. */
    public void avisar(String destinatario, String asunto, String html) {
        if (limitador.tryAcquire("avisos-correo", MAX_AVISOS_AL_DIA, DIA) > 0) {
            log.warn("Aviso por correo descartado: se ha llegado al máximo diario");
            return;
        }
        enviar(destinatario, asunto, html);
    }

    /** Los fallos se registran sin datos personales y no llegan a quien originó el correo. */
    void enSegundoPlano(Runnable tarea) {
        try {
            hilos.execute(() -> {
                try {
                    tarea.run();
                } catch (RuntimeException e) {
                    log.warn("No se pudo enviar un correo: {}", e.getMessage());
                }
            });
        } catch (RejectedExecutionException e) {
            log.warn("Correo descartado: la cola de envío está llena");
        }
    }

    @PreDestroy
    void terminar() throws InterruptedException {
        hilos.shutdown();
        if (!hilos.awaitTermination(10, TimeUnit.SECONDS)) {
            hilos.shutdownNow();
        }
    }
}

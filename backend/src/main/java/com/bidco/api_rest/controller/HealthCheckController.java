package com.bidco.api_rest.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

@RestController
@RequestMapping("/api")
public class HealthCheckController {

    /** El resultado se reutiliza unos segundos para que un aluvión de peticiones no ocupe las conexiones a la base. */
    static final Duration VIGENCIA = Duration.ofSeconds(15);

    private final DataSource dataSource;
    private final Clock clock;
    private boolean activa;
    private Instant comprobadaEn = Instant.MIN;

    public HealthCheckController(DataSource dataSource, Clock clock) {
        this.dataSource = dataSource;
        this.clock = clock;
    }

    @GetMapping("/ping")
    public ResponseEntity<String> ping() {
        return baseActiva()
                ? ResponseEntity.ok("Backend y Base de Datos ACTIVOS")
                : ResponseEntity.status(500).body("Error en BD");
    }

    private synchronized boolean baseActiva() {
        if (clock.instant().isBefore(comprobadaEn.plus(VIGENCIA))) {
            return activa;
        }
        try (Connection conexion = dataSource.getConnection(); Statement consulta = conexion.createStatement()) {
            // Una consulta minúscula mantiene despierta la base de datos.
            consulta.execute("SELECT 1");
            activa = true;
        } catch (SQLException e) {
            activa = false;
        }
        comprobadaEn = clock.instant();
        return activa;
    }
}

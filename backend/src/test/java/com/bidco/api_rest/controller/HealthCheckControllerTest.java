package com.bidco.api_rest.controller;

import com.bidco.api_rest.config.RelojManual;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class HealthCheckControllerTest {

    private DataSource base;
    private RelojManual reloj;
    private HealthCheckController controlador;

    @BeforeEach
    void preparar() throws SQLException {
        base = mock(DataSource.class);
        Connection conexion = mock(Connection.class);
        when(base.getConnection()).thenReturn(conexion);
        when(conexion.createStatement()).thenReturn(mock(Statement.class));
        reloj = new RelojManual();
        controlador = new HealthCheckController(base, reloj);
    }

    @Test
    void variasPeticionesSeguidasConsultanLaBaseUnaSolaVez() throws SQLException {
        for (int i = 0; i < 20; i++) {
            assertEquals(200, controlador.ping().getStatusCode().value());
        }
        verify(base, times(1)).getConnection();

        reloj.avanzar(HealthCheckController.VIGENCIA);
        controlador.ping();

        verify(base, times(2)).getConnection();
    }

    @Test
    void siLaBaseNoRespondeDevuelve500YSeRecuperaDespues() throws SQLException {
        Connection conexion = base.getConnection();
        when(base.getConnection()).thenThrow(new SQLException("caída")).thenReturn(conexion);

        assertEquals(500, controlador.ping().getStatusCode().value());
        reloj.avanzar(HealthCheckController.VIGENCIA);

        assertEquals(200, controlador.ping().getStatusCode().value());
    }
}

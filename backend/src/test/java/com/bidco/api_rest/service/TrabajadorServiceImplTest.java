package com.bidco.api_rest.service;

import com.bidco.api_rest.config.JwtUtil;
import com.bidco.api_rest.dto.trabajador.LoginTrabajadorDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorUpdateDTO;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.exception.ContrasenaActualIncorrectaException;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.mapper.TrabajadorMapper;
import com.bidco.api_rest.model.Trabajador;
import com.bidco.api_rest.repository.TrabajadorRepository;
import com.bidco.api_rest.service.impl.TrabajadorServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class TrabajadorServiceImplTest {

    private TrabajadorRepository trabajadorRepository;
    private JwtUtil jwtUtil;
    private TrabajadorServiceImpl service;
    private String clave;

    @BeforeEach
    void setUp() {
        trabajadorRepository = mock(TrabajadorRepository.class);
        jwtUtil = mock(JwtUtil.class);
        service = new TrabajadorServiceImpl(trabajadorRepository, mock(TrabajadorMapper.class), jwtUtil);
        clave = "p".repeat(12);
    }

    private Trabajador trabajador(boolean experto) {
        Trabajador t = new Trabajador();
        t.setTrabajadorID(7L);
        t.setExperto(experto);
        t.setContraseña(new BCryptPasswordEncoder().encode(clave));
        return t;
    }

    private LoginTrabajadorDTO login(String contraseña, boolean rol) {
        LoginTrabajadorDTO dto = new LoginTrabajadorDTO();
        dto.setIdentificador("ana");
        dto.setContraseña(contraseña);
        dto.setRol(rol);
        return dto;
    }

    @Test
    void loginCorrectoDevuelveToken() {
        when(trabajadorRepository.findByNombreUsuario("ana")).thenReturn(Optional.of(trabajador(true)));
        when(jwtUtil.generateToken("7", "EXPERT", 0)).thenReturn("token");

        assertEquals("token", service.login(login(clave, true)));
    }

    @Test
    void loginConCuentaInexistenteFallaConElMismoMensaje() {
        when(trabajadorRepository.findByNombreUsuario(anyString())).thenReturn(Optional.empty());
        when(trabajadorRepository.findByCorreoElectronico(anyString())).thenReturn(Optional.empty());

        AuthenticationFailedException e = assertThrows(AuthenticationFailedException.class,
                () -> service.login(login(clave, false)));
        assertEquals("Credenciales incorrectas", e.getMessage());
        verifyNoInteractions(jwtUtil);
    }

    @Test
    void loginConContraseñaIncorrectaFalla() {
        when(trabajadorRepository.findByNombreUsuario("ana")).thenReturn(Optional.of(trabajador(false)));

        assertThrows(AuthenticationFailedException.class, () -> service.login(login("q".repeat(12), false)));
    }

    @Test
    void loginConRolDistintoAlDeLaCuentaFalla() {
        when(trabajadorRepository.findByNombreUsuario("ana")).thenReturn(Optional.of(trabajador(false)));

        assertThrows(AuthenticationFailedException.class, () -> service.login(login(clave, true)));
    }

    @Test
    void cambiarLaContrasenaExigeLaActual() {
        Trabajador cuenta = trabajador(true);
        when(trabajadorRepository.findById(7L)).thenReturn(Optional.of(cuenta));
        TrabajadorUpdateDTO datos = new TrabajadorUpdateDTO("ana@example.com", "q".repeat(12), "n".repeat(12));

        assertThrows(ContrasenaActualIncorrectaException.class, () -> service.actualizarTrabajador(7L, datos));

        verify(trabajadorRepository, never()).save(any());
        assertEquals(0, cuenta.getTokenVersion());
    }

    @Test
    void cambiarLaContrasenaCierraLasSesionesAnteriores() {
        Trabajador cuenta = trabajador(true);
        when(trabajadorRepository.findById(7L)).thenReturn(Optional.of(cuenta));

        service.actualizarTrabajador(7L, new TrabajadorUpdateDTO("ana@example.com", clave, "n".repeat(12)));

        assertEquals(1, cuenta.getTokenVersion());
        assertTrue(new BCryptPasswordEncoder().matches("n".repeat(12), cuenta.getContraseña()));
    }

    @Test
    void cambiarSoloElCorreoConservaLaSesion() {
        Trabajador cuenta = trabajador(true);
        when(trabajadorRepository.findById(7L)).thenReturn(Optional.of(cuenta));

        service.actualizarTrabajador(7L, new TrabajadorUpdateDTO("nuevo@example.com", clave, null));

        assertEquals("nuevo@example.com", cuenta.getCorreoElectronico());
        assertEquals(0, cuenta.getTokenVersion());
    }

    @Test
    void unTrabajadorNoVeLosDatosDeOtro() {
        assertThrows(ForbiddenException.class, () -> service.buscarTrabajadorPorId(8L, 7L));
        verifyNoInteractions(trabajadorRepository);
    }
}

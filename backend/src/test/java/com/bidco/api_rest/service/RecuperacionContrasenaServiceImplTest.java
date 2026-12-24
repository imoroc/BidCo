package com.bidco.api_rest.service;

import com.bidco.api_rest.config.CuentasDemo;
import com.bidco.api_rest.config.RelojManual;
import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.exception.ServicioNoDisponibleException;
import com.bidco.api_rest.model.TokenRecuperacion;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.TokenRecuperacionRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.service.contract.EmailService;
import com.bidco.api_rest.service.impl.EnvioCorreo;
import com.bidco.api_rest.service.impl.RecuperacionContrasenaServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static com.bidco.api_rest.service.impl.RecuperacionContrasenaServiceImpl.hashDeToken;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class RecuperacionContrasenaServiceImplTest {

    private static final Instant AHORA = Instant.parse("2026-11-09T10:00:00Z");
    private static final String NUEVA_CONTRASENA = "una-contraseña-nueva";

    private UsuarioRepository usuarioRepository;
    private TokenRecuperacionRepository tokenRepository;
    private EmailService emailService;
    private RecuperacionContrasenaServiceImpl service;

    @BeforeEach
    void setUp() {
        usuarioRepository = mock(UsuarioRepository.class);
        tokenRepository = mock(TokenRecuperacionRepository.class);
        emailService = mock(EmailService.class);
        RequestRateLimiter limitador = new RequestRateLimiter(new RelojManual());
        service = new RecuperacionContrasenaServiceImpl(
                usuarioRepository,
                tokenRepository,
                emailService,
                new EnvioCorreo(emailService, limitador),
                limitador,
                new CuentasDemo(List.of("demo")),
                Clock.fixed(AHORA, ZoneId.of("Europe/Madrid")),
                "https://bid-co.vercel.app/");
    }

    private Usuario usuario() {
        Usuario usuario = new Usuario();
        usuario.setUsuarioID(7L);
        usuario.setCorreoElectronico("ana@example.com");
        return usuario;
    }

    @Test
    void solicitarSinProveedorDeCorreoDevuelveServicioNoDisponible() {
        when(emailService.estaDisponible()).thenReturn(false);

        assertThrows(ServicioNoDisponibleException.class, () -> service.solicitar("ana@example.com"));
        verify(tokenRepository, never()).save(any());
    }

    @Test
    void solicitarConCorreoExistenteGuardaSoloElHashYEnviaElEnlace() {
        when(emailService.estaDisponible()).thenReturn(true);
        when(usuarioRepository.findByCorreoElectronico("ana@example.com")).thenReturn(Optional.of(usuario()));

        service.solicitar(" ana@example.com ");

        ArgumentCaptor<TokenRecuperacion> guardado = ArgumentCaptor.forClass(TokenRecuperacion.class);
        ArgumentCaptor<String> html = ArgumentCaptor.forClass(String.class);
        verify(emailService, timeout(2000)).enviar(eq("ana@example.com"), anyString(), html.capture());
        verify(tokenRepository).save(guardado.capture());
        // Un enlace anterior sigue valiendo: si no, cualquiera podría anular el que acaba de pedir otra persona.
        verify(tokenRepository, never()).eliminarPorUsuario(any());

        String contenido = html.getValue();
        int inicio = contenido.indexOf("/reset-password?token=") + "/reset-password?token=".length();
        String token = contenido.substring(inicio, contenido.indexOf('"', inicio));

        assertTrue(contenido.contains("https://bid-co.vercel.app/reset-password?token="));
        assertNotEquals(token, guardado.getValue().getTokenHash());
        assertEquals(hashDeToken(token), guardado.getValue().getTokenHash());
        assertEquals(AHORA.plus(Duration.ofMinutes(30)), guardado.getValue().getExpiraEn());
    }

    @Test
    void solicitarConCorreoInexistenteNoGuardaNiEnviaNada() {
        when(emailService.estaDisponible()).thenReturn(true);
        when(usuarioRepository.findByCorreoElectronico("nadie@example.com")).thenReturn(Optional.empty());

        assertDoesNotThrow(() -> service.solicitar("nadie@example.com"));

        verify(usuarioRepository, timeout(2000)).findByCorreoElectronico("nadie@example.com");
        verify(tokenRepository, never()).save(any());
        verify(emailService, never()).enviar(anyString(), anyString(), anyString());
    }

    @Test
    void restablecerConTokenValidoCambiaLaContrasenaEInvalidaLosEnlaces() {
        Usuario usuario = usuario();
        when(tokenRepository.findByTokenHash(hashDeToken("tok"))).thenReturn(
                Optional.of(new TokenRecuperacion(7L, hashDeToken("tok"), AHORA.plusSeconds(60))));
        when(usuarioRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(usuario));
        when(tokenRepository.consumir(hashDeToken("tok"))).thenReturn(1);

        service.restablecer("tok", NUEVA_CONTRASENA);

        assertTrue(new BCryptPasswordEncoder().matches(NUEVA_CONTRASENA, usuario.getContrasena()));
        assertEquals(1, usuario.getTokenVersion());
        verify(usuarioRepository).save(usuario);
        verify(tokenRepository).eliminarPorUsuario(7L);
    }

    @Test
    void pedirMuchosEnlacesParaUnCorreoNoAvisaNiEnviaMasDelMaximo() {
        when(emailService.estaDisponible()).thenReturn(true);
        when(usuarioRepository.findByCorreoElectronico(anyString())).thenReturn(Optional.of(usuario()));

        for (int i = 0; i < 8; i++) {
            String correo = i % 2 == 0 ? "ana@example.com" : "ANA@example.com";
            assertDoesNotThrow(() -> service.solicitar(correo));
        }

        verify(emailService, after(500).times(3)).enviar(anyString(), anyString(), anyString());
    }

    @Test
    void unaCuentaDeDemostracionNoRecibeEnlaces() {
        Usuario demo = usuario();
        demo.setNombreUsuario("demo");
        when(emailService.estaDisponible()).thenReturn(true);
        when(usuarioRepository.findByCorreoElectronico("ana@example.com")).thenReturn(Optional.of(demo));

        service.solicitar("ana@example.com");

        verify(usuarioRepository, timeout(2000)).findByCorreoElectronico("ana@example.com");
        verify(tokenRepository, after(200).never()).save(any());
    }

    @Test
    void unEnlaceUsadoALaVezDosVecesSoloValeUna() {
        when(tokenRepository.findByTokenHash(hashDeToken("tok"))).thenReturn(
                Optional.of(new TokenRecuperacion(7L, hashDeToken("tok"), AHORA.plusSeconds(60))));
        when(usuarioRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(usuario()));
        when(tokenRepository.consumir(hashDeToken("tok"))).thenReturn(0);

        assertThrows(IllegalArgumentException.class, () -> service.restablecer("tok", NUEVA_CONTRASENA));
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void restablecerConTokenCaducadoFalla() {
        when(tokenRepository.findByTokenHash(hashDeToken("tok"))).thenReturn(
                Optional.of(new TokenRecuperacion(7L, hashDeToken("tok"), AHORA.minusSeconds(1))));

        assertThrows(IllegalArgumentException.class, () -> service.restablecer("tok", NUEVA_CONTRASENA));
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void restablecerConTokenDesconocidoFalla() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        assertThrows(IllegalArgumentException.class, () -> service.restablecer("otro", NUEVA_CONTRASENA));
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void restablecerConContrasenaCortaFallaSinConsultarElToken() {
        assertThrows(IllegalArgumentException.class, () -> service.restablecer("tok", "corta"));
        verify(tokenRepository, never()).findByTokenHash(anyString());
    }
}

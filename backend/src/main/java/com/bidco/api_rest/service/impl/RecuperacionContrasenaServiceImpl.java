package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.CuentasDemo;
import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.exception.ServicioNoDisponibleException;
import com.bidco.api_rest.model.TokenRecuperacion;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.TokenRecuperacionRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.service.contract.EmailService;
import com.bidco.api_rest.service.contract.RecuperacionContrasenaService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;

@Service
public class RecuperacionContrasenaServiceImpl implements RecuperacionContrasenaService {

    static final Duration VALIDEZ = Duration.ofMinutes(30);
    private static final String ENLACE_INVALIDO = "El enlace no es válido o ha caducado";
    static final int MAX_ENLACES_VIGENTES = 3;

    private final SecureRandom aleatorio = new SecureRandom();
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final UsuarioRepository usuarioRepository;
    private final TokenRecuperacionRepository tokenRepository;
    private final EmailService emailService;
    private final EnvioCorreo envio;
    private final RequestRateLimiter limitador;
    private final CuentasDemo cuentasDemo;
    private final Clock clock;
    private final String urlFrontend;

    public RecuperacionContrasenaServiceImpl(
            UsuarioRepository usuarioRepository,
            TokenRecuperacionRepository tokenRepository,
            EmailService emailService,
            EnvioCorreo envio,
            RequestRateLimiter limitador,
            CuentasDemo cuentasDemo,
            Clock clock,
            @Value("${app.frontend-url:https://bid-co.vercel.app}") String urlFrontend) {
        this.usuarioRepository = usuarioRepository;
        this.tokenRepository = tokenRepository;
        this.emailService = emailService;
        this.envio = envio;
        this.limitador = limitador;
        this.cuentasDemo = cuentasDemo;
        this.clock = clock;
        this.urlFrontend = urlFrontend.endsWith("/") ? urlFrontend.substring(0, urlFrontend.length() - 1) : urlFrontend;
    }

    @Override
    public void solicitar(String correo) {
        if (!emailService.estaDisponible()) {
            throw new ServicioNoDisponibleException(
                    "La recuperación de contraseña no está disponible en este momento. Contacta con soporte.");
        }
        String destino = correo.trim();
        // Pasado el máximo se responde igual pero no se envía nada: un aviso dejaría a cualquiera bloquear la
        // recuperación de otra persona. Los enlaces ya enviados siguen sirviendo hasta que caducan.
        if (limitador.tryAcquire("recuperar:" + destino.toLowerCase(Locale.ROOT), MAX_ENLACES_VIGENTES, VALIDEZ) > 0) {
            return;
        }
        // Todo en segundo plano, también la consulta: así la respuesta tarda lo mismo exista o no la cuenta.
        envio.enSegundoPlano(() -> enviarEnlace(destino));
    }

    private void enviarEnlace(String destino) {
        tokenRepository.eliminarCaducados(clock.instant());
        usuarioRepository.findByCorreoElectronico(destino).filter(cuenta -> !cuentasDemo.incluye(cuenta)).ifPresent(usuario -> {
            String token = generarToken();
            tokenRepository.save(new TokenRecuperacion(
                    usuario.getUsuarioID(), hashDeToken(token), clock.instant().plus(VALIDEZ)));
            String enlace = urlFrontend + "/reset-password?token=" + token;
            emailService.enviar(usuario.getCorreoElectronico(), "Restablece tu contraseña de BidCo",
                    "<p>Has solicitado restablecer tu contraseña de BidCo.</p>"
                            + "<p><a href=\"" + enlace + "\">Elegir una contraseña nueva</a></p>"
                            + "<p>El enlace caduca en " + VALIDEZ.toMinutes() + " minutos y solo se puede usar una vez. "
                            + "Si no lo has pedido tú, ignora este mensaje: tu contraseña no cambiará.</p>");
        });
    }

    @Override
    @Transactional
    public void restablecer(String token, String nuevaContrasena) {
        if (nuevaContrasena == null || nuevaContrasena.length() < 10 || nuevaContrasena.length() > 100) {
            throw new IllegalArgumentException("La nueva contraseña debe tener entre 10 y 100 caracteres");
        }
        TokenRecuperacion registro = tokenRepository.findByTokenHash(hashDeToken(token))
                .filter(t -> t.getExpiraEn().isAfter(clock.instant()))
                .orElseThrow(() -> new IllegalArgumentException(ENLACE_INVALIDO));

        Usuario usuario = usuarioRepository.findByIdForUpdate(registro.getUsuarioId())
                .orElseThrow(() -> new IllegalArgumentException(ENLACE_INVALIDO));
        cuentasDemo.impedirCambios(usuario);
        // Se consume con la cuenta ya bloqueada: de dos usos simultáneos del mismo enlace solo vale uno.
        if (tokenRepository.consumir(registro.getTokenHash()) == 0) {
            throw new IllegalArgumentException(ENLACE_INVALIDO);
        }
        usuario.setContrasena(passwordEncoder.encode(nuevaContrasena));
        // Quien tuviera acceso a la cuenta (la razón habitual de restablecer) pierde sus sesiones.
        usuario.invalidarSesiones();
        usuarioRepository.save(usuario);
        // Los demás enlaces pendientes de la cuenta también dejan de servir.
        tokenRepository.eliminarPorUsuario(usuario.getUsuarioID());
    }

    /** Hash SHA-256 en hexadecimal; es lo único que se guarda del token. */
    public static String hashDeToken(String token) {
        try {
            byte[] resumen = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(resumen);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible", e);
        }
    }

    private String generarToken() {
        byte[] bytes = new byte[32];
        aleatorio.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

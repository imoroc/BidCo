package com.bidco.api_rest.controller;

import com.bidco.api_rest.config.LoginRateLimiter;
import com.bidco.api_rest.config.RegistroSeguridad;
import com.bidco.api_rest.dto.usuario.RecuperarContrasenaDTO;
import com.bidco.api_rest.dto.usuario.RestablecerContrasenaDTO;
import com.bidco.api_rest.service.contract.RecuperacionContrasenaService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/usuarios")
public class RecuperacionContrasenaController {

    private static final String MENSAJE_SOLICITUD =
            "Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña.";

    private static final int MAX_SOLICITUDES = 5;

    private final RecuperacionContrasenaService service;
    private final LoginRateLimiter rateLimiter;

    public RecuperacionContrasenaController(RecuperacionContrasenaService service, LoginRateLimiter rateLimiter) {
        this.service = service;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/recuperar-contrasena")
    public ResponseEntity<Map<String, String>> solicitar(
            @Valid @RequestBody RecuperarContrasenaDTO dto, HttpServletRequest request) {
        // El tope por correo está en el servicio y no se avisa de él: aquí solo se limita a quien hace la petición.
        rateLimiter.consumir(rateLimiter.key("recuperar-ip", "", request.getRemoteAddr()), MAX_SOLICITUDES);

        service.solicitar(dto.getCorreo());
        return ResponseEntity.accepted().body(Map.of("mensaje", MENSAJE_SOLICITUD));
    }

    @PostMapping("/restablecer-contrasena")
    public ResponseEntity<Map<String, String>> restablecer(
            @Valid @RequestBody RestablecerContrasenaDTO dto, HttpServletRequest request) {
        String clave = rateLimiter.key("restablecer", "", request.getRemoteAddr());
        rateLimiter.assertAllowed(clave);
        try {
            service.restablecer(dto.getToken(), dto.getContrasena());
        } catch (IllegalArgumentException e) {
            rateLimiter.recordFailure(clave);
            RegistroSeguridad.sospechoso("restablecer-fallido", null, request.getRemoteAddr());
            throw e;
        }
        rateLimiter.reset(clave);
        RegistroSeguridad.normal("contrasena-restablecida", null, request.getRemoteAddr());
        return ResponseEntity.ok(Map.of("mensaje", "Contraseña actualizada. Ya puedes iniciar sesión."));
    }
}

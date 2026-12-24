package com.bidco.api_rest.controller;

import com.bidco.api_rest.config.LoginRateLimiter;
import com.bidco.api_rest.config.RegistroSeguridad;
import com.bidco.api_rest.dto.trabajador.LoginTrabajadorDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorCreateDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorResponseDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorUpdateDTO;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.exception.ContrasenaActualIncorrectaException;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.service.contract.TrabajadorService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import java.util.HashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trabajadores")
public class TrabajadorController {

    private final TrabajadorService trabajadorService;
    private final LoginRateLimiter loginRateLimiter;

    @Autowired
    public TrabajadorController(TrabajadorService trabajadorService, LoginRateLimiter loginRateLimiter) {
        this.trabajadorService = trabajadorService;
        this.loginRateLimiter = loginRateLimiter;
    }

     // Registrar trabajador (POST)
    @PostMapping
    public TrabajadorResponseDTO registrarTrabajador(@Valid @RequestBody TrabajadorCreateDTO trabajadorCreateDTO,
                                                     HttpServletRequest request) {
        TrabajadorResponseDTO nuevo = trabajadorService.registrarTrabajador(trabajadorCreateDTO);
        RegistroSeguridad.normal(trabajadorCreateDTO.isExperto() ? "alta-experto" : "alta-administrador",
                nuevo == null ? null : nuevo.getTrabajadorID(), request.getRemoteAddr());
        return nuevo;
    }

    // Actualizar la propia cuenta (PUT)
    @PutMapping
    public TrabajadorResponseDTO actualizarTrabajador(
            @Valid @RequestBody TrabajadorUpdateDTO datos,
            @RequestAttribute("authenticatedSubject") String authenticatedSubject,
            HttpServletRequest request) {
        Long solicitanteId = identidad(authenticatedSubject);
        // Limita los intentos con la contraseña actual por si alguien usa un token robado.
        return loginRateLimiter.ejecutar("worker-cuenta", authenticatedSubject, request.getRemoteAddr(),
                ContrasenaActualIncorrectaException.class,
                () -> trabajadorService.actualizarTrabajador(solicitanteId, datos));
    }

    // Consultar la propia cuenta (GET)
    @GetMapping("/{id}")
    public TrabajadorResponseDTO buscarTrabajadorPorId(
            @PathVariable Long id,
            @RequestAttribute("authenticatedSubject") String authenticatedSubject) {
        return trabajadorService.buscarTrabajadorPorId(id, identidad(authenticatedSubject));
    }

    private static Long identidad(String authenticatedSubject) {
        try {
            return Long.valueOf(authenticatedSubject);
        } catch (NumberFormatException exception) {
            throw new ForbiddenException("Identidad no válida");
        }
    }

    @PostMapping("/login")
    public Map<String, String> login(@Valid @RequestBody LoginTrabajadorDTO loginDTO, HttpServletRequest request) {
        String token = loginRateLimiter.ejecutar("worker", loginDTO.getIdentificador(), request.getRemoteAddr(),
                AuthenticationFailedException.class, () -> trabajadorService.login(loginDTO));

        Map<String, String> response = new HashMap<>();
        response.put("token", token);
        return response;
    }
}

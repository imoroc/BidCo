package com.bidco.api_rest.controller;

import com.bidco.api_rest.dto.admin.SorteoCreateDTO;
import com.bidco.api_rest.dto.admin.AdminLoginDTO;
import com.bidco.api_rest.dto.admin.RetirarSubastaDTO;
import com.bidco.api_rest.model.Trabajador;
import com.bidco.api_rest.service.contract.AdminService;
import com.bidco.api_rest.config.JwtFilter;
import com.bidco.api_rest.config.LoginRateLimiter;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;
    private final LoginRateLimiter loginRateLimiter;

    public AdminController(AdminService adminService, LoginRateLimiter loginRateLimiter) {
        this.adminService = adminService;
        this.loginRateLimiter = loginRateLimiter;
    }

    @PostMapping("/login")
    public ResponseEntity<Void> login(
            @Valid @RequestBody AdminLoginDTO dto,
            HttpServletRequest request
    ) {
        Trabajador admin = loginRateLimiter.ejecutar("admin", dto.getUsername(), request.getRemoteAddr(),
                AuthenticationFailedException.class, () -> adminService.login(dto));
        // La sesión se crea solo tras autenticarse (cada una es una fila en la base de datos) y siempre desde
        // cero, para que no se pueda fijar de antemano su identificador.
        cerrarSesion(request);
        HttpSession session = request.getSession(true);
        session.setAttribute(JwtFilter.SESION_ADMIN_ID, admin.getTrabajadorID());
        session.setAttribute(JwtFilter.SESION_ADMIN_VERSION, admin.getTokenVersion());
        return ResponseEntity.ok().build();
    }

    /**
     * Responde 204 si la sesión vale; si no, el filtro ya ha devuelto 401. Tras entrar, sirve a la web para saber si el
     * navegador ha aceptado la cookie: algunos bloquean las de otro dominio.
     */
    @GetMapping("/sesion")
    public ResponseEntity<Void> sesion() {
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        cerrarSesion(request);
        return ResponseEntity.noContent().build();
    }

    private static void cerrarSesion(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
    }

    @PostMapping("/subastas/{id}/retirar")
    public ResponseEntity<Void> retirarSubasta(
            @PathVariable Long id,
            @Valid @RequestBody RetirarSubastaDTO dto,
            HttpSession session
    ) {
        adminService.retirarSubasta(id, dto.getMotivo(), session);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sorteos")
    public ResponseEntity<Void> addSorteo(
        @Valid @RequestPart("sorteo") SorteoCreateDTO sorteoCreateDTO,
        @RequestPart(value = "imagen", required = false) MultipartFile imagen,
        HttpSession session
    ) {
        sorteoCreateDTO.setImagen(imagen);
        adminService.createSorteo(sorteoCreateDTO, session);
        return ResponseEntity.ok().build();
    }

}
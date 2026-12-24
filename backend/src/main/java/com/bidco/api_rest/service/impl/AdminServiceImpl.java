package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.dto.admin.SorteoCreateDTO;
import com.bidco.api_rest.dto.admin.AdminLoginDTO;
import com.bidco.api_rest.model.Sorteo;
import com.bidco.api_rest.model.Trabajador;
import com.bidco.api_rest.repository.SorteoRepository;
import com.bidco.api_rest.repository.TrabajadorRepository;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.service.contract.AdminService;
import com.bidco.api_rest.service.contract.SubastaService;
import com.bidco.api_rest.service.contract.CloudinaryService;
import com.bidco.api_rest.util.FechasCierre;

import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

@Service
public class AdminServiceImpl implements AdminService {

    private final TrabajadorRepository trabajadorRepo;
    private final SorteoRepository sorteoRepo;
    private final CloudinaryService cloudinaryService;
    private final SubastaService subastaService;
    private final Clock clock;
    private static final Logger log = LoggerFactory.getLogger(AdminServiceImpl.class);
    private static final Duration DURACION_MAXIMA_SORTEO = Duration.ofDays(365);
    private static final String CREDENCIALES_INCORRECTAS = "Credenciales incorrectas";
    private static final BCryptPasswordEncoder STATIC_ENCODER = new BCryptPasswordEncoder();
    private static final String DUMMY_HASH = STATIC_ENCODER.encode("contraseña-inexistente");
    private final BCryptPasswordEncoder passwordEncoder = STATIC_ENCODER;

    public AdminServiceImpl(
        TrabajadorRepository trabajadorRepo,
        SorteoRepository sorteoRepo,
        CloudinaryService cloudinaryService,
        SubastaService subastaService,
        Clock clock
    ) {
        this.trabajadorRepo = trabajadorRepo;
        this.sorteoRepo = sorteoRepo;
        this.cloudinaryService = cloudinaryService;
        this.subastaService = subastaService;
        this.clock = clock;
    }

    @Override
    public Trabajador login(AdminLoginDTO dto) {
        if (dto == null || dto.getUsername() == null || dto.getPassword() == null) {
            throw new AuthenticationFailedException(CREDENCIALES_INCORRECTAS);
        }

        Trabajador admin = trabajadorRepo.findByNombreUsuario(dto.getUsername()).orElse(null);

        // Se comprueba siempre una contraseña (aunque el usuario no exista) para que el
        // tiempo de respuesta no revele qué cuentas existen, y se usa un único mensaje de error.
        String hash = admin != null ? admin.getContraseña() : DUMMY_HASH;
        boolean passwordOk = passwordEncoder.matches(dto.getPassword(), hash);

        if (admin == null || !passwordOk || admin.isExperto()) {
            throw new AuthenticationFailedException(CREDENCIALES_INCORRECTAS);
        }

        return admin;
    }

    @Override
    public void retirarSubasta(Long subastaId, String motivo, HttpSession session) {
        Long adminId = (Long) session.getAttribute("adminId");
        if (adminId == null) {
            throw new IllegalArgumentException("No autenticado como admin");
        }
        // El filtro ya exige una cuenta de administración; se repite aquí porque retirar una subasta mueve saldo.
        boolean esAdministrador = trabajadorRepo.findById(adminId).filter(t -> !t.isExperto()).isPresent();
        if (!esAdministrador) {
            throw new ForbiddenException("Solo la administración puede retirar subastas");
        }
        subastaService.retirarPorModeracion(subastaId, motivo);
        log.info("Subasta {} retirada por moderación (administrador {}): {}", subastaId, adminId, motivo.trim().replaceAll("[\\r\\n]+", " "));
    }

    @Override
    public void createSorteo(SorteoCreateDTO dto, HttpSession session) {
        Long adminId = (Long) session.getAttribute("adminId");
        if (adminId == null) {
            throw new IllegalArgumentException("No autenticado como admin");
        }

        Instant fechaFin = FechasCierre.parsear(dto.getFechaFin(), clock.getZone());
        if (dto.getFechaInicio() == null
                || !fechaFin.isAfter(dto.getFechaInicio().atStartOfDay(clock.getZone()).toInstant())) {
            throw new IllegalArgumentException("Fecha inicio debe ser anterior a fin");
        }
        Instant ahora = clock.instant();
        if (!fechaFin.isAfter(ahora) || fechaFin.isAfter(ahora.plus(DURACION_MAXIMA_SORTEO))) {
            throw new IllegalArgumentException("El sorteo debe cerrar entre ahora y dentro de un año");
        }

        Sorteo sorteo = new Sorteo();
        sorteo.setNombreArticulo(dto.getNombreArticulo());
        sorteo.setDescripcion(dto.getDescripcion());
        sorteo.setFechaInicio(dto.getFechaInicio());
        sorteo.setFechaFin(fechaFin);
        sorteo.setPuntosNecesarios(dto.getPuntosNecesarios());
        sorteo.setPuntosFinales(0);
        sorteo.setCategoria(dto.getCategoria());

        Trabajador creador = new Trabajador();
        creador.setTrabajadorID(adminId);
        sorteo.setCreador(creador);

        MultipartFile img = dto.getImagen();
        if (img != null && !img.isEmpty()) {
            try {
                String urlImagen = cloudinaryService.uploadFile(img);
                sorteo.setImagen(urlImagen);
            } catch (IllegalArgumentException e) {
                throw e;
            } catch (Exception e) {
                throw new RuntimeException("Error al subir la imagen del sorteo a Cloudinary", e);
            }
        }

        try {
            sorteoRepo.save(sorteo);
            log.info("Sorteo {} creado por el administrador {}", sorteo.getSorteoID(), adminId);
        } catch (DataIntegrityViolationException e) {
            throw new IllegalArgumentException("Datos inválidos para sorteo", e);
        }
    }
}
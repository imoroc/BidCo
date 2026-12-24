package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.JwtUtil;
import com.bidco.api_rest.dto.trabajador.LoginTrabajadorDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorCreateDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorResponseDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorUpdateDTO;
import com.bidco.api_rest.mapper.TrabajadorMapper;
import com.bidco.api_rest.model.Trabajador;
import com.bidco.api_rest.repository.TrabajadorRepository;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.exception.ContrasenaActualIncorrectaException;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.service.contract.TrabajadorService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
public class TrabajadorServiceImpl implements TrabajadorService {

    private final TrabajadorRepository trabajadorRepository;
    private final TrabajadorMapper trabajadorMapper;
    private final JwtUtil jwtUtil;
    private static final String CREDENCIALES_INCORRECTAS = "Credenciales incorrectas";
    private static final BCryptPasswordEncoder STATIC_ENCODER = new BCryptPasswordEncoder();
    private static final String DUMMY_HASH = STATIC_ENCODER.encode("contraseña-inexistente");
    private final BCryptPasswordEncoder passwordEncoder = STATIC_ENCODER;

    public TrabajadorServiceImpl(TrabajadorRepository trabajadorRepository, TrabajadorMapper trabajadorMapper, JwtUtil jwtUtil) {
        this.trabajadorRepository = trabajadorRepository;
        this.trabajadorMapper = trabajadorMapper;
        this.jwtUtil = jwtUtil;
    }

    @Override
    public TrabajadorResponseDTO registrarTrabajador(TrabajadorCreateDTO dto) {
        if (dto == null) {
            throw new IllegalArgumentException("El trabajador no puede ser nulo");
        }
        Trabajador trabajador = trabajadorMapper.trabajadorCreateDTOToTrabajador(dto);
        trabajador.setContraseña(passwordEncoder.encode(dto.getContraseña()));
        return trabajadorMapper.trabajadorToTrabajadorResponseDTO(trabajadorRepository.save(trabajador));
    }

    @Override
    @Transactional
    public TrabajadorResponseDTO actualizarTrabajador(Long solicitanteId, TrabajadorUpdateDTO datos) {
        // La cuenta sale del token, no de los datos enviados: cada trabajador solo puede modificar la suya.
        Trabajador trabajador = buscarPorId(solicitanteId);

        if (!passwordEncoder.matches(datos.contrasenaActual(), trabajador.getContraseña())) {
            throw new ContrasenaActualIncorrectaException("Contraseña actual incorrecta");
        }

        trabajador.setCorreoElectronico(datos.correoElectronico());
        if (datos.contrasenaNueva() != null) {
            trabajador.setContraseña(passwordEncoder.encode(datos.contrasenaNueva()));
            trabajador.invalidarSesiones();
        }

        return trabajadorMapper.trabajadorToTrabajadorResponseDTO(trabajadorRepository.save(trabajador));
    }

    @Override
    public TrabajadorResponseDTO buscarTrabajadorPorId(Long id, Long solicitanteId) {
        if (!id.equals(solicitanteId)) {
            throw new ForbiddenException("No puedes consultar los datos de otro trabajador");
        }
        return trabajadorMapper.trabajadorToTrabajadorResponseDTO(buscarPorId(id));
    }

    private Trabajador buscarPorId(Long id) {
        return trabajadorRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Trabajador no encontrado"));
    }

    @Override
    public String login(LoginTrabajadorDTO dto) {
        Optional<Trabajador> trabajadorOpt = trabajadorRepository.findByNombreUsuario(dto.getIdentificador());
        if (trabajadorOpt.isEmpty()) {
            trabajadorOpt = trabajadorRepository.findByCorreoElectronico(dto.getIdentificador());
        }
        // Se comprueba siempre una contraseña (aunque la cuenta no exista) para que el tiempo
        // de respuesta no revele qué cuentas existen, y se usa un único mensaje de error.
        Trabajador trabajador = trabajadorOpt.orElse(null);
        String hash = trabajador != null ? trabajador.getContraseña() : DUMMY_HASH;
        boolean passwordOk = passwordEncoder.matches(dto.getContraseña(), hash);

        if (trabajador == null || !passwordOk || trabajador.isExperto() != dto.getRol()) {
            throw new AuthenticationFailedException(CREDENCIALES_INCORRECTAS);
        }

        String role = trabajador.isExperto() ? "EXPERT" : "WORKER";
        return jwtUtil.generateToken(trabajador.getTrabajadorID().toString(), role, trabajador.getTokenVersion());
    }
}

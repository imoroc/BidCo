package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.CuentasDemo;
import com.bidco.api_rest.config.JwtUtil;
import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.exception.TooManyRequestsException;
import com.bidco.api_rest.util.NombresDeUsuario;
import com.bidco.api_rest.exception.ContrasenaActualIncorrectaException;
import com.bidco.api_rest.dto.usuario.ExportacionDatosDTO;
import com.bidco.api_rest.dto.usuario.GanadosDTO;
import com.bidco.api_rest.dto.usuario.LoginDTO;
import com.bidco.api_rest.dto.usuario.PerfilPublicoDTO;
import com.bidco.api_rest.dto.usuario.PrivacidadDTO;
import com.bidco.api_rest.dto.usuario.StatsDTO;
import com.bidco.api_rest.dto.usuario.UsuarioCreateDTO;
import com.bidco.api_rest.dto.usuario.UsuarioResponseDTO;
import com.bidco.api_rest.dto.usuario.UsuarioUpdateDTO;
import com.bidco.api_rest.mapper.UsuarioMapper;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.PujaRepository;
import com.bidco.api_rest.repository.PujaSorteoRepository;
import com.bidco.api_rest.repository.SorteoRepository;
import com.bidco.api_rest.repository.SubastaRepository;
import com.bidco.api_rest.repository.TokenRecuperacionRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.exception.AuthenticationFailedException;
import com.bidco.api_rest.service.contract.UsuarioService;
import com.bidco.api_rest.service.contract.VerificacionCorreoService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

@Service
public class UsuarioServiceImpl implements UsuarioService {

    private static final long CUENTA_NUEVA = 0;
    private static final int MAX_CAMBIOS_DE_CORREO = 3;
    private static final BigDecimal MAX_SALDO = new BigDecimal("1000000");
    private static final BigDecimal MAX_RECARGA = new BigDecimal("10000");

    private final UsuarioRepository usuarioRepository;
    private final PujaRepository pujaRepository;
    private final SubastaRepository subastaRepository;
    private final PujaSorteoRepository pujaSorteoRepository;
    private final UsuarioMapper usuarioMapper;
    private final SorteoRepository sorteoRepository;
    private final JwtUtil jwtUtil;
    private final TokenRecuperacionRepository tokenRecuperacionRepository;
    private final Clock clock;
    private final VerificacionCorreoService verificacionCorreoService;
    private final RequestRateLimiter limitador;
    private final CuentasDemo cuentasDemo;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    /** Hash de un valor aleatorio, para gastar el mismo tiempo cuando la cuenta no existe. */
    private final String hashDeRelleno = passwordEncoder.encode(UUID.randomUUID().toString());

    public UsuarioServiceImpl(
            UsuarioRepository usuarioRepository,
            UsuarioMapper usuarioMapper,
            PujaRepository pujaRepository,
            SubastaRepository subastaRepository,
            PujaSorteoRepository pujaSorteoRepository,
            SorteoRepository sorteoRepository,
            JwtUtil jwtUtil,
            TokenRecuperacionRepository tokenRecuperacionRepository,
            Clock clock,
            VerificacionCorreoService verificacionCorreoService,
            RequestRateLimiter limitador,
            CuentasDemo cuentasDemo) {
        this.usuarioRepository = usuarioRepository;
        this.usuarioMapper = usuarioMapper;
        this.pujaRepository = pujaRepository;
        this.subastaRepository = subastaRepository;
        this.pujaSorteoRepository = pujaSorteoRepository;
        this.sorteoRepository = sorteoRepository;
        this.jwtUtil = jwtUtil;
        this.tokenRecuperacionRepository = tokenRecuperacionRepository;
        this.clock = clock;
        this.verificacionCorreoService = verificacionCorreoService;
        this.limitador = limitador;
        this.cuentasDemo = cuentasDemo;
    }

    @Override
    public UsuarioResponseDTO registrarUsuario(UsuarioCreateDTO dto) {
        if (dto == null) {
            throw new IllegalArgumentException("El usuario no puede ser nulo");
        }
        comprobarNombreLibre(dto.getNombreUsuario(), CUENTA_NUEVA);
        comprobarCorreoLibre(dto.getCorreoElectronico(), CUENTA_NUEVA);

        Usuario usuario = usuarioMapper.usuarioCreateDTOToUsuario(dto);
        usuario.setContrasena(passwordEncoder.encode(dto.getContraseña()));
        // El saldo y los puntos iniciales son reglas del servidor, nunca datos del cliente.
        usuario.setSaldo(BigDecimal.ZERO);
        usuario.setPuntos(10);
        // Sin envío de correo configurado no se puede verificar: la cuenta nace verificada para no bloquearla.
        boolean verificable = verificacionCorreoService.disponible();
        usuario.setCorreoVerificado(!verificable);
        Usuario guardado = usuarioRepository.save(usuario);
        if (verificable) {
            verificacionCorreoService.enviar(guardado);
        }
        return respuesta(guardado);
    }

    @Override
    @Transactional
    public UsuarioResponseDTO actualizarUsuario(Long id, UsuarioUpdateDTO dto) {
        Usuario usuario = usuarioRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));

        cuentasDemo.impedirCambios(usuario);

        if (!dto.getNombreUsuario().equals(usuario.getNombreUsuario())) {
            if (!dto.getNombreUsuario().matches(NombresDeUsuario.FORMATO)) {
                throw new IllegalArgumentException(NombresDeUsuario.AYUDA);
            }
            comprobarNombreLibre(dto.getNombreUsuario(), id);
        }

        // Cambiar de correo obliga a confirmar el nuevo, igual que al registrarse.
        boolean cambiaElCorreo = !dto.getCorreoElectronico().equalsIgnoreCase(usuario.getCorreoElectronico());
        boolean verificable = cambiaElCorreo && verificacionCorreoService.disponible();
        String correoAnterior = usuario.getCorreoElectronico();
        if (cambiaElCorreo) {
            // Quien controla el correo puede restablecer la contraseña: un token robado no debe bastar para cambiarlo.
            if (dto.getContrasenaActual() == null
                    || !passwordEncoder.matches(dto.getContrasenaActual(), usuario.getContrasena())) {
                throw new ContrasenaActualIncorrectaException("Para cambiar el correo, escribe tu contraseña actual");
            }
            comprobarCorreoLibre(dto.getCorreoElectronico(), id);
            if (limitador.tryAcquire("cambio-correo:" + id, MAX_CAMBIOS_DE_CORREO, Duration.ofDays(1)) > 0) {
                throw new TooManyRequestsException("Has cambiado de correo demasiadas veces. Inténtalo mañana.");
            }
            // Los enlaces de recuperación enviados al correo anterior dejan de servir.
            tokenRecuperacionRepository.eliminarPorUsuario(id);
        }
        if (verificable) {
            usuario.setCorreoVerificado(false);
        }

        usuario.setNombreUsuario(dto.getNombreUsuario());
        usuario.setCorreoElectronico(dto.getCorreoElectronico());
        usuario.setCiudad(dto.getCiudad());
        usuario.setCodigoPostal(dto.getCodigoPostal());
        usuario.setCalle(dto.getCalle());
        usuario.setNumeroPiso(dto.getNumeroPiso());
        usuario.setLetraPiso(dto.getLetraPiso());

        Usuario guardado = usuarioRepository.save(usuario);
        if (verificable) {
            verificacionCorreoService.enviar(guardado);
            verificacionCorreoService.avisarDelCambio(correoAnterior);
        }
        return respuesta(guardado);
    }

    private UsuarioResponseDTO respuesta(Usuario usuario) {
        UsuarioResponseDTO dto = usuarioMapper.usuarioToUsuarioResponseDTO(usuario);
        dto.setDemo(cuentasDemo.incluye(usuario));
        return dto;
    }

    private void comprobarNombreLibre(String nombre, long propia) {
        if (cuentasDemo.esReservado(nombre) || usuarioRepository.nombreOcupado(nombre, propia)) {
            throw new IllegalStateException("El nombre de usuario ya está en uso");
        }
    }

    private void comprobarCorreoLibre(String correo, long propia) {
        if (usuarioRepository.correoOcupado(correo, propia)) {
            throw new IllegalStateException("El correo electrónico ya está registrado");
        }
    }

    @Override
    public UsuarioResponseDTO buscarUsuarioPorId(Long id) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario con ID " + id + " no encontrado"));
        return respuesta(usuario);
    }

    @Override
    public UsuarioResponseDTO buscarUsuarioPorNombreUsuario(String nombreUsuario) {
        Usuario usuario = usuarioRepository.findByNombreUsuario(nombreUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        return respuesta(usuario);
    }

    @Override
    public PerfilPublicoDTO obtenerPerfilPublico(Long id) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        return toPublicProfile(usuario);
    }

    @Override
    public PerfilPublicoDTO buscarPerfilPublicoPorNombreUsuario(String nombreUsuario) {
        Usuario usuario = usuarioRepository.findByNombreUsuario(nombreUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        return toPublicProfile(usuario);
    }

    private PerfilPublicoDTO toPublicProfile(Usuario usuario) {
        // El nombre de quien pidió ser anónimo no sale del servidor: ocultarlo solo en la web lo dejaba a la vista
        // de cualquiera que mirase la respuesta.
        boolean anonimo = Boolean.TRUE.equals(usuario.getPrivacidadAnonimoPujas())
                || Boolean.FALSE.equals(usuario.getPrivacidadPerfilVisible());
        return new PerfilPublicoDTO(anonimo ? NombresDeUsuario.ANONIMO : usuario.getNombreUsuario(), anonimo);
    }

    @Override
    public String login(LoginDTO loginDTO) {
        String identificador = loginDTO.getIdentificador();
        // Con arroba es siempre un correo: si alguien se llamara como el correo de otra persona, no le quitaría el acceso.
        Optional<Usuario> usuarioOpt = identificador.contains("@")
                ? usuarioRepository.findByCorreoElectronico(identificador)
                : usuarioRepository.findByNombreUsuario(identificador);
        // Se compara siempre, aunque la cuenta no exista: si no, la respuesta más rápida lo revelaría.
        String hash = usuarioOpt.map(Usuario::getContrasena).orElse(hashDeRelleno);
        boolean coincide = passwordEncoder.matches(loginDTO.getContrasena(), hash);
        if (usuarioOpt.isEmpty() || !coincide) {
            throw new AuthenticationFailedException("Credenciales incorrectas");
        }
        return emitirToken(usuarioOpt.get());
    }

    @Override
    public String loginDemo() {
        return cuentasDemo.nombres().stream()
                .map(usuarioRepository::findByNombreUsuario)
                .flatMap(Optional::stream)
                .findFirst()
                .map(this::emitirToken)
                .orElseThrow(() -> new EntityNotFoundException("No hay ninguna cuenta de demostración disponible"));
    }

    private String emitirToken(Usuario usuario) {
        return jwtUtil.generateToken(usuario.getUsuarioID().toString(), "USER", usuario.getTokenVersion());
    }

    @Override
    @Transactional
    public String updatePassword(Long id, String currentPassword, String newPassword) {
        Usuario usuario = usuarioRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));

        cuentasDemo.impedirCambios(usuario);
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, usuario.getContrasena())) {
            throw new ContrasenaActualIncorrectaException("Contraseña actual incorrecta");
        }
        if (newPassword == null || newPassword.length() < 10 || newPassword.length() > 100) {
            throw new IllegalArgumentException("La nueva contraseña debe tener entre 10 y 100 caracteres");
        }

        usuario.setContrasena(passwordEncoder.encode(newPassword));
        // Cierra las sesiones abiertas en otros dispositivos; la actual recibe un token nuevo y sigue activa.
        usuario.invalidarSesiones();
        usuarioRepository.save(usuario);
        // Un enlace de recuperación pedido antes ya no debe servir para volver a cambiarla.
        tokenRecuperacionRepository.eliminarPorUsuario(id);
        return emitirToken(usuario);
    }

    @Override
    public PrivacidadDTO getPrivacidad(Long id) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        PrivacidadDTO dto = new PrivacidadDTO();
        dto.setPrivacidadAnonimoPujas(usuario.getPrivacidadAnonimoPujas());
        dto.setPrivacidadEstadisticas(usuario.getPrivacidadEstadisticas());
        dto.setPrivacidadPerfilVisible(usuario.getPrivacidadPerfilVisible());
        return dto;
    }

    @Override
    @Transactional
    public UsuarioResponseDTO actualizarPrivacidad(Long id, PrivacidadDTO dto) {
        Usuario usuario = usuarioRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        cuentasDemo.impedirCambios(usuario);
        usuario.setPrivacidadAnonimoPujas(dto.getPrivacidadAnonimoPujas());
        usuario.setPrivacidadEstadisticas(dto.getPrivacidadEstadisticas());
        usuario.setPrivacidadPerfilVisible(dto.getPrivacidadPerfilVisible());
        return respuesta(usuarioRepository.save(usuario));
    }

    @Override
    public StatsDTO getStats(Long usuarioId) {
        return new StatsDTO(
                pujaRepository.countParticipatedBidsByUsuarioId(usuarioId),
                pujaRepository.countWonBidsByUsuarioId(usuarioId),
                subastaRepository.countCreatedBidsByUsuarioId(usuarioId),
                pujaSorteoRepository.countParticipatedDrawsByUsuarioId(usuarioId),
                sorteoRepository.countWonDrawsByUsuarioId(usuarioId),
                0
        );
    }

    @Override
    public GanadosDTO getGanados(Long usuarioId) {
        return new GanadosDTO(subastaRepository.findIdsGanadasPor(usuarioId), sorteoRepository.findIdsGanadosPor(usuarioId));
    }

    @Override
    @Transactional
    public BigDecimal recargarSaldo(Long usuarioId, BigDecimal cantidad) {
        if (cantidad == null || cantidad.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("La cantidad debe ser mayor que cero");
        }
        if (cantidad.compareTo(MAX_RECARGA) > 0) {
            throw new IllegalArgumentException("La cantidad máxima por recarga es 10.000€");
        }

        // Con bloqueo de fila para no perder recargas frente a pujas u otras recargas simultáneas.
        Usuario usuario = usuarioRepository.findByIdForUpdate(usuarioId)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        BigDecimal saldo = usuario.getSaldo().add(cantidad);
        if (saldo.compareTo(MAX_SALDO) > 0) {
            throw new IllegalArgumentException("El saldo no puede superar 1.000.000 €");
        }
        usuario.setSaldo(saldo);
        usuarioRepository.save(usuario);
        return usuario.getSaldo();
    }

    /**
     * Elimina la cuenta anonimizándola: se borran los datos personales y se conserva la fila para no romper
     * las pujas, subastas y sorteos ya cerrados. No se permite mientras haya algo sin cerrar en lo que el
     * usuario participa, porque su resultado dependería de una persona que ya no existe.
     */
    @Override
    @Transactional
    public void eliminarCuenta(Long id, String contrasena) {
        Usuario usuario = usuarioRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));

        cuentasDemo.impedirCambios(usuario);
        if (contrasena == null || !passwordEncoder.matches(contrasena, usuario.getContrasena())) {
            throw new ContrasenaActualIncorrectaException("Contraseña incorrecta");
        }

        long pendientes = subastaRepository.countPendientesPorCreador(id, clock.instant())
                + subastaRepository.countPendientesConPujasDe(id)
                + sorteoRepository.countPendientesConParticipacionDe(id);
        if (pendientes > 0) {
            throw new IllegalStateException(
                    "No puedes eliminar la cuenta mientras tengas subastas o sorteos sin cerrar");
        }

        // El nombre y el correo son únicos y obligatorios. Los sustitutos llevan una parte aleatoria: si se pudieran
        // adivinar, bastaría con registrarlos antes para que esta persona no pudiera borrar su cuenta.
        String sufijo = id + "-" + UUID.randomUUID();
        // La contraseña pasa a un hash de un valor aleatorio que nadie conoce, así que no se puede entrar.
        usuario.setNombreUsuario("usuario-eliminado-" + sufijo);
        usuario.setCorreoElectronico("eliminado-" + sufijo + "@anonimo.invalid");
        usuario.setContrasena(passwordEncoder.encode(UUID.randomUUID().toString()));
        usuario.setSaldo(BigDecimal.ZERO);
        usuario.setPuntos(0);
        usuario.setPais("-");
        usuario.setCiudad("-");
        usuario.setCodigoPostal("-");
        usuario.setCalle("-");
        usuario.setNumeroPiso(0);
        usuario.setLetraPiso(null);
        usuario.setPrivacidadAnonimoPujas(true);
        usuario.setPrivacidadEstadisticas(false);
        usuario.setPrivacidadPerfilVisible(false);
        // El token vigente deja de servir: la cuenta anonimizada no puede seguir actuando.
        usuario.invalidarSesiones();
        usuarioRepository.save(usuario);

        tokenRecuperacionRepository.eliminarPorUsuario(id);
    }

    @Override
    @Transactional(readOnly = true)
    public ExportacionDatosDTO exportarDatos(Long id) {
        Usuario u = usuarioRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));

        ExportacionDatosDTO.Perfil perfil = new ExportacionDatosDTO.Perfil(
                u.getNombreUsuario(), u.getCorreoElectronico(), u.getPais(), u.getCiudad(),
                u.getCodigoPostal(), u.getCalle(), u.getNumeroPiso(), u.getLetraPiso(),
                u.getSaldo(), u.getPuntos(),
                Boolean.TRUE.equals(u.getPrivacidadAnonimoPujas()),
                Boolean.TRUE.equals(u.getPrivacidadEstadisticas()),
                Boolean.TRUE.equals(u.getPrivacidadPerfilVisible()));

        var pujas = pujaRepository.findByUsuarioIdOrdenadas(id).stream()
                .map(p -> new ExportacionDatosDTO.PujaExportada(
                        p.getPujaID(), p.getFecha(), p.getImporte(), p.isGanadora(),
                        p.getSubasta().getSubastaID(), p.getSubasta().getNombreArticulo()))
                .toList();

        var participaciones = pujaSorteoRepository.findByUsuarioIdOrdenadas(id).stream()
                .map(ps -> new ExportacionDatosDTO.ParticipacionSorteoExportada(
                        ps.getPujaID(), ps.getFecha(), ps.getPuntos(),
                        ps.getSorteo().getSorteoID(), ps.getSorteo().getNombreArticulo()))
                .toList();

        var subastas = subastaRepository.findByCreadorId(id).stream()
                .map(s -> new ExportacionDatosDTO.SubastaCreadaExportada(
                        s.getSubastaID(), s.getNombreArticulo(), s.getDescripcion(), s.getCategoria(),
                        s.getFechaInicial(), s.getFechaFinal(), s.getPrecioInicial(), s.getPrecioFinal(),
                        s.isSubastaNormal()))
                .toList();

        return new ExportacionDatosDTO(clock.instant(), perfil, pujas, participaciones, subastas);
    }
}

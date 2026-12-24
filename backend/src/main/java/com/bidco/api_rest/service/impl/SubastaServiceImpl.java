package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.dto.subasta.SubastaCreateDTO;
import com.bidco.api_rest.dto.subasta.SubastaResponseDTO;
import com.bidco.api_rest.dto.subasta.SubastaUpdateDTO;
import com.bidco.api_rest.dto.FiltroDTO;
import com.bidco.api_rest.mapper.PujaMapper;
import com.bidco.api_rest.mapper.SubastaMapper;
import com.bidco.api_rest.mapper.UsuarioMapper;
import com.bidco.api_rest.model.Puja;
import com.bidco.api_rest.model.Subasta;
import com.bidco.api_rest.exception.CorreoNoVerificadoException;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.exception.TooManyRequestsException;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.ComentarioRepository;
import com.bidco.api_rest.repository.PujaRepository;
import com.bidco.api_rest.repository.SubastaRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.service.contract.AvisoSubastaService;
import com.bidco.api_rest.service.contract.CloudinaryService;
import com.bidco.api_rest.service.contract.SubastaService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import com.bidco.api_rest.util.FechasCierre;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.text.Normalizer;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class SubastaServiceImpl implements SubastaService {

    /** Puntos que recibe quien crea una subasta; se devuelven si la retira. */
    private static final int PUNTOS_POR_CREAR = 50;
    /** Crear subastas da puntos: sin un tope y una duración mínima se podrían conseguir los que se quisiera. */
    static final int MAX_SUBASTAS_AL_DIA = 10;
    private static final Duration DURACION_MINIMA = Duration.ofHours(1);
    /** El saldo de las pujas queda retenido hasta el cierre: no puede quedar en un futuro lejano. */
    private static final Duration DURACION_MAXIMA = Duration.ofDays(90);

    private final SubastaRepository subastaRepository;
    private final SubastaMapper subastaMapper;
    private final UsuarioMapper usuarioMapper;
    private final UsuarioRepository usuarioRepository;
    private final PujaRepository pujaRepository;
    private final PujaMapper pujaMapper;
    private final CloudinaryService cloudinaryService;
    private final AvisoSubastaService avisos;
    private final ComentarioRepository comentarioRepository;
    private final Clock clock;
    private final RequestRateLimiter limitador;
    private final TransactionTemplate transaccion;

    public SubastaServiceImpl(SubastaRepository subastaRepository, SubastaMapper subastaMapper, UsuarioMapper usuarioMapper,
                UsuarioRepository usuarioRepository, PujaRepository pujaRepository, PujaMapper pujaMapper,
                CloudinaryService cloudinaryService, AvisoSubastaService avisos, ComentarioRepository comentarioRepository, Clock clock,
                PlatformTransactionManager gestorTransacciones, RequestRateLimiter limitador) {
        this.subastaRepository = subastaRepository;
        this.subastaMapper = subastaMapper;
        this.usuarioMapper = usuarioMapper;
        this.usuarioRepository = usuarioRepository;
        this.pujaRepository = pujaRepository;
        this.pujaMapper = pujaMapper;
        this.cloudinaryService = cloudinaryService;
        this.avisos = avisos;
        this.comentarioRepository = comentarioRepository;
        this.clock = clock;
        this.limitador = limitador;
        this.transaccion = new TransactionTemplate(gestorTransacciones);
    }

    /**
     * La imagen se sube fuera de la transacción: puede tardar segundos y, mientras tanto, no debe ocupar una
     * conexión a la base ni dejar desfasado el saldo del usuario. Después se guarda todo en una transacción corta.
     */
    @Override
    public SubastaResponseDTO crearSubasta(Long creadorId, SubastaCreateDTO subastaCreateDTO, MultipartFile imagen) {
        if (subastaCreateDTO == null) {
            throw new IllegalArgumentException("La subasta no puede ser nula");
        }
        if (imagen == null || imagen.isEmpty()) {
            throw new IllegalArgumentException("Añade una imagen del artículo");
        }
        Subasta subasta = prepararSubasta(subastaCreateDTO);

        Usuario creador = usuarioRepository.findById(creadorId)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        if (!creador.isCorreoVerificado()) {
            throw new CorreoNoVerificadoException();
        }
        if (limitador.tryAcquire("subastas:" + creadorId, MAX_SUBASTAS_AL_DIA, Duration.ofDays(1)) > 0) {
            throw new TooManyRequestsException("Has llegado al máximo de " + MAX_SUBASTAS_AL_DIA + " subastas al día");
        }
        subasta.setImagen(cloudinaryService.uploadFile(imagen));

        return transaccion.execute(estado -> {
            Usuario bloqueado = usuarioRepository.findByIdForUpdate(creadorId)
                    .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
            bloqueado.setPuntos(bloqueado.getPuntos() + PUNTOS_POR_CREAR);
            usuarioRepository.save(bloqueado);
            subasta.setCreador(bloqueado);
            subastaRepository.save(subasta);
            return subastaMapper.subastaToSubastaResponseDTO(subasta);
        });
    }

    /** Subasta nueva con los datos del cliente ya comprobados y los que decide el servidor. */
    private Subasta prepararSubasta(SubastaCreateDTO datos) {
        Instant fechaFinal = FechasCierre.parsear(datos.getFechaFinal(), clock.getZone());
        if (fechaFinal.isBefore(clock.instant().plus(DURACION_MINIMA))) {
            throw new IllegalArgumentException("La subasta debe durar al menos una hora");
        }
        if (fechaFinal.isAfter(clock.instant().plus(DURACION_MAXIMA))) {
            throw new IllegalArgumentException("La subasta no puede cerrar dentro de más de 90 días");
        }
        LocalDate hoy = LocalDate.now(clock);
        LocalDate inicio = datos.getFechaInicial() == null || datos.getFechaInicial().isBefore(hoy)
                ? hoy : datos.getFechaInicial();
        if (!inicio.atStartOfDay(clock.getZone()).toInstant().isBefore(fechaFinal)) {
            throw new IllegalArgumentException("La fecha de inicio debe ser anterior al cierre");
        }

        Subasta subasta = subastaMapper.subastaCreateDTOToSubasta(datos);
        subasta.setNombreArticulo(datos.getNombreArticulo().trim());
        subasta.setDescripcion(datos.getDescripcion().trim());
        subasta.setCategoria(normalizarCategoria(datos.getCategoria()));
        subasta.setPrecioFinal(subasta.getPrecioInicial());
        subasta.setFechaInicial(inicio);
        subasta.setFechaFinal(fechaFinal);
        return subasta;
    }

    @Override
    public SubastaResponseDTO buscarSubastaPorId(Long id) {
        Subasta subasta = subastaRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Subasta no encontrada"));

        return subastaMapper.subastaToSubastaResponseDTO(subasta);
    }

    @Override
    @Transactional
    public SubastaResponseDTO actualizarSubasta(Long id, Long usuarioId, SubastaUpdateDTO datos) {
        Subasta subasta = obtenerModificable(id, usuarioId);
        subasta.setNombreArticulo(datos.getNombreArticulo().trim());
        subasta.setDescripcion(datos.getDescripcion().trim());
        subasta.setCategoria(normalizarCategoria(datos.getCategoria()));
        subastaRepository.save(subasta);
        return subastaMapper.subastaToSubastaResponseDTO(subasta);
    }

    @Override
    @Transactional
    public void cancelarSubasta(Long id, Long usuarioId) {
        Subasta subasta = obtenerModificable(id, usuarioId);
        Usuario creador = usuarioRepository.findByIdForUpdate(usuarioId)
                .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado"));
        // Si ya ha gastado los puntos que le dio esta subasta no se puede deshacer: crear, gastar y cancelar los
        // repetiría sin fin.
        if (creador.getPuntos() < PUNTOS_POR_CREAR) {
            throw new IllegalStateException(
                    "Ya has usado los puntos que recibiste por crear esta subasta y no se puede cancelar");
        }
        quitarPuntosDeCreacion(creador);
        usuarioRepository.save(creador);
        comentarioRepository.eliminarPorSubasta(id);
        subastaRepository.delete(subasta);
    }

    @Override
    @Transactional
    public void retirarPorModeracion(Long id, String motivo) {
        if (motivo == null || motivo.isBlank()) {
            throw new IllegalArgumentException("Indica el motivo de la retirada");
        }
        Subasta subasta = subastaRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Subasta no encontrada"));
        if (subasta.getGanador() != null) {
            throw new IllegalStateException("La subasta ya se cerró con ganador y no se puede retirar");
        }

        List<Puja> retenidas = pujaRepository.findConSaldoRetenido(id);
        Usuario creador = subasta.getCreador();
        Set<Long> implicados = idsDePujadores(retenidas);
        if (creador != null) {
            implicados.add(creador.getUsuarioID());
        }
        Map<Long, Usuario> bloqueados = SaldoRetenido.bloquear(usuarioRepository, implicados);

        // Los avisos leen la subasta ahora y salen solo si la transacción se confirma.
        for (Puja puja : retenidas) {
            BigDecimal devuelto = SaldoRetenido.devolver(puja, bloqueados);
            avisos.subastaRetiradaAlPujador(bloqueados.get(puja.getPujador().getUsuarioID()), subasta, devuelto);
        }
        if (creador != null) {
            quitarPuntosDeCreacion(bloqueados.get(creador.getUsuarioID()));
            avisos.subastaRetiradaAlCreador(creador, subasta, motivo.trim());
        }
        usuarioRepository.saveAll(bloqueados.values());

        pujaRepository.eliminarPorSubasta(id);
        comentarioRepository.eliminarPorSubasta(id);
        subastaRepository.delete(subasta);
    }

    /** Crear la subasta dio 50 puntos: al retirarla se devuelven, para que no se pueda abusar de ello. */
    private static void quitarPuntosDeCreacion(Usuario creador) {
        creador.setPuntos(Math.max(0, creador.getPuntos() - PUNTOS_POR_CREAR));
    }

    /** El saldo que retenía la puja ganadora pasa a quien creó la subasta. */
    private static void cobrar(Subasta subasta, Puja ganadora, Map<Long, Usuario> bloqueados) {
        if (subasta.getCreador() != null) {
            Usuario vendedor = bloqueados.get(subasta.getCreador().getUsuarioID());
            vendedor.setSaldo(vendedor.getSaldo().add(ganadora.getImporteRetenido()));
        }
        ganadora.setImporteRetenido(BigDecimal.ZERO);
    }

    private static Set<Long> idsDePujadores(List<Puja> pujas) {
        Set<Long> ids = new HashSet<>();
        pujas.forEach(p -> ids.add(p.getPujador().getUsuarioID()));
        return ids;
    }

    /**
     * Devuelve la subasta bloqueada si el usuario es su creador y todavía se puede tocar. El bloqueo es el
     * mismo que usan las pujas, así que una puja simultánea no puede colarse entre la comprobación y el cambio.
     */
    private Subasta obtenerModificable(Long id, Long usuarioId) {
        Subasta subasta = subastaRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Subasta no encontrada"));
        if (subasta.getCreador() == null || !subasta.getCreador().getUsuarioID().equals(usuarioId)) {
            throw new ForbiddenException("Solo el creador puede modificar la subasta");
        }
        if (!clock.instant().isBefore(subasta.getFechaFinal())) {
            throw new IllegalStateException("La subasta ya cerró y no se puede modificar");
        }
        if (pujaRepository.haySubastaConPujas(id)) {
            throw new IllegalStateException("La subasta ya tiene pujas y no se puede modificar");
        }
        return subasta;
    }

    /** Las categorías se guardan en minúsculas y sin tildes («tecnologia», «moda»…). */
    static String normalizarCategoria(String categoria) {
        String sinTildes = Normalizer.normalize(categoria.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT);
    }

    @Override
    @Transactional
    public void asignarGanadorYActualizarPrecioFinal(Long id) {
        // Bloqueo de fila: dos peticiones simultáneas no pueden repartir los puntos dos veces.
        Subasta subasta = subastaRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("No se encontró la subasta con ID: " + id));

        // Operación idempotente: si ya tiene ganador no se vuelve a puntuar.
        if (subasta.getGanador() != null) {
            return;
        }

        if (clock.instant().isBefore(subasta.getFechaFinal())) {
            throw new IllegalStateException("La subasta todavía no ha finalizado");
        }

        Puja puja = pujaRepository.findTopBySubastaIdOrderByImporteDesc(id);

        // Subasta desierta: vencida sin pujas. Es un cierre válido sin ganador, no un error;
        // no hay nadie a quien puntuar y no se modifica nada.
        if (puja == null) {
            return;
        }

        List<Puja> retenidas = pujaRepository.findConSaldoRetenido(id);
        Long ganadorId = puja.getPujador().getUsuarioID();
        Set<Long> implicados = idsDePujadores(retenidas);
        implicados.add(ganadorId);
        if (subasta.getCreador() != null) {
            implicados.add(subasta.getCreador().getUsuarioID());
        }
        Map<Long, Usuario> bloqueados = SaldoRetenido.bloquear(usuarioRepository, implicados);

        // A ciegas también retienen saldo las pujas que no han ganado: se devuelve ahora.
        retenidas.stream()
                .filter(p -> p != puja)
                .forEach(p -> SaldoRetenido.devolver(p, bloqueados));
        cobrar(subasta, puja, bloqueados);

        Usuario ganador = bloqueados.get(ganadorId);
        ganador.setPuntos(ganador.getPuntos() + (subasta.isSubastaNormal() ? 100 : 200));
        puja.setGanadora(true);
        subasta.setGanador(ganadorId);
        // En subastas a ciegas el precio definitivo se publica ahora, al cerrarse.
        subasta.setPrecioFinal(puja.getImporte());

        subastaRepository.save(subasta);
        pujaRepository.save(puja);
        pujaRepository.saveAll(retenidas);
        usuarioRepository.saveAll(bloqueados.values());
        avisos.subastaGanada(ganador, subasta, puja.getImporte());
    }

    @Override
    public List<SubastaResponseDTO> buscarPorTipo(boolean normal) {
        List<Subasta> subastas = subastaRepository.findBySubastaNormalOrderByFechaInicialDesc(normal, Limit.of(FiltroDTO.TAMANO_MAXIMO));
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> listarSubastasPorCreador(Long id) {
        List<Subasta> subastas = subastaRepository.findByCreadorId(id);
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> buscarPorFiltroNormal(FiltroDTO filtro) {
        String[] queryCategorias = filtro.categoriasNormalizadas();
        List<Subasta> subastas = subastaRepository.findByFiltroNormal(filtro.getMinPrice(), filtro.getMaxPrice(), queryCategorias, filtro.sinCategorias(), filtro.getDateOrder(), filtro.paginacion());
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> buscarPorFiltroCiega(FiltroDTO filtro) {
        String[] queryCategorias = filtro.categoriasNormalizadas();
        List<Subasta> subastas = subastaRepository.findByFiltroCiega(filtro.getMinPrice(), filtro.getMaxPrice(), queryCategorias, filtro.sinCategorias(), filtro.getDateOrder(), filtro.paginacion());
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> buscarPorFiltroMisSubastas(FiltroDTO filtro, int id) {
        String[] queryCategorias = filtro.categoriasNormalizadas();
        List<Subasta> subastas = subastaRepository.findByFiltroMisSubastas(id, filtro.getMinPrice(), filtro.getMaxPrice(), queryCategorias, filtro.sinCategorias(), filtro.getDateOrder(), filtro.paginacion());
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> buscarPorFiltroMisPujas(FiltroDTO filtro, int id) {
        String[] queryCategorias = filtro.categoriasNormalizadas();
        List<Subasta> subastas = subastaRepository.findByFiltroMisPujas(id, filtro.getMinPrice(), filtro.getMaxPrice(), queryCategorias, filtro.sinCategorias(), filtro.getDateOrder(), filtro.paginacion());
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

    @Override
    public List<SubastaResponseDTO> buscarPorFiltroYNombre(FiltroDTO filtro, String searchTerm) {
        String[] queryCategorias = filtro.categoriasNormalizadas();
        List<Subasta> subastas = subastaRepository.findByFiltroNombre(searchTerm, filtro.getMinPrice(), filtro.getMaxPrice(), queryCategorias, filtro.sinCategorias(), filtro.getDateOrder(), filtro.paginacion());
        return subastas.stream()
                .map(subastaMapper::subastaToSubastaResponseDTO)
                .toList();
    }

}

package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.config.RequestRateLimiter;
import com.bidco.api_rest.dto.subasta.SubastaCreateDTO;
import com.bidco.api_rest.dto.subasta.SubastaUpdateDTO;
import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.exception.TooManyRequestsException;
import com.bidco.api_rest.mapper.PujaMapper;
import com.bidco.api_rest.mapper.SubastaMapper;
import com.bidco.api_rest.mapper.UsuarioMapper;
import com.bidco.api_rest.model.Puja;
import com.bidco.api_rest.model.Subasta;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.ComentarioRepository;
import com.bidco.api_rest.repository.PujaRepository;
import com.bidco.api_rest.repository.SubastaRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.service.contract.AvisoSubastaService;
import com.bidco.api_rest.service.contract.CloudinaryService;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SubastaServiceImplModificacionTest {

    private static final Long ID = 7L;
    private static final Long CREADOR = 3L;

    private SubastaRepository subastaRepository;
    private PujaRepository pujaRepository;
    private UsuarioRepository usuarioRepository;
    private ComentarioRepository comentarioRepository;
    private AvisoSubastaService avisos;
    private SubastaMapper subastaMapper;
    private SubastaServiceImpl servicio;
    private Subasta subasta;
    private Usuario creador;

    @BeforeEach
    void preparar() {
        subastaRepository = mock(SubastaRepository.class);
        pujaRepository = mock(PujaRepository.class);
        usuarioRepository = mock(UsuarioRepository.class);
        comentarioRepository = mock(ComentarioRepository.class);
        avisos = mock(AvisoSubastaService.class);
        subastaMapper = mock(SubastaMapper.class);
        Clock reloj = Clock.fixed(Instant.parse("2026-11-10T10:00:00Z"), ZoneId.of("Europe/Madrid"));
        servicio = new SubastaServiceImpl(subastaRepository, subastaMapper, mock(UsuarioMapper.class),
                usuarioRepository, pujaRepository, mock(PujaMapper.class), mock(CloudinaryService.class),
                avisos, comentarioRepository, reloj, mock(PlatformTransactionManager.class), new RequestRateLimiter(reloj));

        creador = new Usuario();
        creador.setUsuarioID(CREADOR);
        creador.setPuntos(120);
        subasta = new Subasta();
        subasta.setSubastaID(ID);
        subasta.setCreador(creador);
        subasta.setFechaFinal(Instant.parse("2026-11-20T10:00:00Z"));
        when(subastaRepository.findByIdForUpdate(ID)).thenReturn(Optional.of(subasta));
        when(usuarioRepository.findByIdForUpdate(CREADOR)).thenReturn(Optional.of(creador));
    }

    private static SubastaUpdateDTO datos() {
        SubastaUpdateDTO dto = new SubastaUpdateDTO();
        dto.setNombreArticulo("  Reloj de bolsillo ");
        dto.setDescripcion(" Funciona bien ");
        dto.setCategoria(" Tecnología ");
        return dto;
    }

    @Test
    void elCreadorEditaYLaCategoriaSeNormaliza() {
        servicio.actualizarSubasta(ID, CREADOR, datos());

        assertEquals("Reloj de bolsillo", subasta.getNombreArticulo());
        assertEquals("Funciona bien", subasta.getDescripcion());
        assertEquals("tecnologia", subasta.getCategoria());
        verify(subastaRepository).save(subasta);
    }

    @Test
    void otroUsuarioNoPuedeEditarNiCancelar() {
        assertThrows(ForbiddenException.class, () -> servicio.actualizarSubasta(ID, 99L, datos()));
        assertThrows(ForbiddenException.class, () -> servicio.cancelarSubasta(ID, 99L));
        verify(subastaRepository, never()).delete(any());
    }

    @Test
    void conPujasNoSePuedeEditarNiCancelar() {
        when(pujaRepository.haySubastaConPujas(ID)).thenReturn(true);

        assertThrows(IllegalStateException.class, () -> servicio.actualizarSubasta(ID, CREADOR, datos()));
        assertThrows(IllegalStateException.class, () -> servicio.cancelarSubasta(ID, CREADOR));
        verify(subastaRepository, never()).delete(any());
    }

    @Test
    void unaSubastaCerradaNoSePuedeTocar() {
        subasta.setFechaFinal(Instant.parse("2026-11-10T10:00:00Z"));

        assertThrows(IllegalStateException.class, () -> servicio.cancelarSubasta(ID, CREADOR));
        assertThrows(IllegalStateException.class, () -> servicio.actualizarSubasta(ID, CREADOR, datos()));
    }

    @Test
    void unaSubastaInexistenteDaNoEncontrada() {
        when(subastaRepository.findByIdForUpdate(ID)).thenReturn(Optional.empty());

        assertThrows(EntityNotFoundException.class, () -> servicio.cancelarSubasta(ID, CREADOR));
    }

    @Test
    void cancelarBorraLaSubastaSusComentariosYDevuelveLosPuntos() {
        servicio.cancelarSubasta(ID, CREADOR);

        verify(comentarioRepository).eliminarPorSubasta(ID);
        verify(subastaRepository).delete(subasta);
        assertEquals(70, creador.getPuntos());
        verify(usuarioRepository).save(creador);
    }

    @Test
    void siYaSeHanGastadoLosPuntosNoSePuedeCancelarPeroSiRetirar() {
        creador.setPuntos(20);

        assertThrows(IllegalStateException.class, () -> servicio.cancelarSubasta(ID, CREADOR));
        assertEquals(20, creador.getPuntos());
        verify(subastaRepository, never()).delete(any());

        servicio.retirarPorModeracion(ID, "Motivo");
        assertEquals(0, creador.getPuntos());
    }

    // ---- Creación ----

    private static final MockMultipartFile IMAGEN = new MockMultipartFile("imagen", "a.png", "image/png", new byte[]{1});

    private static SubastaCreateDTO nueva(String fechaFinal) {
        SubastaCreateDTO dto = new SubastaCreateDTO();
        dto.setNombreArticulo("Reloj");
        dto.setDescripcion("Funciona");
        dto.setCategoria("moda");
        dto.setPrecioInicial(BigDecimal.TEN);
        dto.setFechaFinal(fechaFinal);
        return dto;
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026-11-09", "2026-11-10T11:59", "2027-02-09", "9999-12-31"})
    void unaSubastaNoPuedeDurarMenosDeUnaHoraNiMasDeNoventaDias(String fechaFinal) {
        assertThrows(IllegalArgumentException.class, () -> servicio.crearSubasta(CREADOR, nueva(fechaFinal), IMAGEN));
        verify(usuarioRepository, never()).findById(any());
    }

    @Test
    void unaSubastaNecesitaUnaImagenConContenido() {
        MockMultipartFile vacia = new MockMultipartFile("imagen", "a.png", "image/png", new byte[0]);

        assertThrows(IllegalArgumentException.class, () -> servicio.crearSubasta(CREADOR, nueva("2026-11-20"), vacia));
        assertThrows(IllegalArgumentException.class, () -> servicio.crearSubasta(CREADOR, nueva("2026-11-20"), null));
        verify(subastaRepository, never()).save(any());
    }

    @Test
    void cadaCuentaTieneUnMaximoDeSubastasAlDia() {
        when(subastaMapper.subastaCreateDTOToSubasta(any())).thenAnswer(invocacion -> new Subasta());
        when(usuarioRepository.findById(CREADOR)).thenReturn(Optional.of(creador));
        for (int i = 0; i < SubastaServiceImpl.MAX_SUBASTAS_AL_DIA; i++) {
            servicio.crearSubasta(CREADOR, nueva("2026-11-20"), IMAGEN);
        }

        assertThrows(TooManyRequestsException.class, () -> servicio.crearSubasta(CREADOR, nueva("2026-11-20"), IMAGEN));
        assertEquals(120 + 50 * SubastaServiceImpl.MAX_SUBASTAS_AL_DIA, creador.getPuntos());
    }

    // ---- Moderación ----

    private Usuario lider(long id, String saldo, String importe) {
        Usuario pujador = new Usuario();
        pujador.setUsuarioID(id);
        pujador.setSaldo(new BigDecimal(saldo));
        Puja puja = new Puja();
        puja.setPujador(pujador);
        puja.setImporte(new BigDecimal(importe));
        puja.setImporteRetenido(new BigDecimal(importe));
        when(pujaRepository.findConSaldoRetenido(ID)).thenReturn(List.of(puja));
        when(usuarioRepository.findByIdForUpdate(id)).thenReturn(Optional.of(pujador));
        return pujador;
    }

    @Test
    void retirarPorModeracionDevuelveElSaldoAlLiderBorraTodoYAvisa() {
        Usuario pujador = lider(8L, "5", "40");

        servicio.retirarPorModeracion(ID, " Contenido no permitido ");

        assertEquals(new BigDecimal("45"), pujador.getSaldo());
        assertEquals(70, creador.getPuntos());
        verify(avisos).subastaRetiradaAlCreador(creador, subasta, "Contenido no permitido");
        verify(avisos).subastaRetiradaAlPujador(pujador, subasta, new BigDecimal("40"));
        verify(pujaRepository).eliminarPorSubasta(ID);
        verify(comentarioRepository).eliminarPorSubasta(ID);
        verify(subastaRepository).delete(subasta);
    }

    @Test
    void retirarPorModeracionSinPujasNoTocaSaldosNiAvisaAPujadores() {
        servicio.retirarPorModeracion(ID, "Motivo");

        verify(avisos, never()).subastaRetiradaAlPujador(any(), any(), any());
        verify(subastaRepository).delete(subasta);
    }

    @Test
    void sePuedeRetirarUnaSubastaConPujasAunqueNoSeaDelUsuario() {
        when(pujaRepository.haySubastaConPujas(ID)).thenReturn(true);

        servicio.retirarPorModeracion(ID, "Motivo");

        verify(subastaRepository).delete(subasta);
    }

    @Test
    void unaSubastaConGanadorNoSePuedeRetirar() {
        subasta.setGanador(8L);

        assertThrows(IllegalStateException.class, () -> servicio.retirarPorModeracion(ID, "Motivo"));
        verify(subastaRepository, never()).delete(any());
    }

    @Test
    void retirarPorModeracionExigeMotivo() {
        assertThrows(IllegalArgumentException.class, () -> servicio.retirarPorModeracion(ID, "  "));
        assertThrows(IllegalArgumentException.class, () -> servicio.retirarPorModeracion(ID, null));
        verify(subastaRepository, never()).delete(any());
    }
}

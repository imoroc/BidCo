package com.bidco.api_rest.integracion;

import com.bidco.api_rest.dto.puja.PujaCreateDTO;
import com.bidco.api_rest.dto.subasta.SubastaCreateDTO;
import com.bidco.api_rest.model.Subasta;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.SubastaRepository;
import com.bidco.api_rest.repository.UsuarioRepository;
import com.bidco.api_rest.service.contract.CloudinaryService;
import com.bidco.api_rest.service.contract.PujaService;
import com.bidco.api_rest.service.contract.SubastaService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * Reglas de saldo de las subastas con la aplicación completa y un PostgreSQL real: los bloqueos y las
 * transacciones no se pueden comprobar con repositorios simulados. Necesita Docker.
 */
@SpringBootTest(properties = {"spring.jpa.hibernate.ddl-auto=validate", "app.cierre.retraso-inicial-ms=3600000",
        "cloudinary.api_key=prueba", "cloudinary.api_secret=prueba"})
class SubastasIntegracionTest {

    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("jwt.secret", () -> UUID.randomUUID().toString() + UUID.randomUUID());
    }

    @MockitoBean
    private CloudinaryService cloudinary;
    @Autowired
    private SubastaService subastas;
    @Autowired
    private PujaService pujas;
    @Autowired
    private UsuarioRepository usuarios;
    @Autowired
    private SubastaRepository subastaRepository;

    @BeforeEach
    void preparar() {
        when(cloudinary.uploadFile(any())).thenReturn("https://res.cloudinary.com/demo/foto.png");
    }

    private Long usuario(String saldo) {
        String nombre = "u" + UUID.randomUUID();
        return usuarios.save(new Usuario(null, nombre, nombre + "@example.com", "hash", new BigDecimal(saldo), 10,
                "España", "Valladolid", "47001", "Mayor", 1, "")).getUsuarioID();
    }

    private static SubastaCreateDTO datos(boolean normal) {
        SubastaCreateDTO dto = new SubastaCreateDTO();
        dto.setNombreArticulo("Reloj");
        dto.setDescripcion("Funciona");
        dto.setCategoria("Tecnología");
        dto.setPrecioInicial(new BigDecimal("10"));
        dto.setSubastaNormal(normal);
        dto.setFechaFinal(Instant.now().plusSeconds(86_400).toString());
        return dto;
    }

    private Long subasta(Long creador, boolean normal) {
        MockMultipartFile imagen = new MockMultipartFile("imagen", "foto.png", "image/png", new byte[]{1});
        return subastas.crearSubasta(creador, datos(normal), imagen).getSubastaID();
    }

    private void pujar(Long subasta, Long pujador, String importe) {
        pujas.crearPuja(new PujaCreateDTO(new BigDecimal(importe), null, subasta, pujador));
    }

    private void assertSaldo(String esperado, Long usuario) {
        assertEquals(new BigDecimal(esperado), usuarios.findById(usuario).orElseThrow().getSaldo());
    }

    @Test
    void pujarMientrasSeSubeLaImagenDeOtraSubastaNoDevuelveElSaldo() {
        Long ajena = subasta(usuario("0"), true);
        Long usuario = usuario("1000");
        when(cloudinary.uploadFile(any())).thenAnswer(invocacion -> {
            CompletableFuture.runAsync(() -> pujar(ajena, usuario, "900")).get(20, TimeUnit.SECONDS);
            return "https://res.cloudinary.com/demo/otra.png";
        });

        subasta(usuario, true);

        assertSaldo("100.00", usuario);
        assertEquals(60, usuarios.findById(usuario).orElseThrow().getPuntos());
    }

    @Test
    void laSubastaNuevaNaceSinGanadorYConLosDatosDelServidor() {
        Long creador = usuario("0");

        Subasta nueva = subastaRepository.findById(subasta(creador, true)).orElseThrow();

        assertEquals(creador, nueva.getCreador().getUsuarioID());
        assertEquals("tecnologia", nueva.getCategoria());
        assertEquals(new BigDecimal("10.00"), nueva.getPrecioFinal());
        assertEquals(null, nueva.getGanador());
    }

    /** Dos subastas a la vez: a una le superan la puja (devolución) mientras en la otra puja de nuevo. */
    @Test
    void lasDevolucionesSimultaneasNoPierdenSaldo() throws Exception {
        Long lider = usuario("1000");
        Long rival = usuario("100000");
        for (int i = 0; i < 10; i++) {
            Long vendedor = usuario("0");
            Long primera = subasta(vendedor, true);
            Long segunda = subasta(vendedor, true);
            pujar(primera, lider, "100");
            CompletableFuture<Void> devolucion = CompletableFuture.runAsync(() -> pujar(primera, rival, "200"));
            CompletableFuture<Void> otraPuja = CompletableFuture.runAsync(() -> pujar(segunda, lider, "50"));
            CompletableFuture.allOf(devolucion, otraPuja).get(20, TimeUnit.SECONDS);
        }

        // Quedan retenidas solo las diez pujas de 50.
        assertSaldo("500.00", lider);
    }

    private void cerrar(Long id) {
        Subasta subasta = subastaRepository.findById(id).orElseThrow();
        subasta.setFechaFinal(Instant.now().minusSeconds(1));
        subastaRepository.save(subasta);
        subastas.asignarGanadorYActualizarPrecioFinal(id);
    }

    @Test
    void enUnaSubastaACiegasTodosRetienenHastaElCierreYSoloPagaQuienGana() {
        Long id = subasta(usuario("0"), false);
        Long ana = usuario("500");
        Long luis = usuario("500");
        pujar(id, ana, "300");
        pujar(id, luis, "200");
        pujar(id, luis, "250");
        assertSaldo("200.00", ana);
        assertSaldo("250.00", luis);

        cerrar(id);

        assertSaldo("200.00", ana);
        assertSaldo("500.00", luis);
        assertEquals(ana, subastaRepository.findById(id).orElseThrow().getGanador());
    }

    @Test
    void retirarUnaSubastaACiegasDevuelveElSaldoATodos() {
        Long id = subasta(usuario("0"), false);
        Long ana = usuario("500");
        Long luis = usuario("500");
        pujar(id, ana, "300");
        pujar(id, luis, "200");

        subastas.retirarPorModeracion(id, "Prueba");

        assertSaldo("500.00", ana);
        assertSaldo("500.00", luis);
    }

    @Test
    void quienVendeCobraElImporteGanadorUnaSolaVez() {
        Long vendedor = usuario("10");
        Long id = subasta(vendedor, true);
        Long ana = usuario("500");
        pujar(id, ana, "300");

        cerrar(id);
        subastas.asignarGanadorYActualizarPrecioFinal(id);

        assertSaldo("310.00", vendedor);
        assertSaldo("200.00", ana);
    }
}

package com.bidco.api_rest.exception;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Los errores de la petición devuelven un 4xx, no un 500. */
class GlobalExceptionHandlerTest {

    @RestController
    static class ControladorDePrueba {

        @GetMapping("/prueba/{id}")
        public Long porId(@PathVariable Long id) {
            return id;
        }

        @GetMapping("/parametro")
        public String conParametro(@RequestParam String nombre) {
            return nombre;
        }

        @PostMapping("/cuerpo")
        public int conCuerpo(@RequestBody Map<String, Object> cuerpo) {
            return cuerpo.size();
        }

        @GetMapping("/grande")
        public void grande() {
            throw new MaxUploadSizeExceededException(10);
        }

        @GetMapping("/regla")
        public void regla() {
            throw new IllegalArgumentException("La puja es baja");
        }

        @GetMapping("/ajena")
        public void ajena() {
            java.util.UUID.fromString("no-es-un-uuid-valido-de-verdad-porque-es-largo");
        }

        @GetMapping("/filtro")
        public int filtro(com.bidco.api_rest.dto.FiltroDTO filtro) {
            return filtro.getMinPrice();
        }

        @GetMapping("/fallo")
        public void fallo() {
            throw new UnsupportedOperationException("detalle interno");
        }
    }

    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new ControladorDePrueba())
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();

    @Test
    void unIdentificadorQueNoEsNumeroDevuelve400() throws Exception {
        mvc.perform(get("/prueba/abc")).andExpect(status().isBadRequest());
    }

    @Test
    void unCuerpoMalFormadoDevuelve400() throws Exception {
        mvc.perform(post("/cuerpo").contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("La petición no tiene un formato válido."));
    }

    @Test
    void unParametroQueFaltaDevuelve400() throws Exception {
        mvc.perform(get("/parametro")).andExpect(status().isBadRequest());
    }

    @Test
    void unMetodoNoPermitidoDevuelve405() throws Exception {
        mvc.perform(delete("/prueba/1")).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void unArchivoDemasiadoGrandeDevuelve413() throws Exception {
        mvc.perform(get("/grande")).andExpect(status().is(413));
    }

    @Test
    void soloSaleElTextoDeLosErroresPropios() throws Exception {
        mvc.perform(get("/regla"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("La puja es baja"));
        mvc.perform(get("/ajena"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("La petición no es válida."));
    }

    @Test
    void unFiltroMalEscritoNoRevelaLosTiposInternos() throws Exception {
        mvc.perform(get("/filtro").param("minPrice", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.minPrice").value("Valor no válido"));
    }

    @Test
    void unFalloInesperadoSigueSiendo500SinDetalles() throws Exception {
        mvc.perform(get("/fallo"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("Ha ocurrido un error inesperado."));
    }
}

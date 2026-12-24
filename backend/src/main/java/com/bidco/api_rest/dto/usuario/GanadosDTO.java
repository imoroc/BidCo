package com.bidco.api_rest.dto.usuario;

import java.util.List;

/** Identificadores de las subastas y los sorteos que ha ganado una persona; solo los ve ella. */
public record GanadosDTO(List<Long> subastas, List<Long> sorteos) {
}

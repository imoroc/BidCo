package com.bidco.api_rest.mapper;

import com.bidco.api_rest.model.Subasta;
import com.bidco.api_rest.dto.subasta.SubastaCreateDTO;
import com.bidco.api_rest.dto.subasta.SubastaResponseDTO;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;


@Mapper(componentModel = "spring")
public interface SubastaMapper {
    
    // Mapear Subasta a SubastaResponseDTO
    @Mapping(source = "subastaID", target = "subastaID")
    @Mapping(source = "fechaInicial", target = "fechaInicial")
    @Mapping(source = "fechaFinal", target = "fechaFinal")
    @Mapping(source = "precioInicial", target = "precioInicial")
    @Mapping(source = "precioFinal", target = "precioFinal")
    @Mapping(source = "subastaNormal", target = "subastaNormal")
    @Mapping(source = "nombreArticulo", target = "nombreArticulo")
    @Mapping(source = "descripcion", target = "descripcion")
    @Mapping(source = "creador.usuarioID", target = "creadorId")
    @Mapping(source = "imagen", target = "imagen")
    @Mapping(source = "categoria", target = "categoria")
    @Mapping(target = "tieneGanador", expression = "java(subasta.getGanador() != null)")
    SubastaResponseDTO subastaToSubastaResponseDTO(Subasta subasta);

    // Los campos que no decide el cliente los rellena el servicio.
    @Mapping(target = "subastaID", ignore = true)
    @Mapping(target = "creador", ignore = true)
    @Mapping(target = "ganador", ignore = true)
    @Mapping(target = "precioFinal", ignore = true)
    @Mapping(target = "imagen", ignore = true)
    @Mapping(target = "fechaFinal", ignore = true)
    Subasta subastaCreateDTOToSubasta(SubastaCreateDTO subastaCreateDTO);

}

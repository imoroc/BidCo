package com.bidco.api_rest.service.contract;

import com.bidco.api_rest.dto.trabajador.LoginTrabajadorDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorCreateDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorResponseDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorUpdateDTO;

public interface TrabajadorService {

    TrabajadorResponseDTO registrarTrabajador(TrabajadorCreateDTO trabajadorCreateDTO);
    TrabajadorResponseDTO actualizarTrabajador(Long solicitanteId, TrabajadorUpdateDTO datos);
    /** Devuelve los datos de una cuenta solo a su titular. */
    TrabajadorResponseDTO buscarTrabajadorPorId(Long id, Long solicitanteId);
    String login(LoginTrabajadorDTO loginDTO);
}

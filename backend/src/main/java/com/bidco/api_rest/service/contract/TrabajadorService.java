package com.bidco.api_rest.service.contract;

import com.bidco.api_rest.dto.trabajador.LoginTrabajadorDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorCreateDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorResponseDTO;
import com.bidco.api_rest.dto.trabajador.TrabajadorUpdateDTO;

public interface TrabajadorService {

    TrabajadorResponseDTO registrarTrabajador(TrabajadorCreateDTO trabajadorCreateDTO);
    TrabajadorResponseDTO actualizarTrabajador(Long solicitanteId, TrabajadorUpdateDTO datos);
    /** Datos de una cuenta. El correo solo lo recibe su titular; los demás ven el nombre que firma las valoraciones. */
    TrabajadorResponseDTO buscarTrabajadorPorId(Long id, Long solicitanteId);
    String login(LoginTrabajadorDTO loginDTO);
}

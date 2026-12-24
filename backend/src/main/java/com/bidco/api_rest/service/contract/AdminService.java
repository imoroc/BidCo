package com.bidco.api_rest.service.contract;

import com.bidco.api_rest.dto.admin.AdminLoginDTO;
import com.bidco.api_rest.dto.admin.SorteoCreateDTO;

import com.bidco.api_rest.model.Trabajador;
import jakarta.servlet.http.HttpSession;

public interface AdminService {
    /** Comprueba las credenciales de una cuenta de administración. Las de experto se rechazan como si no existieran. */
    Trabajador login(AdminLoginDTO dto);

    void createSorteo(SorteoCreateDTO dto, HttpSession session);

    /** Retira una subasta por moderación. Solo las cuentas de administración, no las de experto. */
    void retirarSubasta(Long subastaId, String motivo, HttpSession session);
}
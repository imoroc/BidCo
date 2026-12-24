package com.bidco.api_rest.service.impl;

import com.bidco.api_rest.model.Puja;
import com.bidco.api_rest.model.Usuario;
import com.bidco.api_rest.repository.UsuarioRepository;
import jakarta.persistence.EntityNotFoundException;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeSet;

/** Operaciones comunes sobre el saldo que retienen las pujas. */
final class SaldoRetenido {

    private SaldoRetenido() {
    }

    /** Bloquea a los usuarios en orden de id, para evitar interbloqueos entre subastas. */
    static Map<Long, Usuario> bloquear(UsuarioRepository usuarios, Collection<Long> ids) {
        Map<Long, Usuario> bloqueados = new HashMap<>();
        for (Long id : new TreeSet<>(ids)) {
            bloqueados.put(id, usuarios.findByIdForUpdate(id)
                    .orElseThrow(() -> new EntityNotFoundException("Usuario no encontrado")));
        }
        return bloqueados;
    }

    /** Devuelve a su pujador lo que retiene la puja. El usuario debe estar entre los bloqueados. */
    static BigDecimal devolver(Puja puja, Map<Long, Usuario> bloqueados) {
        BigDecimal retenido = puja.getImporteRetenido();
        Usuario pujador = bloqueados.get(puja.getPujador().getUsuarioID());
        pujador.setSaldo(pujador.getSaldo().add(retenido));
        puja.setImporteRetenido(BigDecimal.ZERO);
        return retenido;
    }
}

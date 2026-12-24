package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Usuario;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

import java.util.Optional;

/**
 * Una consulta con bloqueo no basta: si el usuario ya estaba cargado en la transacción (por ejemplo, como
 * pujador de otra puja), JPA devuelve esa copia con el saldo anterior al bloqueo y al guardarla se perdería
 * lo que otra transacción hubiera cambiado. {@code refresh} bloquea la fila y la vuelve a leer.
 */
public class BloqueoUsuarioImpl implements BloqueoUsuario {

    @PersistenceContext
    private EntityManager em;

    @Override
    public Optional<Usuario> findByIdForUpdate(Long id) {
        Usuario usuario = em.find(Usuario.class, id);
        if (usuario == null) {
            return Optional.empty();
        }
        // Los cambios pendientes de esta misma transacción se guardan antes para que refresh no los descarte.
        em.flush();
        em.refresh(usuario, LockModeType.PESSIMISTIC_WRITE);
        return Optional.of(usuario);
    }
}

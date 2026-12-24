package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Usuario;

import java.util.Optional;

/** Lectura de un usuario con bloqueo de fila, siempre con los datos vigentes en la base. */
public interface BloqueoUsuario {

    Optional<Usuario> findByIdForUpdate(Long id);
}

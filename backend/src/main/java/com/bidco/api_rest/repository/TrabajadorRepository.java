package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Trabajador;
import com.bidco.api_rest.model.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface TrabajadorRepository extends JpaRepository<Trabajador, Long> {

    @Query(value = "SELECT U FROM Trabajador U WHERE U.nombreUsuario = :nombreUsuario")
    Optional<Trabajador> findByNombreUsuario(String nombreUsuario);

    @Query(value = "SELECT U FROM Trabajador U WHERE U.correoElectronico = :correo")
    Optional<Trabajador> findByCorreoElectronico(String correo);

    /**
     * Versión de sesión vigente de una cuenta con ese rol; vacío si no existe o si ha cambiado de rol, de modo que
     * un token o una sesión antiguos no conservan permisos que la cuenta ya no tiene.
     */
    @Query("SELECT t.tokenVersion FROM Trabajador t WHERE t.trabajadorID = :id AND t.experto = :experto")
    Optional<Integer> findTokenVersion(@Param("id") Long id, @Param("experto") boolean experto);
}

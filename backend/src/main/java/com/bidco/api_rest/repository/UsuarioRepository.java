package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UsuarioRepository extends JpaRepository<Usuario, Long>, BloqueoUsuario {

    /** Versión de sesión vigente de una cuenta; vacío si la cuenta no existe. */
    @Query("SELECT u.tokenVersion FROM Usuario u WHERE u.usuarioID = :id")
    Optional<Integer> findTokenVersionById(@Param("id") Long id);

    @Query(value = "SELECT * FROM usuario U WHERE U.nombre_usuario = ?1", nativeQuery = true)
    Optional<Usuario> findByNombreUsuario(String nombreUsuario);

    Optional<Usuario> findByCorreoElectronico(String correoElectronico);
}

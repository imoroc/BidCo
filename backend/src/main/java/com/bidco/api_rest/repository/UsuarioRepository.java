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

    /** Si otra cuenta usa ya ese nombre, sin distinguir mayúsculas; {@code propia} es la cuenta que lo pide, o 0. */
    @Query("SELECT COUNT(u) > 0 FROM Usuario u WHERE LOWER(u.nombreUsuario) = LOWER(:nombre) AND u.usuarioID <> :propia")
    boolean nombreOcupado(@Param("nombre") String nombre, @Param("propia") long propia);

    @Query("SELECT COUNT(u) > 0 FROM Usuario u WHERE LOWER(u.correoElectronico) = LOWER(:correo) AND u.usuarioID <> :propia")
    boolean correoOcupado(@Param("correo") String correo, @Param("propia") long propia);

    Optional<Usuario> findByCorreoElectronico(String correoElectronico);
}

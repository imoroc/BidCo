package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Sorteo;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface SorteoRepository extends JpaRepository<Sorteo, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Sorteo s WHERE s.sorteoID = :id")
    Optional<Sorteo> findByIdForUpdate(@Param("id") Long id);

    List<Sorteo> findAllByOrderByFechaInicioDesc(Limit limite);

    /** Sorteos ya vencidos con participaciones y todavía sin ganador asignado. */
    @Query("SELECT s.sorteoID FROM Sorteo s WHERE s.fechaFin <= :ahora AND s.ganador IS NULL "
            + "AND EXISTS (SELECT 1 FROM PujaSorteo p WHERE p.sorteo = s) ORDER BY s.fechaFin ASC")
    List<Long> findIdsVencidosConParticipacionesSinGanador(@Param("ahora") Instant ahora);

    @Query("SELECT COUNT(s) FROM Sorteo s WHERE s.ganador = :usuarioID")
    int countWonDrawsByUsuarioId(Long usuarioID);

    @Query("SELECT s FROM Sorteo s WHERE s.puntosNecesarios >= :minPrice AND s.puntosNecesarios <= :maxPrice AND (:todasCategorias = TRUE OR LOWER(s.categoria) IN :categorias) ORDER BY CASE WHEN :dateOrder = 'asc' THEN s.fechaFin END ASC, CASE WHEN :dateOrder = 'desc' THEN s.fechaFin END DESC, s.fechaInicio DESC, s.sorteoID DESC")
    List<Sorteo> findByFiltro(int minPrice, int maxPrice, String[] categorias, boolean todasCategorias, String dateOrder, Pageable pageable);

    @Query("SELECT s.sorteoID FROM Sorteo s WHERE s.ganador = :usuarioID ORDER BY s.sorteoID")
    List<Long> findIdsGanadosPor(@Param("usuarioID") Long usuarioID);

    // Sorteos sin cerrar en los que el usuario ha participado.
    @Query("SELECT COUNT(DISTINCT s) FROM Sorteo s JOIN s.pujasSorteos p WHERE p.pujador.usuarioID = :usuarioID "
            + "AND s.ganador IS NULL")
    long countPendientesConParticipacionDe(@Param("usuarioID") Long usuarioID);
}

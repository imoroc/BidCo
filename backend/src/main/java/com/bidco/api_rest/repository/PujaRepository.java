package com.bidco.api_rest.repository;

import com.bidco.api_rest.model.Puja;
import com.bidco.api_rest.model.Subasta;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface PujaRepository extends JpaRepository<Puja, Long> {
    @Query("SELECT COUNT(p) FROM Puja p WHERE p.pujador.usuarioID = :usuarioID")
    int countParticipatedBidsByUsuarioId(Long usuarioID);
    
    @Query("SELECT COUNT(p) FROM Puja p WHERE p.pujador.usuarioID = :usuarioID AND p.ganadora = true")
    int countWonBidsByUsuarioId(Long usuarioID);

    @Query("SELECT COUNT(p) > 0 FROM Puja p WHERE p.subasta.subastaID = :subastaId")
    boolean haySubastaConPujas(@Param("subastaId") Long subastaId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM Puja p WHERE p.subasta.subastaID = :subastaId")
    void eliminarPorSubasta(@Param("subastaId") Long subastaId);

    @Query("SELECT p FROM Puja p WHERE p.subasta.subastaID = :subastaId ORDER BY p.importe DESC, p.pujaID ASC LIMIT 1")
    Puja findTopBySubastaIdOrderByImporteDesc(Long subastaId);

    /** Pujas de una subasta que todavía tienen saldo retenido. */
    @Query("SELECT p FROM Puja p WHERE p.subasta.subastaID = :subastaId AND p.importeRetenido > 0")
    List<Puja> findConSaldoRetenido(@Param("subastaId") Long subastaId);

    /** Importe más alto que ha ofrecido un usuario en una subasta; null si no ha pujado. */
    @Query("SELECT MAX(p.importe) FROM Puja p WHERE p.subasta.subastaID = :subastaId AND p.pujador.usuarioID = :usuarioId")
    BigDecimal findImporteMaximoDe(@Param("subastaId") Long subastaId, @Param("usuarioId") Long usuarioId);

    @Query("SELECT p FROM Puja p LEFT JOIN FETCH p.pujador WHERE p.subasta.subastaID = :subastaId "
            + "ORDER BY p.importe DESC, p.pujaID ASC LIMIT 20")
    List<Puja> findHistorialBySubastaId(@Param("subastaId") Long subastaId);

    @Query("SELECT p FROM Puja p WHERE p.pujador.usuarioID = :usuarioID ORDER BY p.fecha DESC, p.pujaID DESC")
    List<Puja> findByUsuarioIdOrdenadas(@Param("usuarioID") Long usuarioID);

    @Query("SELECT s FROM Subasta s WHERE EXISTS "
            + "(SELECT 1 FROM Puja p WHERE p.subasta = s AND p.pujador.usuarioID = :usuarioId) ORDER BY s.subastaID DESC")
    List<Subasta> findSubastasByUsuarioId(@Param("usuarioId") Long usuarioId);
}
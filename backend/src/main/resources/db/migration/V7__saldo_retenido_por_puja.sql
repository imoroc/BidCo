-- Saldo que cada puja tiene retenido. Hasta ahora solo retenía saldo la puja líder, y en las subastas a ciegas
-- eso permitía deducir la puja máxima. Ahora retiene toda puja a ciegas y hace falta saber cuánto devolver.
ALTER TABLE puja ADD COLUMN importe_retenido DECIMAL(10,2) NOT NULL DEFAULT 0;

-- En las subastas sin cerrar, la única puja con saldo retenido es la líder (a igual importe, la primera).
UPDATE puja SET importe_retenido = importe
WHERE puja_id IN (
    SELECT DISTINCT ON (p.subasta_id) p.puja_id
    FROM puja p JOIN subasta s ON s.subasta_id = p.subasta_id
    WHERE s.ganador_id IS NULL
    ORDER BY p.subasta_id, p.importe DESC, p.puja_id ASC
);

CREATE INDEX IF NOT EXISTS idx_puja_retenida ON puja (subasta_id) WHERE importe_retenido > 0;

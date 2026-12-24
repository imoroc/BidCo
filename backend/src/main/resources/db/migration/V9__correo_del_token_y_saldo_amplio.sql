-- Un enlace de verificación solo vale para el correo al que se envió. Sin guardarlo, un enlace pedido con un correo
-- propio podía dar por verificado otro si la cuenta cambiaba de correo entretanto.
ALTER TABLE token_verificacion_correo ADD COLUMN IF NOT EXISTS correo VARCHAR(255);
UPDATE token_verificacion_correo t SET correo = u.correo_electronico
FROM usuario u WHERE u.usuario_id = t.usuario_id AND t.correo IS NULL;

-- El saldo suma recargas y ventas: con DECIMAL(10,2) una cuenta que pasara de 99.999.999,99 € haría fallar la
-- operación, y una venta que no se puede cobrar dejaría la subasta sin cerrar.
ALTER TABLE usuario ALTER COLUMN saldo TYPE NUMERIC(14,2);

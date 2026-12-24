-- Un enlace de verificación solo vale para el correo al que se envió. Sin guardarlo, un enlace pedido con un correo
-- propio podía dar por verificado otro si la cuenta cambiaba de correo entretanto.
ALTER TABLE token_verificacion_correo ADD COLUMN IF NOT EXISTS correo VARCHAR(255);
UPDATE token_verificacion_correo t SET correo = u.correo_electronico
FROM usuario u WHERE u.usuario_id = t.usuario_id AND t.correo IS NULL;

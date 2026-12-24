-- Lo mismo que V5 para trabajadores y expertos: cambiar la contraseña sube la versión e invalida de golpe los
-- tokens y las sesiones de administración anteriores. Los ya emitidos cuentan como versión 0.
ALTER TABLE trabajador ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

package com.bidco.api_rest.service.contract;

import com.bidco.api_rest.model.Usuario;

public interface VerificacionCorreoService {

    /** Indica si se pueden enviar correos de verificación (el envío está configurado). */
    boolean disponible();

    /** Genera un enlace de un solo uso, invalida los anteriores y lo envía en segundo plano. */
    void enviar(Usuario usuario);

    /** Avisa al correo que tenía la cuenta de que ha dejado de ser el suyo, por si el cambio no lo hizo su titular. */
    void avisarDelCambio(String correoAnterior);

    /** Reenvía el enlace a una cuenta aún sin verificar; no hace nada si ya lo está. */
    void reenviar(Long usuarioId);

    /** Confirma el correo con un token válido y no caducado, y lo invalida. */
    void verificar(String token);
}

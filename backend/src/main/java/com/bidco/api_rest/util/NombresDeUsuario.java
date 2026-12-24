package com.bidco.api_rest.util;

import com.bidco.api_rest.model.Usuario;

/** Qué nombres de usuario se admiten y cómo se muestran a los demás. */
public final class NombresDeUsuario {

    /**
     * Sin arroba: un nombre con forma de correo podría ser el de otra persona. Se exige a las cuentas nuevas y a quien
     * cambia de nombre, no a los que ya existían.
     */
    public static final String FORMATO = "[\\p{L}\\p{N}._-]{3,50}";
    public static final String AYUDA =
            "El nombre de usuario debe tener entre 3 y 50 letras, números, puntos o guiones, sin espacios";
    public static final String ANONIMO = "Anónimo";

    private NombresDeUsuario() {
    }

    /** Quien pidió pujar de forma anónima no aparece; el resto, solo con la inicial: «j***». */
    public static String enmascarar(Usuario usuario) {
        if (usuario == null || Boolean.TRUE.equals(usuario.getPrivacidadAnonimoPujas())) {
            return ANONIMO;
        }
        String nombre = usuario.getNombreUsuario();
        if (nombre == null || nombre.isBlank()) {
            return ANONIMO;
        }
        return nombre.substring(0, nombre.offsetByCodePoints(0, 1)) + "***";
    }
}

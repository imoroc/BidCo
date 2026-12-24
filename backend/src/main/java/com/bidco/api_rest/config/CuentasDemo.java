package com.bidco.api_rest.config;

import com.bidco.api_rest.exception.ForbiddenException;
import com.bidco.api_rest.model.Usuario;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Cuentas de demostración: su contraseña es pública para que cualquiera pueda probar la web. Se puede usar todo con
 * ellas menos lo que dejaría sin acceso a la siguiente persona (contraseña, correo, datos y borrado), y no se les
 * envían correos porque su dirección no existe.
 */
@Component
public class CuentasDemo {

    private final List<String> nombres;

    public CuentasDemo(@Value("${app.cuentas-demo:}") List<String> nombres) {
        this.nombres = nombres.stream().map(String::trim).filter(nombre -> !nombre.isEmpty()).toList();
    }

    public List<String> nombres() {
        return nombres;
    }

    public boolean incluye(Usuario usuario) {
        return usuario != null && esReservado(usuario.getNombreUsuario());
    }

    /** Nadie más puede registrarse con estos nombres: heredaría el acceso sin contraseña. */
    public boolean esReservado(String nombre) {
        return nombres.stream().anyMatch(demo -> demo.equalsIgnoreCase(nombre));
    }

    public void impedirCambios(Usuario usuario) {
        if (incluye(usuario)) {
            throw new ForbiddenException("Es una cuenta de demostración compartida: sus datos no se pueden cambiar");
        }
    }
}

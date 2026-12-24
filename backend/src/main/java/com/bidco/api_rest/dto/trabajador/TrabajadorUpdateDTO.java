package com.bidco.api_rest.dto.trabajador;

import com.bidco.api_rest.util.MaximoBytes;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Cambios que un trabajador puede hacer en su propia cuenta. Exige la contraseña actual para que un token robado
 * no baste para quedarse con ella; la contraseña nueva es opcional.
 */
public record TrabajadorUpdateDTO(
        @NotBlank(message = "El correo electrónico es obligatorio")
        @Email(message = "El correo electrónico debe ser válido")
        @Size(max = 254, message = "El correo es demasiado largo")
        String correoElectronico,

        @NotBlank(message = "La contraseña actual es obligatoria")
        @Size(max = 100, message = "La contraseña actual no es válida")
        String contrasenaActual,

        @Size(min = 10, max = 100, message = "La nueva contraseña debe tener entre 10 y 100 caracteres")
        @MaximoBytes(MaximoBytes.CONTRASENA)
        String contrasenaNueva) {
}

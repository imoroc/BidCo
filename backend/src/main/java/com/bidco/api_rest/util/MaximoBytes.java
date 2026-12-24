package com.bidco.api_rest.util;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.nio.charset.StandardCharsets;

/**
 * Longitud máxima de un texto en bytes UTF-8. BCrypt solo admite 72: con letras con tilde o emojis una contraseña
 * puede pasarse aunque tenga menos caracteres.
 */
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = MaximoBytes.Validador.class)
public @interface MaximoBytes {

    int CONTRASENA = 72;

    int value();

    String message() default "La contraseña es demasiado larga: admite hasta 72 letras o números sin tilde";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validador implements ConstraintValidator<MaximoBytes, String> {

        private int maximo;

        @Override
        public void initialize(MaximoBytes anotacion) {
            maximo = anotacion.value();
        }

        @Override
        public boolean isValid(String texto, ConstraintValidatorContext contexto) {
            return texto == null || texto.getBytes(StandardCharsets.UTF_8).length <= maximo;
        }
    }
}

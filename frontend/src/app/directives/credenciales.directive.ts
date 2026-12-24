import { Directive, Input } from '@angular/core';
import { AbstractControl, NG_VALIDATORS, ValidationErrors, Validator } from '@angular/forms';

import { errorContrasena, errorNombreUsuario } from '../utils/credenciales';

const validar = (control: AbstractControl, regla: (valor: string) => string | null): ValidationErrors | null => {
  const valor = (control.value as string | null) ?? '';
  // Un campo vacío es cosa de `required`: así no se muestran dos errores a la vez.
  const motivo = valor ? regla(valor) : null;
  return motivo ? { credencial: motivo } : null;
};

/** Valida un nombre de usuario nuevo. Con un valor, ese se admite: es el que la cuenta ya tenía. */
@Directive({
  selector: '[appNombreUsuario]',
  providers: [{ provide: NG_VALIDATORS, useExisting: NombreUsuarioDirective, multi: true }]
})
export class NombreUsuarioDirective implements Validator {
  @Input() appNombreUsuario = '';

  validate(control: AbstractControl): ValidationErrors | null {
    return validar(control, valor => valor === this.appNombreUsuario ? null : errorNombreUsuario(valor));
  }
}

/** Valida una contraseña nueva (no la actual, que puede ser anterior a estas reglas). */
@Directive({
  selector: '[appContrasenaNueva]',
  providers: [{ provide: NG_VALIDATORS, useExisting: ContrasenaNuevaDirective, multi: true }]
})
export class ContrasenaNuevaDirective implements Validator {
  validate(control: AbstractControl): ValidationErrors | null {
    return validar(control, errorContrasena);
  }
}

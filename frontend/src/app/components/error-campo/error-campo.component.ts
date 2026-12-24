import { ChangeDetectionStrategy, Component, Directive, Input, inject } from '@angular/core';
import { NgControl, NgModel } from '@angular/forms';

const MENSAJES: Record<string, string> = {
  required: 'Este campo es obligatorio.',
  email: 'Escribe un correo válido, como nombre@ejemplo.com.',
  min: 'El valor es demasiado bajo.',
  max: 'El valor es demasiado alto.',
  maxlength: 'El texto es demasiado largo.',
  pattern: 'El formato no es válido.'
};

/**
 * Motivo por el que un campo no vale, bajo el propio campo y solo después de pasar por él. El elemento existe
 * siempre para poder enlazarlo con `aria-describedby="<nombre>-error"`.
 */
@Component({
  selector: 'app-error-campo',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<small class="campo-error" [id]="campo.name + '-error'">{{ mensaje }}</small>`
})
export class ErrorCampoComponent {
  @Input({ required: true }) campo!: NgModel;
  /** Sustituye al texto genérico cuando el campo no cumple su patrón. */
  @Input() formato = MENSAJES['pattern'];

  get mensaje(): string {
    const errores = this.campo.touched ? this.campo.errors : null;
    if (!errores) {
      return '';
    }
    const [tipo, detalle] = Object.entries(errores)[0];
    if (tipo === 'credencial') {
      return detalle as string;
    }
    return tipo === 'pattern' ? this.formato : MENSAJES[tipo] ?? 'El valor no es válido.';
  }
}

/** Anuncia a los lectores de pantalla que el campo tiene un error, a la vez que se ve. */
@Directive({
  selector: 'input[appCampo]',
  host: { '[attr.aria-invalid]': "control.invalid && control.touched ? 'true' : null" }
})
export class CampoDirective {
  readonly control = inject(NgControl);
}

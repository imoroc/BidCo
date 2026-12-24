import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../services/auth.service';

/** Explica por qué no se pueden tocar los datos con la cuenta de demostración. En las demás no muestra nada. */
@Component({
  selector: 'app-aviso-demo',
  changeDetection: ChangeDetectionStrategy.Eager,
  exportAs: 'avisoDemo',
  template: `
    @if (esDemo()) {
      <p class="aviso-demo" role="note">Es una cuenta de demostración compartida: sus datos no se pueden cambiar.</p>
    }
  `,
  styles: `
    .aviso-demo {
      margin-bottom: var(--espacio-5);
      padding: var(--espacio-3) var(--espacio-4);
      color: var(--color-texto);
      background: var(--color-info-fondo);
      border-radius: var(--radio-md);
    }
  `
})
export class AvisoDemoComponent {
  private readonly usuario = toSignal(inject(AuthService).currentUser$, { initialValue: null });
  /** La plantilla que lo usa desactiva con esto los formularios que el servidor rechazaría. */
  readonly esDemo = computed(() => this.usuario()?.demo === true);
}

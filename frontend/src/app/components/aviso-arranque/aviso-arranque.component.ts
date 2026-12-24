import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ArranqueServidorService } from '../../services/arranque-servidor.service';

/** Aviso discreto mientras el servidor arranca. No tapa la página ni bloquea: se puede seguir navegando. */
@Component({
  selector: 'app-aviso-arranque',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div role="status">
      @if (arranque.despertando()) {
        <p class="aviso">
          <span class="girando" aria-hidden="true"></span>
          El servidor se está despertando, puede tardar hasta un minuto…
        </p>
      }
    </div>
  `,
  styles: `
    .aviso {
      position: fixed;
      left: 50%;
      bottom: var(--espacio-4);
      z-index: 1500;
      display: flex;
      align-items: center;
      gap: var(--espacio-3);
      width: max-content;
      max-width: calc(100vw - 2 * var(--espacio-4));
      margin: 0;
      padding: var(--espacio-2) var(--espacio-4);
      transform: translateX(-50%);
      color: var(--color-texto-fuerte);
      background: var(--color-superficie);
      border: 1px solid var(--color-borde);
      border-radius: var(--radio-md);
      box-shadow: var(--sombra-2);
      font-size: var(--texto-sm);
      pointer-events: none;
    }

    .girando {
      flex: none;
      width: 16px;
      height: 16px;
      border: 2px solid var(--color-borde);
      border-top-color: var(--color-marca);
      border-radius: 50%;
      animation: girar 1s linear infinite;
    }

    @keyframes girar { to { transform: rotate(360deg); } }

    @media (prefers-reduced-motion: reduce) {
      .girando { animation: none; }
    }
  `
})
export class AvisoArranqueComponent {
  readonly arranque = inject(ArranqueServidorService);
}

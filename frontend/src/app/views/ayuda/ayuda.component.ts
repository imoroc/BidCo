import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PaginaInformativaComponent } from '../../components/pagina-informativa/pagina-informativa.component';

@Component({
  selector: 'app-ayuda',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [PaginaInformativaComponent, RouterLink],
  template: `
    <app-pagina-informativa titulo="Ayuda" actualizacion="24 de diciembre de 2026">
      <p>Respuestas rápidas sobre cómo funciona BidCo. Recuerda que todo el dinero y los puntos son virtuales.</p>

      <h2>Subastas y sorteos</h2>
      <details>
        <summary>¿Cómo funciona una subasta normal?</summary>
        <p>Cada subasta tiene un precio inicial y un plazo. Mientras está abierta puedes pujar y se muestra la puja más alta. Al terminar el plazo gana la puja más alta. Si alguien puja en los últimos minutos, el cierre se amplía un poco para que dé tiempo a responder.</p>
      </details>
      <details>
        <summary>¿Qué es una subasta a ciegas?</summary>
        <p>Es una subasta en la que la puja más alta no se revela hasta el cierre. Pujas sin saber cuánto han ofrecido los demás y el precio definitivo se publica al terminar. El importe de tu puja queda retenido hasta el cierre: si no ganas, se te devuelve entero. Para volver a pujar tienes que superar tu puja anterior, que se libera.</p>
      </details>
      <details>
        <summary>¿Cómo funcionan los sorteos?</summary>
        <p>Participas aportando puntos, con el mínimo que fije cada sorteo. Al cerrarse, el ganador se elige al azar entre los participantes con un generador seguro y el resultado se registra una sola vez.</p>
      </details>
      <details>
        <summary>¿Puedo retirar una puja?</summary>
        <p>No. Una puja es un compromiso dentro de la plataforma, así que revisa el importe antes de confirmar.</p>
      </details>

      <h2>Saldo y puntos</h2>
      <details>
        <summary>¿Qué pasa con mi saldo cuando pujo?</summary>
        <p>El importe se retiene al pujar. En una subasta normal se te devuelve en cuanto alguien te supera. Si ganas, pasa a quien creó la subasta.</p>
      </details>
      <details>
        <summary>¿Es dinero real?</summary>
        <p>No. El saldo y los puntos son virtuales, no se pueden canjear por dinero ni por bienes y no se envía ningún artículo.</p>
      </details>
      <details>
        <summary>¿Cómo consigo puntos?</summary>
        <p>Recibes puntos al registrarte, al crear subastas y al ganar subastas; las ciegas dan más que las normales. Los puntos sirven para participar en los sorteos.</p>
      </details>
      <details>
        <summary>¿Cómo recargo saldo?</summary>
        <p>Desde tu perfil. La recarga es virtual y tiene un máximo por operación.</p>
      </details>

      <h2>Cuenta</h2>
      <details>
        <summary>No puedo iniciar sesión</summary>
        <p>Comprueba que usas tu nombre de usuario o tu correo y la contraseña correcta. Tras varios intentos fallidos el acceso se bloquea unos minutos. Si el servidor tarda en responder, espera un momento: puede estar arrancando.</p>
      </details>
      <details>
        <summary>He olvidado mi contraseña</summary>
        <p>Pide un enlace desde <a routerLink="/forgot-password">recuperar contraseña</a> y te lo enviaremos a tu correo. Si no llega, mira en el correo no deseado o escríbenos desde <a routerLink="/contacto">contacto</a>.</p>
      </details>
      <details>
        <summary>¿Qué hacéis con mis datos?</summary>
        <p>Lo explicamos en la <a routerLink="/privacidad">política de privacidad</a>, y las normas de uso están en los <a routerLink="/terminos">términos</a>.</p>
      </details>

      <p>¿No encuentras lo que buscas? Visita <a routerLink="/contacto">contacto</a>.</p>
    </app-pagina-informativa>
  `,
  styles: `
    details {
      border-bottom: 1px solid var(--color-borde-suave);
      padding: 10px 0;
    }

    summary {
      cursor: pointer;
      font-weight: 600;
      color: var(--color-marca);
    }

    summary:focus-visible {
      outline: 2px solid var(--color-marca);
      outline-offset: 2px;
    }

    details p {
      margin: 8px 0 4px;
    }
  `
})
export class AyudaComponent {}

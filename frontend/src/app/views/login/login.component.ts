import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { HeaderComponent } from '../../components/header/header.component';
import { FooterComponent } from '../../components/footer/footer.component';
import { AuthService } from '../../services/auth.service';
import { SesionActivaService } from '../../services/sesion-activa.service';
import { UserService } from '../../services/user.service';
import { EnvioUnico } from '../../utils/envio';
import { mensajeDeAcceso } from '../../utils/errores-api';
import { FormsModule } from '@angular/forms';
import { Observable, switchMap } from 'rxjs';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [RouterModule, HeaderComponent, FooterComponent, FormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {
  // "email" representa correo o nombre de usuario
  email: string = '';
  password: string = '';
  remember: boolean = true;
  loginError: string = '';
  /** Compartido por los dos botones: cada intento fallido cuenta para el límite del servidor. */
  readonly envio = new EnvioUnico();

  constructor(
    private readonly auth: AuthService,
    private readonly sesionActiva: SesionActivaService,
    private readonly userService: UserService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {}

  login() {
    this.entrar(() => this.auth.loginUser({ identificador: this.email.trim(), contrasena: this.password }), mensajeDeAcceso);
  }

  entrarEnDemo() {
    this.entrar(() => this.userService.entrarEnDemo(), err => err?.status === 404
      ? 'La cuenta de demostración no está disponible ahora mismo.'
      : mensajeDeAcceso(err));
  }

  /** No sale de esta página hasta tener el perfil: las que piden sesión lo necesitan nada más abrirse. */
  private entrar(pedirToken: () => Observable<{ token: string }>, mensaje: (err: any) => string) {
    this.loginError = '';
    this.envio.enviar(() => pedirToken().pipe(
      switchMap(({ token }) => this.sesionActiva.entrarComoUsuario(token, this.remember))
    ), {
      next: () => this.router.navigateByUrl(this.destinoTrasLogin()),
      error: (err) => this.loginError = mensaje(err)
    });
  }

  /** Ruta a la que volver tras iniciar sesión; solo rutas internas, nunca URLs externas. */
  private destinoTrasLogin(): string {
    const destino = this.route.snapshot.queryParamMap.get('returnUrl');
    return destino && destino.startsWith('/') && !destino.startsWith('//') ? destino : '/auction';
  }
}

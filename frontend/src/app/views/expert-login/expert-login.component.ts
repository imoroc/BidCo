import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { switchMap } from 'rxjs';

import { FormsModule } from '@angular/forms';
import { FooterComponent } from '../../components/footer/footer.component';
import { AuthExpertService } from '../../services/auth.expert.service';
import { AuthService } from '../../services/auth.service';
import { SesionActivaService } from '../../services/sesion-activa.service';
import { ToastService } from '../../services/toast.service';
import { EnvioUnico } from '../../utils/envio';
import { mensajeDeAcceso } from '../../utils/errores-api';

@Component({
  selector: 'app-expert-login',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterModule, FooterComponent, FormsModule],
  templateUrl: './expert-login.component.html',
  styleUrl: './expert-login.component.css'
})
export class ExpertLoginComponent {
    email: string = '';
    password: string = '';
    remember: boolean = false;
    loginError: string = '';
    readonly envio = new EnvioUnico();

    constructor(
        private readonly expertAuth: AuthExpertService,
        private readonly auth: AuthService,
        private readonly sesionActiva: SesionActivaService,
        private readonly toast: ToastService,
        private readonly router: Router
    ) {}

    /** Hay una sesión de usuario abierta, que se cerrará al entrar como experto. */
    get haySesionDeUsuario(): boolean {
        return this.auth.isLoggedIn();
    }

    login() {
        const cierraUsuario = this.haySesionDeUsuario;
        this.loginError = '';
        this.envio.enviar(() => this.expertAuth.loginExpert({
            identificador: this.email.trim(),
            contraseña: this.password,
            rol: true
        }).pipe(
            switchMap(({ token }) => this.sesionActiva.entrarComoExperto(token, this.remember))
        ), {
            next: () => {
                if (cierraUsuario) {
                    this.toast.info('Has entrado como experto y se ha cerrado tu sesión de usuario.');
                }
                this.router.navigateByUrl('/auction');
            },
            error: (err) => this.loginError = mensajeDeAcceso(err)
        });
    }
}

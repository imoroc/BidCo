import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';

import { AdminService } from '../../../services/admin.service';
import { EnvioUnico } from '../../../utils/envio';
import { mensajeDeAcceso } from '../../../utils/errores-api';

@Component({
  selector: 'app-admin-login',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-login.component.html',
  styleUrl: './admin-login.component.css'
})
export class AdminLoginComponent {
  username = '';
  password = '';
  error    = '';
  /** El servidor aceptó las credenciales, pero el navegador no devuelve la cookie de sesión. */
  cookieBloqueada = false;
  readonly envio = new EnvioUnico();

  constructor(private readonly adminSvc: AdminService, private readonly router: Router) {}

  login() {
    this.error = '';
    this.cookieBloqueada = false;
    this.envio.enviar(() => this.adminSvc.loginAdmin({ username: this.username.trim(), password: this.password, rol: false }).pipe(
      // La API está en otro dominio: Safari y el modo incógnito descartan su cookie sin avisar.
      switchMap(() => this.adminSvc.comprobarSesion())
    ), {
      next: abierta => {
        if (abierta) {
          this.router.navigateByUrl('/admin');
        } else {
          this.cookieBloqueada = true;
        }
      },
      error: err => this.error = mensajeDeAcceso(err)
    });
  }
}

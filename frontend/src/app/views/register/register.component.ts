import { ChangeDetectionStrategy, Component, ElementRef } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { NgForm, FormsModule } from '@angular/forms';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { FooterComponent } from '../../components/footer/footer.component';
import { HeaderComponent } from '../../components/header/header.component';
import { CampoDirective, ErrorCampoComponent } from '../../components/error-campo/error-campo.component';
import { ContrasenaNuevaDirective, NombreUsuarioDirective } from '../../directives/credenciales.directive';
import { UserService, UsuarioCreate } from '../../services/user.service';
import { AuthService } from '../../services/auth.service';
import { SesionActivaService } from '../../services/sesion-activa.service';
import { ToastService } from '../../services/toast.service';
import { AYUDA_CONTRASENA, AYUDA_USUARIO } from '../../utils/credenciales';
import { EnvioUnico } from '../../utils/envio';
import { mensajeDeError } from '../../utils/errores-api';

@Component({
  selector: 'app-register',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [
    RouterModule, FooterComponent, HeaderComponent, FormsModule,
    CampoDirective, ErrorCampoComponent, ContrasenaNuevaDirective, NombreUsuarioDirective
  ],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent {
  username = '';
  email = '';
  password = '';
  repeatPassword = '';
  city = '';
  postalCode = '';
  calle = '';
  numeroPiso = '';
  letraPiso = '';
  pais = 'España';
  formError = '';
  readonly ayudaUsuario = AYUDA_USUARIO;
  readonly ayudaContrasena = AYUDA_CONTRASENA;
  readonly envio = new EnvioUnico();

  constructor(private readonly router: Router, private readonly userService: UserService, private readonly authService: AuthService,
              private readonly sesionActiva: SesionActivaService, private readonly toastService: ToastService,
              private readonly host: ElementRef<HTMLElement>) {}

  register(form: NgForm) {
    this.formError = '';
    if (form.invalid || this.password !== this.repeatPassword) {
      this.formError = 'Revisa los campos marcados.';
      Object.values(form.controls).forEach(control => control.markAsTouched());
      this.host.nativeElement.querySelector<HTMLInputElement>('input.ng-invalid')?.focus();
      return;
    }

    const nuevoUsuario: UsuarioCreate = {
      nombreUsuario: this.username.trim(),
      correoElectronico: this.email.trim(),
      contraseña: this.password,
      pais: this.pais,
      ciudad: this.city.trim(),
      codigoPostal: this.postalCode.trim(),
      calle: this.calle.trim(),
      numeroPiso: Number(this.numeroPiso),
      letraPiso: this.letraPiso.trim()
    };

    this.envio.enviar(() => this.userService.registerUser(nuevoUsuario).pipe(
      switchMap(({ correoVerificado }) => this.entrar().pipe(map(entrado => ({ entrado, correoVerificado }))))
    ), {
      next: ({ entrado, correoVerificado }) => {
        if (correoVerificado === false) {
          this.toastService.info('Te hemos enviado un correo para verificar tu cuenta', 8000);
        }
        if (!entrado) {
          this.toastService.info('Tu cuenta está creada. Entra con tus datos para empezar.', 8000);
        }
        this.router.navigateByUrl(entrado ? '/auction' : '/login');
      },
      error: (err) => {
        this.formError = mensajeDeError(err, 'No se pudo completar el registro. Revisa los datos e inténtalo de nuevo.');
      }
    });
  }

  /** Entra con la cuenta recién creada. Si no se puede, la cuenta existe igual: no es un fallo del registro. */
  private entrar(): Observable<boolean> {
    return this.authService.loginUser({ identificador: this.email.trim(), contrasena: this.password }).pipe(
      switchMap(({ token }) => this.sesionActiva.entrarComoUsuario(token)),
      map(() => true),
      catchError(() => of(false))
    );
  }
}

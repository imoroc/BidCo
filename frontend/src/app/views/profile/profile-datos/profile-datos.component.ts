import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { AvisoDemoComponent } from '../../../components/aviso-demo/aviso-demo.component';
import { CampoDirective, ErrorCampoComponent } from '../../../components/error-campo/error-campo.component';
import { ContrasenaNuevaDirective, NombreUsuarioDirective } from '../../../directives/credenciales.directive';
import { AuthService, UsuarioResponse } from '../../../services/auth.service';
import { UserService } from '../../../services/user.service';
import { SesionStore } from '../../../services/sesion.store';
import { AYUDA_CONTRASENA, AYUDA_USUARIO, errorContrasena } from '../../../utils/credenciales';
import { EnvioUnico } from '../../../utils/envio';
import { mensajeDeError } from '../../../utils/errores-api';

@Component({
  selector: 'app-profile-datos',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [
    CommonModule, FormsModule, AvisoDemoComponent, CampoDirective, ErrorCampoComponent,
    ContrasenaNuevaDirective, NombreUsuarioDirective
  ],
  templateUrl: './profile-datos.component.html',
  styleUrls: ['./profile-datos.component.css']
})
export class ProfileDatosComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  /** Lo que se edita en el formulario. */
  user: UsuarioResponse = {
    usuarioID: 0,
    nombreUsuario: '',
    correoElectronico: '',
    ciudad: '',
    codigoPostal: '',
    calle: '',
    numeroPiso: 0,
    letraPiso: '',
    pais: '',
    saldo: 0,
    puntos: 0,
  };
  /** Lo último que ha enviado el servidor. */
  guardado: UsuarioResponse = this.user;

  readonly ayudaUsuario = AYUDA_USUARIO;
  readonly ayudaContrasena = AYUDA_CONTRASENA;

  /** Cambiar el correo pide la contraseña: con él se podría restablecer y quedarse con la cuenta. */
  contrasenaParaCorreo = '';

  get cambiaElCorreo(): boolean {
    return (this.user.correoElectronico ?? '').toLowerCase() !== (this.guardado.correoElectronico ?? '').toLowerCase();
  }

  readonly envioDatos = new EnvioUnico();
  updateMessage: string = '';
  errorMessage: string = '';

  readonly envioContrasena = new EnvioUnico();
  currentPassword: string = '';
  newPassword: string = '';
  confirmPassword: string = '';
  updatePasswdMessage: string = '';
  errorPasswdMessage: string = '';

  readonly envioRecarga = new EnvioUnico();
  cantidadRecarga: number | null = null;
  recargaMessage: string = '';
  errorRecarga: string = '';

  constructor(private readonly authService: AuthService, private readonly userService: UserService, private readonly sesion: SesionStore) {}

  ngOnInit() {
    this.authService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(usuario => {
      if (usuario) this.recibir(usuario);
    });
  }

  /** El perfil se refresca solo (al abrir la web, tras pujar...): no debe pisar lo que se está escribiendo. */
  private recibir(usuario: UsuarioResponse) {
    const sinEditar = JSON.stringify(this.user) === JSON.stringify(this.guardado);
    this.guardado = { ...usuario };
    if (sinEditar) this.user = { ...usuario };
  }

  saveChanges(form?: NgForm) {
    this.updateMessage = '';
    this.errorMessage = '';
    if (form?.invalid) {
      form.control.markAllAsTouched();
      this.errorMessage = 'Revisa los campos marcados.';
      return;
    }
    const updatedData = {
      nombreUsuario: this.user.nombreUsuario === this.guardado.nombreUsuario ? this.user.nombreUsuario : this.user.nombreUsuario.trim(),
      correoElectronico: this.user.correoElectronico,
      ciudad: this.user.ciudad,
      codigoPostal: this.user.codigoPostal,
      calle: this.user.calle,
      numeroPiso: this.user.numeroPiso,
      letraPiso: this.user.letraPiso,
      ...(this.cambiaElCorreo ? { contrasenaActual: this.contrasenaParaCorreo } : {})
    };

    this.envioDatos.enviar(() => this.userService.updateUser(this.user.usuarioID, updatedData), {
      next: (response) => {
        this.user = { ...response };
        this.guardado = { ...response };
        this.authService.guardarPerfil(response);
        this.contrasenaParaCorreo = '';
        this.updateMessage = '¡Datos actualizados!';
        setTimeout(() => this.updateMessage = '', 3000);
      },
      error: (error) => this.errorMessage = mensajeDeError(error, 'No se han podido guardar los cambios. Inténtalo de nuevo.')
    });
  }

  updatePassword() {
    this.updatePasswdMessage = '';
    this.errorPasswdMessage = this.errorDeContrasena();
    if (this.errorPasswdMessage) {
      return;
    }

    this.envioContrasena.enviar(() => this.userService.updatePassword(this.user.usuarioID, {
      currentPassword: this.currentPassword,
      newPassword: this.newPassword
    }), {
      next: ({ token }) => {
        // El token anterior ya no vale: se guarda el nuevo para no perder la sesión en este dispositivo.
        this.sesion.renovarToken('user', token);
        this.updatePasswdMessage = '¡Contraseña actualizada correctamente!';
        setTimeout(() => this.updatePasswdMessage = '', 3000);
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: (error) => this.errorPasswdMessage = mensajeDeError(error, 'No se ha podido cambiar la contraseña. Inténtalo de nuevo.')
    });
  }

  private errorDeContrasena(): string {
    if (!this.currentPassword) {
      return 'Escribe tu contraseña actual.';
    }
    if (this.newPassword !== this.confirmPassword) {
      return 'Las contraseñas no coinciden.';
    }
    return errorContrasena(this.newPassword) ?? '';
  }

  recargarSaldo() {
    const cantidad = this.cantidadRecarga;
    this.recargaMessage = '';
    this.errorRecarga = '';
    if (!cantidad || cantidad <= 0) {
      this.errorRecarga = 'Indica una cantidad mayor que cero.';
      return;
    }
    this.envioRecarga.enviar(() => this.userService.recargarSaldo(this.user.usuarioID, cantidad), {
      next: (saldo) => {
        // Solo cambia el saldo: lo que haya a medio escribir en el formulario no está guardado.
        this.authService.guardarPerfil({ ...this.guardado, saldo });
        this.recargaMessage = '¡Saldo recargado correctamente!';
        this.cantidadRecarga = null;
        setTimeout(() => this.recargaMessage = '', 5000);
      },
      error: (error) => this.errorRecarga = mensajeDeError(error, 'No se ha podido recargar el saldo. Inténtalo de nuevo.')
    });
  }
}

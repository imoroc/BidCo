import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { HeaderComponent } from '../../components/header/header.component';
import { FooterComponent } from '../../components/footer/footer.component';
import { CampoDirective, ErrorCampoComponent } from '../../components/error-campo/error-campo.component';
import { ContrasenaNuevaDirective } from '../../directives/credenciales.directive';
import { RecuperacionService, mensajeDeRecuperacion } from '../../services/recuperacion.service';
import { AYUDA_CONTRASENA, errorContrasena } from '../../utils/credenciales';
import { leerTokenDelEnlace } from '../../utils/enlace-correo';

@Component({
  selector: 'app-reset-password',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [FormsModule, RouterModule, HeaderComponent, FooterComponent, CampoDirective, ErrorCampoComponent, ContrasenaNuevaDirective],
  // Mismo aspecto que "Recuperar contraseña".
  styleUrl: '../../components/forgot-password/forgot-password.css',
  template: `
    <app-header></app-header>
    <div class="auth-page-background">
      <main id="contenido" class="auth-container">
        <div class="auth-card">
          <header class="auth-header">
            <h1 class="brand-title">BidCo</h1>
            <h2>Nueva contraseña</h2>
            <p>Elige la contraseña con la que entrarás a partir de ahora.</p>
          </header>

          @if (hecho()) {
            <div class="alert-success" role="status">
              <span>Contraseña actualizada. Ya puedes iniciar sesión con la nueva.</span>
            </div>
            <div class="auth-form">
              <a routerLink="/login" class="btn-primary">Iniciar sesión</a>
            </div>
          } @else if (!token) {
            <p class="alert-error" role="alert">
              El enlace no es válido. Pide uno nuevo desde «Recuperar contraseña».
            </p>
          } @else {
            @if (error()) {
              <p class="alert-error" role="alert">{{ error() }}</p>
            }
            <form class="auth-form" (ngSubmit)="guardar()">
              <div class="input-group">
                <label for="contrasena">Nueva contraseña</label>
                <input type="password" id="contrasena" name="contrasena" autocomplete="new-password"
                       required appCampo appContrasenaNueva #campoContrasena="ngModel"
                       aria-describedby="contrasena-ayuda contrasena-error" [(ngModel)]="contrasena" />
                <small id="contrasena-ayuda">{{ ayuda }}</small>
                <app-error-campo [campo]="campoContrasena"></app-error-campo>
              </div>
              <div class="input-group">
                <label for="repetir">Repite la contraseña</label>
                <input type="password" id="repetir" name="repetir" autocomplete="new-password"
                       required [(ngModel)]="repetir" />
              </div>
              @if (repetir && contrasena !== repetir) {
                <p class="alert-error" role="alert">Las contraseñas no coinciden.</p>
              }
              <button type="submit" class="btn-primary" [disabled]="!valido() || enviando()">
                {{ enviando() ? 'Guardando…' : 'Guardar contraseña' }}
              </button>
            </form>
          }

          <footer class="auth-footer">
            <p><a routerLink="/forgot-password" class="back-link">Pedir un enlace nuevo</a></p>
          </footer>
        </div>
      </main>
    </div>
    <app-footer></app-footer>
  `
})
export class ResetPasswordComponent {
  readonly ayuda = AYUDA_CONTRASENA;
  readonly token = leerTokenDelEnlace();
  contrasena = '';
  repetir = '';
  readonly enviando = signal(false);
  readonly hecho = signal(false);
  readonly error = signal('');

  constructor(private readonly recuperacion: RecuperacionService) {}

  valido(): boolean {
    return errorContrasena(this.contrasena) === null && this.contrasena === this.repetir;
  }

  guardar() {
    if (!this.valido() || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set('');
    this.recuperacion.restablecer(this.token, this.contrasena).subscribe({
      next: () => {
        this.enviando.set(false);
        this.hecho.set(true);
      },
      error: (err) => {
        this.enviando.set(false);
        this.error.set(mensajeDeRecuperacion(err));
      }
    });
  }
}

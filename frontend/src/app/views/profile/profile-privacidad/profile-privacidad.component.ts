import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, catchError, concatMap, map, of } from 'rxjs';
import { AvisoDemoComponent } from '../../../components/aviso-demo/aviso-demo.component';
import { UserService, Privacidad } from '../../../services/user.service';
import { AuthService } from '../../../services/auth.service';
import { ToastService } from '../../../services/toast.service';
import { mensajeDeError } from '../../../utils/errores-api';
import { reintentarSiArranca } from '../../../utils/reintentos';

import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-profile-privacidad',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, AvisoDemoComponent],
  standalone: true,
  templateUrl: './profile-privacidad.component.html',
  styleUrls: ['./profile-privacidad.component.css']
})
export class ProfilePrivacidadComponent implements OnInit {
  /** null hasta que se conoce la configuración real: guardar otra cosa pisaría la del usuario. */
  privacidad: Privacidad | null = null;
  readonly errorCarga = signal('');
  /** Lo último que ha aceptado el servidor. */
  private guardada: Privacidad | null = null;
  private readonly cambios$ = new Subject<Privacidad>();
  mostrandoEliminar = false;
  contrasenaEliminar = '';
  eliminando = false;
  descargando = false;

  constructor(
    private readonly userService: UserService,
    private readonly authService: AuthService,
    private readonly toastService: ToastService,
    private readonly router: Router
  ) {
    // De uno en uno: dos cambios seguidos podrían llegar al servidor en orden inverso.
    this.cambios$.pipe(concatMap(cambio => this.guardar(cambio))).subscribe();
  }

  ngOnInit() {
    this.cargarPrivacidad();
  }

  cargarPrivacidad() {
    const userId = this.authService.currentUser.value?.usuarioID;
    if (!userId) {
      return;
    }
    this.errorCarga.set('');
    this.userService.getPrivacidad(userId).pipe(reintentarSiArranca()).subscribe({
      next: (data) => {
        this.guardada = data;
        this.privacidad = { ...data };
      },
      error: (err) => this.errorCarga.set(mensajeDeError(err, 'No se ha podido cargar tu configuración de privacidad.'))
    });
  }

  guardarPrivacidad() {
    if (this.privacidad) {
      this.cambios$.next({ ...this.privacidad });
    }
  }

  private guardar(cambio: Privacidad) {
    return this.userService.updatePrivacidad(this.authService.currentUser.value!.usuarioID, cambio).pipe(
      map(() => {
        this.guardada = cambio;
        this.toastService.exito('Configuración guardada');
      }),
      catchError(err => {
        // Los interruptores deben enseñar lo que está guardado de verdad.
        this.privacidad = { ...this.guardada! };
        this.toastService.error(mensajeDeError(err, 'No se han podido guardar los cambios'));
        return of(undefined);
      })
    );
  }

  descargarDatos() {
    const userId = this.authService.currentUser.value?.usuarioID;
    if (!userId || this.descargando) {
      return;
    }
    this.descargando = true;
    this.userService.exportarDatos(userId).subscribe({
      next: (blob) => {
        this.descargando = false;
        this.guardarArchivo(blob, 'bidco-mis-datos.json');
      },
      error: (err) => {
        this.descargando = false;
        this.toastService.error(mensajeDeError(err, 'No se han podido descargar tus datos'));
      }
    });
  }

  guardarArchivo(blob: Blob, nombre: string) {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  abrirEliminar() {
    this.mostrandoEliminar = true;
  }

  cancelarEliminar() {
    this.mostrandoEliminar = false;
    this.contrasenaEliminar = '';
  }

  confirmarEliminar() {
    const userId = this.authService.currentUser.value?.usuarioID;
    if (!userId || !this.contrasenaEliminar || this.eliminando) {
      return;
    }
    this.eliminando = true;
    this.userService.eliminarCuenta(userId, this.contrasenaEliminar).subscribe({
      next: () => {
        this.authService.logout();
        this.toastService.exito('Tu cuenta se ha eliminado');
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.eliminando = false;
        this.toastService.error(mensajeDeError(err, 'No se ha podido eliminar la cuenta'));
      }
    });
  }
}

// src/app/admin/admin-expert.component.ts
import { ChangeDetectionStrategy, Component } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { CampoDirective, ErrorCampoComponent } from '../../../components/error-campo/error-campo.component';
import { ContrasenaNuevaDirective, NombreUsuarioDirective } from '../../../directives/credenciales.directive';
import { AdminService, ExpertDTO } from '../../../services/admin.service';
import { AYUDA_CONTRASENA, AYUDA_USUARIO } from '../../../utils/credenciales';
import { EnvioUnico } from '../../../utils/envio';
import { mensajeDeError } from '../../../utils/errores-api';

@Component({
  selector: 'app-admin-expert',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [FormsModule, CampoDirective, ErrorCampoComponent, ContrasenaNuevaDirective, NombreUsuarioDirective],
  templateUrl: './admin-expert.component.html',
  styleUrls: ['./admin-expert.component.css']
})
export class AdminExpertComponent {
  // Inicializamos con las mismas propiedades que ExpertDTO
  expert: ExpertDTO = {
    nombreUsuario:     '',
    correoElectronico: '',
    contrasena:        '',
    experto:          true
  };
  readonly ayudaUsuario = AYUDA_USUARIO;
  readonly ayudaContrasena = AYUDA_CONTRASENA;
  readonly envio = new EnvioUnico();
  formularioInvalido = false;
  message: string = '';
  error = '';

  constructor(private readonly adminSvc: AdminService) {}

  submit(form:any): void {
    this.formularioInvalido = false;
    this.message = '';
    this.error = '';

    if (!form.valid) {
        form.control?.markAllAsTouched();
        this.formularioInvalido = true;
        return;
    }
    // Llamada al servicio para registrar un experto
    this.envio.enviar(() => this.adminSvc.createExpert(this.expert), {
      next: () => {
        this.message = 'Experto registrado correctamente';
        this.expert = { nombreUsuario: '', correoElectronico: '', contrasena: '', experto: true };
        form.resetForm?.(this.expert);
      },
      error: (err) => {
        this.error = mensajeDeError(err, 'No se ha podido registrar al experto.');
      }
    });
  }
}
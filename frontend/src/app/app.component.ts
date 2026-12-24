import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AvisoArranqueComponent } from './components/aviso-arranque/aviso-arranque.component';
import { AvisoSinConexionComponent } from './components/aviso-sin-conexion/aviso-sin-conexion.component';
import { AvisoVerificacionComponent } from './components/aviso-verificacion/aviso-verificacion.component';
import { ToastComponent } from './components/toast/toast.component';
import { SesionCaducadaService } from './services/sesion-caducada.service';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterOutlet, ToastComponent, AvisoVerificacionComponent, AvisoSinConexionComponent, AvisoArranqueComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'Proyecto_SSW';

  constructor() {
    inject(SesionCaducadaService).vigilarOtrasPestanas();
  }
}

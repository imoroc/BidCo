import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AdminService, SorteoDTO } from '../../../services/admin.service';
import { EnvioUnico } from '../../../utils/envio';
import { mensajeDeError } from '../../../utils/errores-api';
import { PLAZO_SORTEO, enDiasISO, fueraDePlazo, hoyISO } from '../../../utils/fechas';
import { errorDeImagen } from '../../../utils/imagen';

import { FormsModule } from '@angular/forms';

type DatosSorteo = Omit<SorteoDTO, 'imagen' | 'puntosNecesarios'> & { puntosNecesarios: number | null };

const sorteoVacio = (): DatosSorteo => ({
  nombreArticulo: '',
  descripcion: '',
  fechaInicio: hoyISO(),
  fechaFin: '',
  puntosNecesarios: null,
  categoria: ''
});

@Component({
  selector: 'app-admin-sorteo',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule],
  standalone: true,
  templateUrl: './admin-sorteo.component.html',
  styleUrl: './admin-sorteo.component.css'
})
export class AdminSorteoComponent {
  sorteo = sorteoVacio();
  selectedFile: File | null = null;
  message = '';
  errores: string[] = [];
  readonly envio = new EnvioUnico();

  readonly hoy = hoyISO();
  // El último día cuenta entero: cierra en su medianoche, y eso también tiene que caber en el plazo.
  readonly ultimoDia = enDiasISO(PLAZO_SORTEO.maximoDias - 1);

  constructor(private readonly admin: AdminService) {}

  onFile(evt: Event) {
    this.selectedFile = (evt.target as HTMLInputElement).files?.[0] ?? null;
  }

  submit(campoImagen?: HTMLInputElement) {
    if (this.envio.enCurso()) {
      return;
    }
    this.message = '';
    this.errores = this.validar();
    if (this.errores.length > 0) {
      return;
    }
    this.envio.enviar(() => this.admin.createSorteo(this.sorteo, this.selectedFile), {
      next: () => {
        this.message = 'Sorteo publicado correctamente.';
        this.sorteo = sorteoVacio();
        this.selectedFile = null;
        if (campoImagen) campoImagen.value = '';
      },
      error: (err) => this.errores = [mensajeDeError(err, 'No se ha podido publicar el sorteo. Inténtalo de nuevo.')]
    });
  }

  private validar(): string[] {
    const { nombreArticulo, descripcion, puntosNecesarios, categoria } = this.sorteo;
    const errores: string[] = [];
    if (!nombreArticulo.trim()) errores.push('Escribe el nombre del artículo.');
    if (!descripcion.trim()) errores.push('Escribe la descripción.');
    errores.push(...this.erroresDeFechas());
    if (!Number.isInteger(puntosNecesarios) || puntosNecesarios! < 1) {
      errores.push('El coste debe ser un número entero de puntos mayor que cero.');
    }
    if (!categoria) errores.push('Selecciona una categoría.');
    const errorImagen = this.selectedFile ? errorDeImagen(this.selectedFile) : 'Añade una imagen del producto.';
    if (errorImagen) errores.push(errorImagen);
    return errores;
  }

  private erroresDeFechas(): string[] {
    const { fechaInicio, fechaFin } = this.sorteo;
    if (!fechaInicio || !fechaFin) return ['Indica la fecha de inicio y la de fin.'];
    if (fechaFin < fechaInicio) return ['La fecha de fin no puede ser anterior a la de inicio.'];
    switch (fueraDePlazo(fechaFin, PLAZO_SORTEO)) {
      case 'pronto': return ['La fecha de fin ya ha pasado.'];
      case 'tarde': return [`El sorteo debe terminar en los próximos ${PLAZO_SORTEO.maximoDias} días.`];
      default: return [];
    }
  }
}

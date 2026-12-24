import { ChangeDetectionStrategy, Component, ElementRef, ViewChild } from '@angular/core';
import { HeaderComponent } from '../../components/header/header.component';
import { FooterComponent } from "../../components/footer/footer.component";
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';


import { CreateSubastaService, SubastaCreateDTO } from '../../services/create-auction.service';
import { AuthService } from '../../services/auth.service';
import { EnvioUnico } from '../../utils/envio';
import { mensajeDeError } from '../../utils/errores-api';
import { PLAZO_SUBASTA, enDiasISO, fueraDePlazo, hoyISO } from '../../utils/fechas';
import { errorDeImagen } from '../../utils/imagen';

@Component({
  selector: 'app-create-auction',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [
    HeaderComponent,
    FooterComponent,
    FormsModule
],
  templateUrl: './create-auction.component.html',
  styleUrls: ['./create-auction.component.css']
})
export class CreateAuctionComponent {
    @ViewChild('resumenErrores') resumenErrores?: ElementRef<HTMLElement>;

    imagen: File | null = null;
    imagenPreview: string | ArrayBuffer | null = null;
    subasta: SubastaCreateDTO = {
        fechaInicial: hoyISO(),
        fechaFinal: '',
        precioInicial: 0,
        subastaNormal: true,
        nombreArticulo: '',
        descripcion: '',
        creadorId: 1,
        categoria: ''
    };
    errores: string[] = [];
    errorImagen = '';
    readonly envio = new EnvioUnico();
    horaFinal = '';
    fechaMinima = hoyISO();
    fechaMaxima = enDiasISO(PLAZO_SUBASTA.maximoDias);

    constructor(private readonly crearSubastaService: CreateSubastaService, private readonly router: Router, private readonly authService: AuthService) {}

    onSubmit() {
        if (this.envio.enCurso()) {
            return;
        }

        this.errores = this.validar();
        if (this.errores.length > 0) {
            this.mostrarErrores();
            return;
        }

        const user = this.authService.currentUser.value;
        if (!user) {
            this.errores = ['Debes iniciar sesión para publicar una subasta.'];
            this.mostrarErrores();
            return;
        }

        this.subasta.creadorId = user.usuarioID;

        const formData = new FormData();
        const datos = { ...this.subasta, fechaFinal: this.cierreElegido() };
        formData.append('subasta', new Blob([JSON.stringify(datos)], { type: 'application/json' }));
        if (this.imagen) {
            formData.append('imagen', this.imagen);
        }

        this.envio.enviar(() => this.crearSubastaService.crearSubasta(formData), {
            next: () => {
                // Publicar da puntos.
                this.authService.refrescarPerfil();
                this.router.navigate(['/']);
            },
            error: (err) => {
                this.errores = [this.motivoDelFallo(err)];
                this.mostrarErrores();
            }
        });
    }

    onImgSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        this.errorImagen = '';

        if (!input.files || input.files.length === 0) {
            return;
        }

        const archivo = input.files[0];

        const motivo = errorDeImagen(archivo);
        if (motivo) {
            this.rechazarImagen(input, motivo);
            return;
        }

        this.imagen = archivo;

        const reader = new FileReader();
        reader.onload = () => {
            this.imagenPreview = reader.result;
        };
        reader.readAsDataURL(archivo);
    }

    private validar(): string[] {
        const errores: string[] = [];

        if (!this.subasta.nombreArticulo?.trim()) {
            errores.push('Escribe el nombre del producto.');
        }
        if (this.subasta.precioInicial === null || this.subasta.precioInicial === undefined || this.subasta.precioInicial < 0) {
            errores.push('El precio base debe ser un número igual o mayor que 0.');
        }
        if (!this.subasta.descripcion?.trim()) {
            errores.push('Escribe la descripción del artículo.');
        }
        if (!this.subasta.categoria) {
            errores.push('Selecciona una categoría.');
        }
        if (!this.subasta.fechaFinal) {
            errores.push('Indica la fecha de finalización.');
        } else {
            const motivo = fueraDePlazo(this.cierreElegido(), PLAZO_SUBASTA);
            if (motivo === 'pronto') errores.push('La subasta debe cerrar dentro de al menos una hora.');
            if (motivo === 'tarde') errores.push(`La subasta debe cerrar en los próximos ${PLAZO_SUBASTA.maximoDias} días.`);
        }
        if (this.imagenPreview === null) {
            errores.push(this.errorImagen || 'Añade una imagen del artículo.');
        }

        return errores;
    }

    private rechazarImagen(input: HTMLInputElement, mensaje: string): void {
        input.value = '';
        this.imagen = null;
        this.imagenPreview = null;
        this.errorImagen = mensaje;
    }

    private motivoDelFallo(err: any): string {
        return mensajeDeError(err, err?.status === 413
            ? 'La imagen es demasiado grande.'
            : 'Ha ocurrido un error al publicar la subasta. Inténtalo de nuevo.');
    }

    private mostrarErrores(): void {
        setTimeout(() => this.resumenErrores?.nativeElement.focus());
    }

    /** Día elegido más la hora de cierre, si se indicó; sin hora cierra a la medianoche de ese día. */
    private cierreElegido(): string {
        return this.horaFinal ? `${this.subasta.fechaFinal}T${this.horaFinal}` : this.subasta.fechaFinal;
    }
}

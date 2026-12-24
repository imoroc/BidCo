import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnDestroy, OnInit, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { HeaderComponent } from '../../components/header/header.component';
import { ProductDetailsComponent } from '../../components/product-details/product-details.component';
import { ExpertCommentsComponent } from '../../components/expert-comments/expert-comments.component';
import { FooterComponent } from "../../components/footer/footer.component";

import { AuthService } from '../../services/auth.service';
import { ProductoService, PujaCreateDTO, PujaResponseDTO, PujaSorteoCreateDTO } from '../../services/product.service';
import { CommentService } from '../../services/comment.service';
import { AuthExpertService } from '../../services/auth.expert.service';
import { ahoraMs, cierreMs, hoyISO, textoCuentaAtras } from '../../utils/fechas';
import { SesionActivaService } from '../../services/sesion-activa.service';
import { EstadoSubasta } from '../../services/subasta-directo.service';

@Component({
  selector: 'app-product',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [CurrencyPipe, RouterLink, FormsModule, HeaderComponent, ProductDetailsComponent, ExpertCommentsComponent, FooterComponent],
  templateUrl: './product.component.html',
  styleUrls: ['./product.component.css']
})
export class ProductComponent implements OnInit, OnDestroy {
    private readonly sesionActiva = inject(SesionActivaService);
    private readonly destroyRef = inject(DestroyRef);
    /** Para volver a esta ficha después de iniciar sesión. */
    readonly rutaActual = inject(Router).url;
    product: any;
    productId = 0;
    tipo = '';
    /** Motivo por el que no se puede mostrar la ficha; null mientras carga y cuando hay producto. */
    fallo: 'no-encontrado' | 'sin-conexion' | null = null;
    isBlindAuction = false;
    isRaffle = false;
    countdown = '';
    // Texto para la región aria-live: solo cambia con sucesos relevantes (fin del plazo, nuevo precio).
    anuncio = '';
    private countdownInterval: ReturnType<typeof setInterval> | null = null;

    user: any;
    isLoggedIn = false;
    cantidadPuja: number | null = null;
    readonly incrementos = [5, 10, 25];
    mensaje: { tipo: 'error' | 'exito'; texto: string } | null = null;
    errorFormulario = '';
    // Diálogo nativo: el navegador atrapa el foco, cierra con Escape y devuelve el foco al abrirlo.
    private readonly modalExperto = viewChild<ElementRef<HTMLDialogElement>>('modalExperto');
    candidatoGanadorPuja: string | null = null;
    private liderId: number | null = null;
    ganadorSorteo: string | null = null;

    expert: any;
    isExpert = false;
    comments: any[] = [];
    isExpertComment = false;
    editandoComentario = false;
    comentarioAEditar: any = null;
    estimatedPrice = 0;
    reviewText = '';
    comentarioEditado = { comment: '', estimated_price: 0 };

    constructor(
        private route: ActivatedRoute,
        private authService: AuthService,
        private expertAuthService: AuthExpertService,
        private productoService: ProductoService,
        private commentService: CommentService
    ) {}

    ngOnInit() {
        this.productId = Number(this.route.snapshot.paramMap.get('id'));
        this.tipo = this.route.snapshot.data['tipo'];
        this.isRaffle = this.tipo === 'sorteo';

        this.seguirSesion();
        this.cargarProducto();
        if (this.tipo === 'subasta') {
            this.cargarComentarios();
            this.cargarPujaMaxima();
        }
    }

    /** Importe que hay que superar: la puja más alta o, si aún no hay ninguna visible, el precio base. */
    get precioVigente(): number {
        return Number(this.product.precioFinal) > 0 ? Number(this.product.precioFinal) : Number(this.product.precioInicial);
    }

    /** Rellena el importe; la puja solo se envía al confirmarla. */
    pujaRapida(incremento: number) {
        this.limpiarMensaje();
        this.cantidadPuja = Math.round((this.precioVigente + incremento) * 100) / 100;
    }

    get finalizada(): boolean {
        return this.countdown === 'Finalizada';
    }

    get tituloPanel(): string {
        if (!this.isLoggedIn) return 'Únete a BidCo';
        if (this.isRaffle) return 'Tus Puntos:';
        if (this.finalizada) return this.candidatoGanadorPuja ? 'Vendido Por:' : 'Precio Base:';
        if (this.isBlindAuction) return 'Subasta a Ciegas';
        return Number(this.product.precioFinal) > 0 ? 'Precio Actual:' : 'Precio Base:';
    }

    /** Cada experto valora una subasta una sola vez. */
    get puedeComentar(): boolean {
        return !this.comments.some((comment) => comment.trabajadorID === this.expert?.trabajadorID);
    }

    private seguirSesion() {
        this.sesionActiva.estado$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ conectado, esExperto }) => {
            this.isLoggedIn = conectado;
            this.isExpert = esExperto;
        });
        this.authService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => this.user = user);
        this.expertAuthService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((expert) => this.expert = expert);
    }

    private cargarProducto() {
        if (this.tipo !== 'subasta' && this.tipo !== 'sorteo') {
            console.error('Tipo de producto no válido');
            return;
        }
        const peticion = this.isRaffle
            ? this.productoService.getSorteoPorId(this.productId)
            : this.productoService.getSubastaPorId(this.productId);
        peticion.subscribe({
            next: (product) => {
                const precioAnterior: number | undefined = this.product?.precioFinal;
                this.product = product;
                if (this.isRaffle) {
                    this.setupCountdown(product.fechaFin);
                    return;
                }
                this.isBlindAuction = !product.subastaNormal;
                this.setupCountdown(product.fechaFinal);
                this.anunciarCambioDePrecio(precioAnterior, product.precioFinal);
            },
            error: (err) => {
                if (!this.product) this.fallo = err?.status === 404 || err?.status === 400 ? 'no-encontrado' : 'sin-conexion';
            }
        });
    }

    private cargarComentarios() {
        this.commentService.getComments(this.productId).subscribe({
            next: (comments) => this.comments = comments ?? [],
            error: () => this.comments = []
        });
    }

    private cargarPujaMaxima() {
        this.productoService.obtenerPujaMaximaPorSubasta(this.productId).subscribe({
            next: (puja) => {
                if (!puja?.pujadorID) return;
                this.liderId = puja.pujadorID;
                this.productoService.getPerfilPublicoPorId(puja.pujadorID).subscribe((profile) => {
                    this.candidatoGanadorPuja = profile.privacidadAnonimoPujas ? 'Anónimo' : profile.nombreUsuario;
                });
            },
            // Sin pujas o subasta a ciegas en curso: no hay candidato que mostrar.
            error: () => {},
        });
    }

    /** La ficha recibe en directo cada puja: el panel usa el mismo precio y el mismo cierre. */
    aplicarEstado(estado: EstadoSubasta) {
        if (!this.product || this.tipo !== 'subasta') return;
        const anterior = this.product.precioFinal;
        if (estado.precioFinal !== null && estado.precioFinal !== anterior) {
            this.product = { ...this.product, precioFinal: estado.precioFinal };
            this.anunciarCambioDePrecio(anterior, estado.precioFinal);
            // A quien lideraba se le acaba de devolver el saldo retenido.
            if (this.user && this.liderId === this.user.usuarioID) this.authService.refrescarUsuario();
            this.cargarPujaMaxima();
        }
        if (estado.fechaFinal !== null && cierreMs(estado.fechaFinal) !== cierreMs(this.product.fechaFinal)) {
            this.product = { ...this.product, fechaFinal: estado.fechaFinal };
            this.setupCountdown(estado.fechaFinal);
        }
    }

    private trasParticipar(texto: string) {
        this.cantidadPuja = null;
        this.authService.refrescarUsuario();
        this.cargarProducto();
        if (!this.isRaffle) this.cargarPujaMaxima();
        this.mostrarMensaje('exito', texto);
    }

    private mostrarMensaje(tipo: 'error' | 'exito', texto: string) {
        this.mensaje = { tipo, texto };
    }

    private textoDeError(err: any, porDefecto: string): string {
        const texto = err?.error?.message;
        return typeof texto === 'string' && texto.trim() ? texto : porDefecto;
    }

    anunciar(texto: string) {
        this.anuncio = texto;
    }

    // Avisa del nuevo precio solo si ya había uno cargado y ha cambiado (no en la primera carga).
    anunciarCambioDePrecio(anterior: number | undefined, actual: number) {
        if (this.isBlindAuction || anterior === undefined || anterior === actual) return;
        const importe = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(actual);
        this.anunciar(`El precio actual es ${importe}.`);
    }

    limpiarMensaje() {
        this.mensaje = null;
    }

    onSubmit() {
        this.mensaje = null;
        if (!this.user) {
            this.mostrarMensaje('error', 'Tu perfil todavía se está cargando. Inténtalo de nuevo en un momento.');
            return;
        }
        if (this.user.usuarioID == this.product.creadorId) {
            this.mostrarMensaje('error', 'No puedes pujar en una subasta que has creado.');
            return;
        }
        if (this.cantidadPuja == null) {
            this.mostrarMensaje('error', 'Debes ingresar una cantidad.');
            return;
        }

        if (this.isRaffle && this.product.puntosNecesarios > this.cantidadPuja) {
            this.mostrarMensaje('error', 'La cantidad dada debe ser mayor a la mínima para participar.');
            return;
        } else if (this.isBlindAuction && this.product.precioInicial >= this.cantidadPuja) {
            this.mostrarMensaje('error', 'La puja tiene que ser mayor que el precio base del producto.');
            return;
        } else if (!this.isBlindAuction && !this.isRaffle && this.precioVigente >= this.cantidadPuja) {
            this.mostrarMensaje('error', 'La puja tiene que ser mayor que el precio actual del producto.');
            return;
        } else if (this.isRaffle && this.cantidadPuja > this.user.puntos) {
            this.mostrarMensaje('error', 'No tienes suficientes puntos para participar.');
            return;
        }
        // El saldo lo comprueba el servidor: al volver a pujar se libera la puja propia anterior y aquí no se sabe.

        if (this.isRaffle) {
            const nuevaPujaSorteo: PujaSorteoCreateDTO = {
                puntos: this.cantidadPuja,
                fecha: hoyISO(),
                sorteoId: this.productId,
                pujadorId: this.user.usuarioID
            };
            this.productoService.crearPujaSorteo(nuevaPujaSorteo).subscribe({
                next: () => this.trasParticipar('Has entrado en el sorteo correctamente.'),
                error: (err) => this.mostrarMensaje('error', this.textoDeError(err, 'No se ha podido realizar la puja. Inténtalo de nuevo.'))
            });
        } else {
            const nuevaPuja: PujaCreateDTO = {
                importe: this.cantidadPuja,
                fecha: hoyISO(),
                subastaId: this.productId,
                pujadorId: this.user.usuarioID
            };
            this.productoService.crearPuja(nuevaPuja).subscribe({
                next: () => this.trasParticipar('Tu puja se ha registrado correctamente.'),
                error: (err) => this.mostrarMensaje('error', this.textoDeError(err, 'No se ha podido realizar la puja. Inténtalo de nuevo.'))
            });
        }
    }

    setupCountdown(endDateString: string) {
        // El servidor solo permite finalizarlo a partir de su hora de cierre,
        // así que se espera unos segundos de margen.
        const endDate = cierreMs(endDateString);

        this.detenerCuentaAtras();
        const actualizar = () => {
            const distance = endDate - ahoraMs();
            if (distance <= 0) {
                this.detenerCuentaAtras();
                this.alLlegarACero();
                return;
            }
            this.countdown = textoCuentaAtras(distance, true);
        };
        this.countdownInterval = setInterval(actualizar, 1000);
        actualizar();
    }

    /**
     * Una puja de última hora prolonga el cierre de una subasta (anti-sniping) y esta ficha puede
     * tener el plazo desactualizado: antes de darla por terminada se consulta el plazo vigente.
     */
    private alLlegarACero() {
        if (this.tipo !== 'subasta') {
            this.cerrarCuentaAtras();
            return;
        }
        this.productoService.getSubastaPorId(this.productId).subscribe({
            next: (subasta) => {
                this.product = subasta;
                if (cierreMs(subasta.fechaFinal) > ahoraMs()) {
                    this.anunciar('Se ha prolongado el plazo porque entró una puja en los últimos minutos.');
                    this.setupCountdown(subasta.fechaFinal);
                } else {
                    this.cerrarCuentaAtras();
                }
            },
            error: () => this.cerrarCuentaAtras()
        });
    }

    private cerrarCuentaAtras() {
        const estabaEnCurso = this.countdown !== '' && !this.finalizada;
        this.countdown = "Finalizada";
        if (estabaEnCurso) this.anunciar(this.isRaffle ? 'El sorteo ha finalizado.' : 'La subasta ha finalizado.');
        if (this.tipo === 'sorteo') this.cerrarSorteo();
        else this.cerrarSubasta();
    }

    /** Solo quien tiene sesión puede pedir el cierre; para las visitas lo hace el servidor cada minuto. */
    private get puedeCerrar(): boolean {
        return this.product.ganador == null && this.isLoggedIn && !this.isExpert;
    }

    private cerrarSubasta() {
        if (!this.puedeCerrar) {
            this.cargarPujaMaxima();
            return;
        }
        this.productoService.finalizarSubasta(this.productId).subscribe({
            next: () => {
                this.authService.refrescarUsuario();
                this.cargarPujaMaxima();
                // En una subasta a ciegas el precio definitivo se conoce ahora.
                this.productoService.getSubastaPorId(this.productId).subscribe((subasta) => this.product = subasta);
            },
            error: () => this.cargarPujaMaxima()
        });
    }

    private cerrarSorteo() {
        if (!this.puedeCerrar) {
            this.setGanadorSorteo();
            return;
        }
        this.productoService.finalizarSorteo(this.productId).subscribe({
            next: (sorteo) => {
                this.product = sorteo;
                this.setGanadorSorteo();
            },
            error: () => {}
        });
    }

    ngOnDestroy() {
        // Sin esto, al salir de la ficha el intervalo seguiría vivo (y podría finalizar la subasta equivocada).
        this.detenerCuentaAtras();
    }

    private detenerCuentaAtras() {
        if (this.countdownInterval !== null) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
    }

    setGanadorSorteo() {
        if (this.product.ganador == null) return;
        this.productoService.getPerfilPublicoPorId(this.product.ganador).subscribe((profile) => {
            this.ganadorSorteo = profile.privacidadAnonimoPujas ? 'Anónimo' : profile.nombreUsuario;
        });
    }

    openExpertForm() {
        this.modalExperto()?.nativeElement.showModal();
    }

    editExpertForm(comment: any) {
        this.editandoComentario = true;
        this.comentarioAEditar = comment;
        this.comentarioEditado = { comment: comment.comentario, estimated_price: comment.precioEstimado };
        this.modalExperto()?.nativeElement.showModal();
    }

    closeExpertForm() {
        this.modalExperto()?.nativeElement.close();
    }

    // Se ejecuta al cerrarse el diálogo (botones, Escape o código): deja el formulario limpio.
    alCerrarModal() {
        this.errorFormulario = '';
        this.editandoComentario = false;
        this.comentarioEditado = { comment: '', estimated_price: 0 };
    }

    handleFormSubmit() {
        this.errorFormulario = '';
        if (!this.comentarioEditado.comment || this.comentarioEditado.estimated_price <= 0) {
            this.errorFormulario = 'Debes completar todos los campos requeridos.';
            return;
        }
        if (this.editandoComentario) this.saveEdit();
        else this.submitReview();
    }

    submitReview() {
        const productId = Number(this.route.snapshot.paramMap.get('id'));
        const nuevoComentario = {
            comentario: this.comentarioEditado.comment,
            precioEstimado: this.comentarioEditado.estimated_price,
            subastaID: productId,
            trabajadorId: this.expert.trabajadorID
        };

        this.commentService.createComment(nuevoComentario).subscribe({
            next: (res) => {
                this.comments.push(res);
                this.closeExpertForm();
            },
            error: (err) => {
                console.error('Error al crear comentario:', err);
                this.errorFormulario = this.textoDeError(err, 'No se ha podido publicar la valoración. Inténtalo de nuevo.');
            }
        });
    }

    saveEdit(): void {
        if (!this.editandoComentario) return;
        const productId = Number(this.route.snapshot.paramMap.get('id'));
        const updatedComentario = {
            comentario: this.comentarioEditado.comment,
            precioEstimado: this.comentarioEditado.estimated_price,
            subastaID: productId,
            trabajadorId: this.expert.trabajadorID
        };

        this.commentService.editComment(this.comentarioAEditar.comentarioID, updatedComentario).subscribe({
            next: () => {
                this.closeExpertForm();
                this.cargarComentarios();
            },
            error: (err) => {
                console.error('Error al editar comentario:', err);
                this.errorFormulario = this.textoDeError(err, 'No se han podido guardar los cambios. Inténtalo de nuevo.');
            }
        });
    }

    cancelEdit(): void { this.closeExpertForm(); }
}

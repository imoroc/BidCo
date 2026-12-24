import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';

import { BehaviorSubject, NEVER, Subject, of, throwError } from 'rxjs';

import { AuthExpertService } from '../../services/auth.expert.service';
import { AuthService } from '../../services/auth.service';
import { CommentService } from '../../services/comment.service';
import { ProductoService } from '../../services/product.service';
import { SubastaDirectoService } from '../../services/subasta-directo.service';
import { TIEMPO_ARRANQUE_MS } from '../../utils/reintentos';
import { ProductComponent } from './product.component';

describe('ProductComponent', () => {
  let component: ProductComponent;
  let fixture: ComponentFixture<ProductComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProductComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('tiene una región aria-live educada para los avisos', () => {
    const region = fixture.nativeElement.querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
  });

  it('no anuncia el precio en la primera carga', () => {
    component.anunciarCambioDePrecio(undefined, 100);
    expect(component.anuncio).toBe('');
  });

  it('no anuncia nada si el precio no ha cambiado', () => {
    component.anunciarCambioDePrecio(100, 100);
    expect(component.anuncio).toBe('');
  });

  it('anuncia el nuevo precio cuando cambia', () => {
    component.anunciarCambioDePrecio(100, 112.5);
    expect(component.anuncio).toContain('El precio actual es');
    expect(component.anuncio).toContain('112,50');
  });

  it('no anuncia el precio en una subasta a ciegas', () => {
    component.isBlindAuction = true;
    component.anunciarCambioDePrecio(100, 120);
    expect(component.anuncio).toBe('');
  });
});

describe('ProductComponent con datos', () => {
  const futuro = new Date(Date.now() + 3_600_000).toISOString();
  const pasado = '2020-01-01T00:00:00Z';
  const normal = {
    subastaID: 9, nombreArticulo: 'Reloj', descripcion: 'De bolsillo', fechaFinal: futuro, precioInicial: 10,
    precioFinal: 50, imagen: 'reloj.jpg', creadorId: 1, subastaNormal: true, tieneGanador: false
  };

  let productos: jasmine.SpyObj<ProductoService>;
  let auth: { isLoggedIn$: BehaviorSubject<boolean>; currentUser$: BehaviorSubject<any>; refrescarPerfil: jasmine.Spy };
  let fixture: ComponentFixture<ProductComponent>;

  function crear(opciones: { tipo?: string; producto?: any; usuario?: any; fallo?: number } = {}): ProductComponent {
    const { tipo = 'subasta', producto = normal, usuario = null, fallo } = opciones;
    const respuesta = fallo === undefined ? of(producto) : throwError(() => ({ status: fallo }));
    productos = jasmine.createSpyObj<ProductoService>('ProductoService', [
      'getSubastaPorId', 'getSorteoPorId', 'getPerfilPublicoPorId', 'obtenerPujaMaximaPorSubasta', 'obtenerHistorialPujas',
      'crearPuja', 'crearPujaSorteo', 'obtenerGanados', 'finalizarSubasta', 'finalizarSorteo'
    ]);
    productos.getSubastaPorId.and.returnValue(respuesta);
    productos.getSorteoPorId.and.returnValue(respuesta);
    productos.getPerfilPublicoPorId.and.returnValue(of({ nombreUsuario: 'Ana', privacidadAnonimoPujas: false }));
    productos.obtenerPujaMaximaPorSubasta.and.returnValue(of({ pujador: 'A***', importe: 50, fecha: '2026-11-11' }));
    productos.obtenerGanados.and.returnValue(of({ subastas: [], sorteos: [] }));
    productos.obtenerHistorialPujas.and.returnValue(of([]));
    productos.crearPuja.and.returnValue(of({} as any));
    productos.finalizarSubasta.and.returnValue(of(undefined));
    productos.finalizarSorteo.and.returnValue(of(producto));
    auth = {
      isLoggedIn$: new BehaviorSubject(usuario !== null),
      currentUser$: new BehaviorSubject(usuario),
      refrescarPerfil: jasmine.createSpy('refrescarPerfil')
    };
    TestBed.configureTestingModule({
      imports: [ProductComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', '9']]), data: { tipo } } } },
        { provide: ProductoService, useValue: productos },
        { provide: AuthService, useValue: auth },
        { provide: AuthExpertService, useValue: { isLoggedIn$: of(false), currentUser$: of(null) } },
        { provide: CommentService, useValue: { getComments: () => of([]) } },
        { provide: SubastaDirectoService, useValue: { seguir: () => NEVER } }
      ]
    });
    fixture = TestBed.createComponent(ProductComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const texto = () => fixture.nativeElement.textContent as string;

  afterEach(() => fixture.destroy());

  it('explica que el artículo no existe en lugar de dejar la ficha vacía', () => {
    crear({ fallo: 404 });
    expect(texto()).toContain('No encontramos este artículo');
    expect(fixture.nativeElement.querySelector('app-product-details')).toBeNull();
  });

  it('distingue un fallo de conexión de un artículo inexistente', () => {
    crear({ fallo: 500 });
    expect(texto()).toContain('No se ha podido cargar el artículo');
  });

  it('espera a que el servidor arranque antes de darlo por perdido y permite reintentar', fakeAsync(() => {
    crear({ fallo: 503 });
    expect(texto()).not.toContain('No se ha podido cargar el artículo');
    tick(TIEMPO_ARRANQUE_MS);
    fixture.detectChanges();
    expect(texto()).toContain('No se ha podido cargar el artículo');

    productos.getSubastaPorId.and.returnValue(of(normal));
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.ficha-fallo button');
    boton.click();
    fixture.detectChanges();
    expect(texto()).toContain('Reloj');
    fixture.destroy();
  }));

  it('un sorteo no pide la puja más alta de una subasta', () => {
    crear({ tipo: 'sorteo', producto: { sorteoID: 9, fechaFin: futuro, puntosNecesarios: 5, imagen: 'x.jpg' } });
    expect(productos.obtenerPujaMaximaPorSubasta).not.toHaveBeenCalled();
  });

  it('sin pujas muestra el precio base, no cero', () => {
    const c = crear({ producto: { ...normal, precioFinal: 0 }, usuario: { usuarioID: 2, saldo: 100 } });
    expect(c.precioVigente).toBe(10);
    expect(c.tituloPanel).toBe('Precio Base:');
  });

  it('lleva al panel el precio y el cierre que llegan en directo', () => {
    const c = crear({ usuario: { usuarioID: 2, saldo: 100 } });
    const ampliado = new Date(Date.parse(futuro) + 300_000).toISOString();

    c.aplicarEstado({ precioFinal: 75, fechaFinal: ampliado });

    expect(c.precioVigente).toBe(75);
    expect(c.product.fechaFinal).toBe(ampliado);
    expect(c.anuncio).toContain('75,00');
  });

  it('con cada puja que llega actualiza el saldo: puede que se le haya devuelto a quien mira', () => {
    const c = crear({ usuario: { usuarioID: 3, saldo: 100 } });
    c.aplicarEstado({ precioFinal: 75, fechaFinal: null });
    expect(auth.refrescarPerfil).toHaveBeenCalledTimes(1);
  });

  it('tras pujar refresca el saldo y no duplica las suscripciones a la sesión', () => {
    const c = crear({ usuario: { usuarioID: 2, saldo: 20 } });
    const suscritos = auth.currentUser$.observers.length;
    c.cantidadPuja = 60;

    c.onSubmit();

    expect(productos.crearPuja).toHaveBeenCalled();
    expect(auth.refrescarPerfil).toHaveBeenCalledTimes(1);
    expect(auth.currentUser$.observers.length).toBe(suscritos);
    expect(c.mensaje?.tipo).toBe('exito');
  });

  it('rechaza una puja que no supera el precio vigente sin llamar al servidor', () => {
    const c = crear({ usuario: { usuarioID: 2, saldo: 500 } });
    c.cantidadPuja = 50;
    c.onSubmit();
    expect(productos.crearPuja).not.toHaveBeenCalled();
    expect(c.mensaje?.tipo).toBe('error');
  });

  it('una visita no pide el cierre de una subasta vencida', () => {
    crear({ producto: { ...normal, fechaFinal: pasado } });
    expect(productos.finalizarSubasta).not.toHaveBeenCalled();
  });

  it('al cerrar una subasta a ciegas muestra quién ha ganado', () => {
    crear({ producto: { ...normal, subastaNormal: false, fechaFinal: pasado }, usuario: { usuarioID: 2, saldo: 5 } });
    fixture.detectChanges();
    expect(productos.finalizarSubasta).toHaveBeenCalledOnceWith(9);
    expect(texto()).toContain('Ganador oficial');
    expect(texto()).toContain('A***');
  });

  describe('al terminar', () => {
    const cerrada = { ...normal, fechaFinal: pasado, tieneGanador: true };
    const usuario = { usuarioID: 2, saldo: 5, puntos: 5 };

    /** Los identificadores se consultan al servidor: el nombre del ganador va enmascarado. */
    function crearCon(ganados: number[], opciones: Parameters<typeof crear>[0]) {
      const c = crear({ ...opciones, usuario: null });
      productos.obtenerGanados.and.returnValue(of({ subastas: ganados, sorteos: ganados }));
      auth.isLoggedIn$.next(true);
      auth.currentUser$.next(usuario);
      fixture.detectChanges();
      return c;
    }

    it('felicita a quien ha ganado la subasta', () => {
      crearCon([9], { producto: cerrada });
      expect(productos.obtenerGanados).toHaveBeenCalledOnceWith(2);
      expect(texto()).toContain('¡Has ganado!');
    });

    it('a los demás solo les enseña quién ha ganado', () => {
      crearCon([4], { producto: cerrada });
      expect(texto()).toContain('A***');
      expect(texto()).not.toContain('¡Has ganado!');
    });

    it('en un sorteo muestra el nombre enmascarado y felicita al ganador', () => {
      crearCon([9], {
        tipo: 'sorteo',
        producto: { sorteoID: 9, fechaFin: pasado, puntosNecesarios: 5, imagen: 'x.jpg', ganador: 'B***', tieneGanador: true }
      });
      expect(texto()).toContain('B***');
      expect(texto()).toContain('¡Has ganado!');
    });

    it('un sorteo sin participantes no pregunta por el ganador', () => {
      crearCon([], {
        tipo: 'sorteo',
        producto: { sorteoID: 9, fechaFin: pasado, puntosNecesarios: 5, imagen: 'x.jpg', ganador: null, tieneGanador: false }
      });
      expect(productos.obtenerGanados).not.toHaveBeenCalled();
      expect(texto()).toContain('Sin participantes');
    });

    it('si el servidor se adelanta a cerrarla muestra el resultado igualmente', () => {
      const abierta = { ...normal, fechaFinal: pasado };
      crear({ producto: abierta });
      productos.finalizarSubasta.and.returnValue(throwError(() => ({ status: 409 })));
      productos.getSubastaPorId.and.returnValue(of(cerrada));
      productos.obtenerGanados.and.returnValue(of({ subastas: [9], sorteos: [] }));
      fixture.componentInstance.user = usuario;
      fixture.componentInstance.isLoggedIn = true;
      fixture.componentInstance['cerrarSubasta']();
      fixture.detectChanges();
      expect(texto()).toContain('¡Has ganado!');
    });
  });

  it('un doble envío hace una sola puja y el botón queda desactivado mientras tanto', () => {
    const c = crear({ usuario: { usuarioID: 2, saldo: 500 } });
    const respuesta = new Subject<any>();
    productos.crearPuja.and.returnValue(respuesta);
    c.cantidadPuja = 60;

    c.onSubmit();
    c.onSubmit();
    fixture.detectChanges();
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.bid-form button[type="submit"]');
    expect(productos.crearPuja).toHaveBeenCalledTimes(1);
    expect(boton.disabled).toBeTrue();

    respuesta.next({});
    respuesta.complete();
    fixture.detectChanges();
    expect(boton.disabled).toBeFalse();
  });

  it('a una visita la lleva a iniciar sesión con la ruta de vuelta', () => {
    crear();
    const enlace: HTMLAnchorElement = fixture.nativeElement.querySelector('.login-prompt a');
    expect(enlace.getAttribute('href')).toContain('/login?returnUrl=');
  });

  it('los importes rápidos rellenan la puja sin enviarla', () => {
    const c = crear({ usuario: { usuarioID: 2, saldo: 500 } });
    fixture.nativeElement.querySelector('.pujas-rapidas button').click();
    expect(c.cantidadPuja).toBe(55);
    expect(productos.crearPuja).not.toHaveBeenCalled();
  });
});

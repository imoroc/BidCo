import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';

import { AvisoArranqueComponent } from '../components/aviso-arranque/aviso-arranque.component';
import { ArranqueServidorService } from './arranque-servidor.service';

describe('Aviso de arranque del servidor', () => {
  function crear() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AvisoArranqueComponent);
    const texto = () => {
      fixture.detectChanges();
      return (fixture.nativeElement.querySelector('[role="status"]') as HTMLElement).textContent!.trim();
    };
    TestBed.inject(ArranqueServidorService).despertar();
    return { texto, ping: () => http.expectOne(r => r.url.endsWith('/ping')) };
  }

  it('no aparece si el servidor contesta pronto', fakeAsync(() => {
    const { texto, ping } = crear();
    tick(1000);
    ping().flush('pong');
    tick(10_000);
    expect(texto()).toBe('');
  }));

  it('aparece si tarda y se quita en cuanto contesta', fakeAsync(() => {
    const { texto, ping } = crear();
    tick(3000);
    expect(texto()).toBe('');
    tick(1000);
    expect(texto()).toContain('El servidor se está despertando');
    ping().flush('pong');
    expect(texto()).toBe('');
  }));

  it('sigue puesto mientras el servidor devuelve errores de arranque', fakeAsync(() => {
    const { texto, ping } = crear();
    tick(4000);
    ping().flush('', { status: 503, statusText: 'Service Unavailable' });
    expect(texto()).toContain('despertando');
    tick(2000);
    ping().flush('pong');
    expect(texto()).toBe('');
  }));
});

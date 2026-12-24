import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { environment } from '../../environments/environment';
import { reintentarSiArranca } from '../utils/reintentos';
import { EN_SEGUNDO_PLANO } from './autenticacion.base';

/** Un servidor despierto contesta mucho antes: pasado este tiempo es que está arrancando. */
const ESPERA_ANTES_DE_AVISAR_MS = 3500;

/** Despierta el servidor al abrir la web (el plan gratuito de Render lo duerme) y dice si está tardando. */
@Injectable({ providedIn: 'root' })
export class ArranqueServidorService {
  private readonly http = inject(HttpClient);
  private readonly _despertando = signal(false);
  readonly despertando = this._despertando.asReadonly();

  despertar(): void {
    const aviso = setTimeout(() => this._despertando.set(true), ESPERA_ANTES_DE_AVISAR_MS);
    this.http.get(`${environment.apiUrl}/ping`, {
      responseType: 'text',
      context: new HttpContext().set(EN_SEGUNDO_PLANO, true)
    }).pipe(
      reintentarSiArranca(),
      finalize(() => {
        clearTimeout(aviso);
        this._despertando.set(false);
      })
    ).subscribe({
      error: () => {
        // Cada vista explica su propio fallo y ofrece reintentar.
      }
    });
  }
}

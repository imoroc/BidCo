import { DOCUMENT, Injectable, inject } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter } from 'rxjs';

import { ToastService } from './toast.service';

const CLAVE = 'recargaPorVersion';
/** Así falla import() en Chrome, Firefox y Safari cuando no encuentra el fichero de una vista. */
const FALLO_DE_FICHERO = /dynamically imported module|Importing a module script failed/i;

/**
 * Tras publicar una versión, una pestaña abierta antes pide ficheros que ya no existen y la navegación no hace
 * nada. Recargar trae la versión nueva; se hace una sola vez por si el fallo es otro, para no recargar sin fin.
 */
@Injectable({ providedIn: 'root' })
export class VersionNuevaService {
  private readonly documento = inject(DOCUMENT);
  private readonly toast = inject(ToastService);

  constructor() {
    inject(Router).events.pipe(filter(evento => evento instanceof NavigationEnd))
      .subscribe(() => this.anotar(false));
  }

  alFallarNavegacion({ error, url }: Pick<NavigationError, 'error' | 'url'>): void {
    if (!FALLO_DE_FICHERO.test(String(error?.message ?? error))) {
      return;
    }
    if (navigator.onLine !== false && this.anotar(true)) {
      this.abrir(url);
      return;
    }
    this.toast.error('No se ha podido abrir la página. Comprueba tu conexión e inténtalo de nuevo.');
  }

  /** Carga la página completa, no solo la vista. */
  abrir(url: string): void {
    this.documento.defaultView?.location.assign(url);
  }

  /** Recuerda si ya se ha recargado. Devuelve false si ya constaba o si no se puede guardar. */
  private anotar(recargada: boolean): boolean {
    try {
      const almacen = this.documento.defaultView!.sessionStorage;
      if (!recargada) {
        almacen.removeItem(CLAVE);
        return true;
      }
      if (almacen.getItem(CLAVE)) {
        return false;
      }
      almacen.setItem(CLAVE, '1');
      return true;
    } catch {
      return false;
    }
  }
}

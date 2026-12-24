import { ApplicationConfig, LOCALE_ID, inject, isDevMode, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { IMAGE_LOADER, registerLocaleData } from '@angular/common';
import { provideServiceWorker } from '@angular/service-worker';
import localeEs from '@angular/common/locales/es';
import { TitleStrategy, provideRouter, withNavigationErrorHandler, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './interceptors/auth.interceptor';
import { errorInterceptor } from './interceptors/error.interceptor';
import { relojInterceptor } from './interceptors/reloj.interceptor';
import { ArranqueServidorService } from './services/arranque-servidor.service';
import { SeoTitleStrategy } from './services/seo-title.strategy';
import { VersionNuevaService } from './services/version-nueva.service';
import { cloudinaryLoader } from './utils/cloudinary-loader';

registerLocaleData(localeEs);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: LOCALE_ID, useValue: 'es-ES' },
    { provide: IMAGE_LOADER, useValue: cloudinaryLoader },
    { provide: TitleStrategy, useExisting: SeoTitleStrategy },
    // Fundido corto entre vistas (View Transitions API); sin efecto en la carga inicial.
    provideRouter(
      routes,
      withViewTransitions({ skipInitialTransition: true }),
      withNavigationErrorHandler(error => inject(VersionNuevaService).alFallarNavegacion(error))
    ),
    // XHR y no fetch (el valor por defecto en Angular 22): zone.js vigila XHR, así que las respuestas
    // repintan la vista. Con fetch, los campos de los componentes no se actualizaban hasta un clic.
    provideHttpClient(withXhr(), withInterceptors([authInterceptor, errorInterceptor, relojInterceptor])),
    // No bloquea el arranque: la aplicación se muestra mientras el servidor despierta.
    provideAppInitializer(() => inject(ArranqueServidorService).despertar()),
    // Service worker solo en producción: guarda la aplicación para abrirla sin conexión. La API no se guarda
    // en caché (las pujas y los precios deben ser siempre los del servidor).
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { RUTAS_PUBLICAS, SUBASTAS, conSesion, infraccionesGraves, responderApi, simularApi } from './utiles';

const FICHA = {
  ...SUBASTAS[0], tieneGanador: false, precioInicial: 50, precioFinal: 120, descripcion: 'Reloj suizo de plata, con cadena.', creadorId: 7, imagen: 'logo.svg'
};

async function abrirFicha(page: Page, ficha: object = FICHA): Promise<void> {
  await simularApi(page);
  await responderApi(page, url => url.pathname === '/api/subastas/1', ficha);
  await responderApi(page, url => url.pathname === '/api/pujas/mayor/1', { pujador: 'M***', importe: 120, fecha: '2026-11-11' });
  await responderApi(page, url => url.pathname.endsWith('/publico'), { nombreUsuario: 'Ana', privacidadAnonimoPujas: false });
  await page.goto('/auction/product/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(FICHA.nombreArticulo);
}

/** Píxeles que el contenido sobresale del ancho de la ventana. */
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('Ficha de una subasta', () => {
  test('muestra el artículo sin infracciones graves de accesibilidad', async ({ page }, info) => {
    await abrirFicha(page);
    expect(await infraccionesGraves(page)).toEqual([]);
    await page.screenshot({ path: `e2e-resultados/capturas/${info.project.name}/ficha.png`, fullPage: true });
  });

  test('un artículo que no existe se explica y ofrece volver', async ({ page }) => {
    await simularApi(page);
    await responderApi(page, url => url.pathname === '/api/subastas/404', { message: 'No existe' }, 404);
    await page.goto('/auction/product/404');
    await expect(page.getByRole('heading', { name: 'No encontramos este artículo' })).toBeVisible();
    await page.getByRole('link', { name: 'Ver subastas' }).click();
    await expect(page).toHaveURL(/\/auction$/);
  });

  test('la carga no desplaza el contenido', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { cls: number };
      w.cls = 0;
      new PerformanceObserver(lista => {
        for (const e of lista.getEntries()) w.cls += (e as unknown as { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await abrirFicha(page);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.1);
  });
});

test.describe('Participar en una subasta', () => {
  test('un doble clic hace una sola puja', async ({ page }) => {
    let pujas = 0;
    await abrirFicha(page);
    await conSesion(page);
    await page.route(url => url.pathname === '/api/pujas', async ruta => {
      pujas++;
      await new Promise(resolver => setTimeout(resolver, 300));
      await ruta.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
    });
    await page.reload();
    await expect(page.getByText('M***')).toBeVisible();

    await page.getByRole('button', { name: 'Pujar 125 euros' }).click();
    await page.getByRole('button', { name: 'Realizar Puja' }).dblclick();
    await expect(page.getByText('Tu puja se ha registrado correctamente.')).toBeVisible();
    expect(pujas).toBe(1);
  });

  test('al cerrar felicita a quien ha ganado', async ({ page }) => {
    await abrirFicha(page, { ...FICHA, fechaFinal: '2026-01-01T00:00:00Z', tieneGanador: true });
    await conSesion(page);
    await responderApi(page, url => url.pathname === '/api/usuarios/5/ganados', { subastas: [1], sorteos: [] });
    await page.reload();
    await expect(page.getByText('¡Has ganado!')).toBeVisible();
    expect(await infraccionesGraves(page)).toEqual([]);
  });
});

test.describe('Ancho de la página', () => {
  for (const { ruta } of RUTAS_PUBLICAS) {
    test(`${ruta} cabe en un móvil estrecho`, async ({ page }) => {
      await simularApi(page);
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      expect(await desborde(page)).toBeLessThanOrEqual(0);
    });
  }
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { RUTAS_PUBLICAS, SUBASTAS, responderApi, simularApi } from './utiles';

const FICHA = { ...SUBASTAS[0], precioInicial: 50, precioFinal: 120, descripcion: 'Reloj suizo de plata, con cadena.', creadorId: 7, imagen: 'logo.svg' };

async function abrirFicha(page: Page): Promise<void> {
  await simularApi(page);
  await responderApi(page, url => url.pathname === '/api/subastas/1', FICHA);
  await responderApi(page, url => url.pathname.endsWith('/publico'), { nombreUsuario: 'Ana', privacidadAnonimoPujas: false });
  await page.goto('/auction/product/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(FICHA.nombreArticulo);
}

/** Píxeles que el contenido sobresale del ancho de la ventana. */
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('Ficha de una subasta', () => {
  test('muestra el artículo sin infracciones graves de accesibilidad', async ({ page }, info) => {
    await abrirFicha(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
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

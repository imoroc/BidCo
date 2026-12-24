import { expect, test } from '@playwright/test';
import { SUBASTAS, infraccionesGraves, responderApi, simularApi } from './utiles';

const AVISO = 'El servidor se está despertando, puede tardar hasta un minuto…';

test.describe('Servidor dormido', () => {
  test('avisa mientras despierta, sin bloquear la página, y se quita solo', async ({ page }) => {
    let despertar = () => {};
    const despierto = new Promise<void>(resolver => despertar = resolver);
    await simularApi(page);
    await page.route(url => url.pathname === '/api/ping', async ruta => {
      await despierto;
      await ruta.fulfill({ body: 'pong' });
    });
    await page.goto('/');
    await expect(page.getByText(AVISO)).toBeVisible({ timeout: 8000 });
    expect(await infraccionesGraves(page)).toEqual([]);
    await page.getByRole('link', { name: 'Ver subastas' }).click();
    await expect(page).toHaveURL(/\/auction$/);

    despertar();
    await expect(page.getByText(AVISO)).toBeHidden();
  });

  test('los listados insisten hasta que el servidor contesta', async ({ page }) => {
    let peticiones = 0;
    await simularApi(page);
    await page.route(url => url.pathname.startsWith('/api/subastas/filtro-'), ruta =>
      ++peticiones < 2 ? ruta.fulfill({ status: 503 }) : ruta.fallback());
    await page.goto('/auction');
    await expect(page.getByText(SUBASTAS[0].nombreArticulo)).toBeVisible({ timeout: 10_000 });
  });

  test('si el listado falla se puede reintentar', async ({ page }) => {
    await simularApi(page);
    await responderApi(page, url => url.pathname.startsWith('/api/subastas/filtro-'), {}, 500);
    await page.goto('/auction');
    await expect(page.getByText('No se han podido cargar los productos.')).toBeVisible();
    await responderApi(page, url => url.pathname.startsWith('/api/subastas/filtro-'), SUBASTAS);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText(SUBASTAS[0].nombreArticulo)).toBeVisible();
  });
});

test('una pestaña de una versión anterior se recarga sola al faltarle un fichero', async ({ page }) => {
  await simularApi(page);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => (window as unknown as { anterior: boolean }).anterior = true);
  let fallos = 0;
  await page.route(/chunk-[^/]+\.js$/, ruta => fallos++ === 0 ? ruta.fulfill({ status: 404 }) : ruta.fallback());

  await page.getByRole('main').getByRole('link', { name: /^Sorteos/ }).click();
  await expect(page.getByRole('heading', { name: 'Sorteos Actuales' })).toBeVisible();
  await expect(page).toHaveURL(/\/raffle$/);
  expect(await page.evaluate(() => 'anterior' in window)).toBe(false);
});

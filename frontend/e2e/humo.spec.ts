import { expect, test } from '@playwright/test';
import { RUTAS_PUBLICAS, simularApi } from './utiles';

test.describe('Rutas públicas', () => {
  for (const { ruta, titulo } of RUTAS_PUBLICAS) {
    test(`${ruta} carga con su título y sin errores`, async ({ page }) => {
      const errores: string[] = [];
      page.on('pageerror', error => errores.push(error.message));
      await simularApi(page);
      await page.goto(ruta);
      await expect(page).toHaveTitle(titulo);
      await page.waitForLoadState('networkidle');
      expect(errores).toEqual([]);
    });
  }

  test('la portada lleva a las subastas', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Ver subastas' }).click();
    await expect(page).toHaveURL(/\/auction$/);
  });

  test('una ruta desconocida muestra la página de error', async ({ page }) => {
    await simularApi(page);
    await page.goto('/esta-ruta-no-existe');
    await expect(page).toHaveTitle('Página no encontrada · BidCo');
  });

  test('un fichero que no existe responde 404 y no la aplicación', async ({ request }) => {
    for (const ruta of ['/chunk-ANTERIOR.js', '/imagenes/no-existe.png', '/.well-known/no-existe']) {
      expect((await request.get(ruta)).status(), ruta).toBe(404);
    }
  });

  test('publica cómo avisar de un fallo de seguridad', async ({ request }) => {
    const respuesta = await request.get('/.well-known/security.txt');
    expect(respuesta.headers()['content-type']).toContain('text/plain');
    const texto = await respuesta.text();
    expect(texto).toContain('Contact: https://github.com/imoroc/BidCo/security/advisories/new');
    // La norma (RFC 9116) pide renovarlo antes de que caduque, como mucho al año.
    const caduca = Date.parse(/^Expires: (.+)$/m.exec(texto)![1]);
    expect(caduca).toBeGreaterThan(Date.now());
  });
});

import { expect, test } from '@playwright/test';
import { RUTAS_PUBLICAS, conSesion, infraccionesGraves, simularApi } from './utiles';

const RUTAS_CON_SESION = ['/profile/mis-datos', '/profile/privacidad', '/profile/estadisticas', '/create-auction'];
const RUTAS_DE_ACCESO = ['/expert', '/admin/login', '/forgot-password', '/reset-password?token=abc'];

// Se ejecuta en escritorio, móvil y modo oscuro (un proyecto de Playwright cada uno).
test.describe('Accesibilidad (axe, WCAG 2.1 A y AA)', () => {
  for (const ruta of [...RUTAS_PUBLICAS.map(({ ruta }) => ruta), ...RUTAS_DE_ACCESO, ...RUTAS_CON_SESION]) {
    test(`${ruta} no tiene infracciones graves`, async ({ page }) => {
      await simularApi(page);
      if (RUTAS_CON_SESION.includes(ruta)) await conSesion(page);
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      expect(await infraccionesGraves(page)).toEqual([]);
    });
  }
});

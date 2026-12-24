import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { USUARIO, conSesion, infraccionesGraves, responderApi, simularApi, tokenDePrueba } from './utiles';

const enRuta = (ruta: string) => (url: URL) => url.pathname === `/api${ruta}`;
const SIN_CONTENIDO = 204;
const clave = 'x'.repeat(12);

test.describe('Cuentas de usuario', () => {
  test('la cuenta de demostración entra sin registro y no deja cambiar sus datos', async ({ page }) => {
    await simularApi(page);
    await responderApi(page, enRuta('/usuarios/demo'), { token: tokenDePrueba(5) });
    await responderApi(page, enRuta('/usuarios/5'), { ...USUARIO, demo: true });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Probar con una cuenta de demostración' }).click();
    await expect(page).toHaveURL(/\/auction$/);

    await page.goto('/profile/mis-datos');
    await expect(page.getByText('Es una cuenta de demostración compartida: sus datos no se pueden cambiar.')).toBeVisible();
    await expect(page.getByLabel('Ciudad')).toBeDisabled();
    await expect(page.getByLabel('Añadir fondos (€)')).toBeEnabled();
  });

  test('tras entrar vuelve a la página privada que se había pedido', async ({ page }) => {
    await simularApi(page);
    await responderApi(page, enRuta('/usuarios/login'), { token: tokenDePrueba(5) });
    await responderApi(page, enRuta('/usuarios/5'), USUARIO);
    await page.goto('/profile/mis-datos');
    await page.getByLabel('Usuario o Email').fill('ana');
    await page.getByLabel('Contraseña', { exact: true }).fill(clave);
    await page.getByRole('button', { name: 'Acceder' }).click();
    await expect(page).toHaveURL(/\/profile\/mis-datos$/);
    await expect(page.getByLabel('Nombre de usuario')).toHaveValue('ana');
  });

  test('el registro señala cada campo que falta', async ({ page }) => {
    await simularApi(page);
    await page.goto('/register');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText('Revisa los campos marcados.')).toBeVisible();
    await expect(page.locator('input[name="username"]')).toBeFocused();
    await expect(page.locator('input[name="username"]')).toHaveAttribute('aria-invalid', 'true');
    expect(await infraccionesGraves(page)).toEqual([]);
  });

  test('cerrar la sesión en una pestaña la cierra en las demás', async ({ page, context }) => {
    const otra = await context.newPage();
    for (const pestana of [page, otra]) {
      await simularApi(pestana);
      await conSesion(pestana);
    }
    await page.goto('/profile/mis-datos');
    await otra.goto('/auction');
    await expect(page.getByLabel('Ciudad')).toHaveValue('Oviedo');

    await otra.evaluate(() => localStorage.clear());
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });

  test('el enlace para cambiar la contraseña no deja el token en la barra de direcciones', async ({ page }) => {
    await simularApi(page);
    await page.goto('/reset-password?token=secreto');
    await expect(page.getByLabel('Nueva contraseña', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/reset-password$/);
  });

  test('la privacidad no se puede guardar hasta cargarla y se puede reintentar', async ({ page }) => {
    await simularApi(page);
    await conSesion(page);
    await responderApi(page, enRuta('/usuarios/5/privacidad'), { message: 'Fallo' }, 500);
    await page.goto('/profile/privacidad');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.getByRole('switch')).toHaveCount(0);

    await responderApi(page, enRuta('/usuarios/5/privacidad'),
      { privacidadAnonimoPujas: true, privacidadEstadisticas: false, privacidadPerfilVisible: false });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('switch', { name: 'Modo Anónimo en Pujas' })).toBeChecked();
  });
});

test.describe('Expertos y administración', () => {
  test('un experto puede entrar aunque haya una sesión de usuario abierta', async ({ page }) => {
    await simularApi(page);
    await conSesion(page);
    await responderApi(page, enRuta('/trabajadores/login'), { token: tokenDePrueba(8) });
    await responderApi(page, enRuta('/trabajadores/8'), { trabajadorID: 8, nombreUsuario: 'eva', correoElectronico: 'eva@example.com' });
    await page.goto('/expert');
    await page.locator('input[autocomplete="username"]').fill('eva');
    await page.locator('input[type="password"]').fill(clave);
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/auction$/);
    expect(await page.evaluate(() => [localStorage.getItem('authToken'), sessionStorage.getItem('authTokenExpert')]))
      .toEqual([null, tokenDePrueba(8)]);
  });

  async function entrarEnAdministracion(page: Page, estadoSesion: number): Promise<void> {
    await simularApi(page);
    await responderApi(page, enRuta('/admin/login'), {});
    await responderApi(page, enRuta('/admin/sesion'), undefined, estadoSesion);
    await page.goto('/admin/login');
    await page.getByLabel('Usuario Administrador').fill('admin');
    await page.locator('input[type="password"]').fill(clave);
    await page.locator('form button[type="submit"]').click();
  }

  test('explica que el navegador bloquea la cookie de administración', async ({ page }) => {
    await entrarEnAdministracion(page, 401);
    await expect(page.getByText('Tu navegador bloquea las cookies de terceros.')).toBeVisible();
    expect(await infraccionesGraves(page)).toEqual([]);
  });

  test('la administración sigue abierta tras recargar y no publica un sorteo incompleto', async ({ page }) => {
    await entrarEnAdministracion(page, SIN_CONTENIDO);
    await expect(page).toHaveURL(/\/admin\/sorteo$/);
    await page.reload();
    await page.getByRole('button', { name: 'Publicar Sorteo' }).click();
    await expect(page.getByRole('alert')).toContainText('Escribe el nombre del artículo.');
    expect(await infraccionesGraves(page)).toEqual([]);
  });
});

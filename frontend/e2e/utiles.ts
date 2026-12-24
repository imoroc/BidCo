import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

export const SUBASTAS = [
  { subastaID: 1, nombreArticulo: 'Reloj de bolsillo antiguo', precioFinal: '120.00', categoria: 'moda', subastaNormal: true, fechaFinal: enDias(3) },
  { subastaID: 2, nombreArticulo: 'Guitarra eléctrica de colección', precioFinal: '450.00', categoria: 'tecnologia', subastaNormal: true, fechaFinal: enDias(5) }
];

export const RUTAS_PUBLICAS: ReadonlyArray<{ ruta: string; titulo: string }> = [
  { ruta: '/', titulo: 'BidCo · Subastas y sorteos' },
  { ruta: '/auction', titulo: 'Subastas · BidCo' },
  { ruta: '/blind-auctions', titulo: 'Subastas a ciegas · BidCo' },
  { ruta: '/raffle', titulo: 'Sorteos · BidCo' },
  { ruta: '/search', titulo: 'Búsqueda · BidCo' },
  { ruta: '/login', titulo: 'Iniciar sesión · BidCo' },
  { ruta: '/register', titulo: 'Crear cuenta · BidCo' },
  { ruta: '/ayuda', titulo: 'Ayuda · BidCo' },
  { ruta: '/contacto', titulo: 'Contacto · BidCo' },
  { ruta: '/terminos', titulo: 'Términos de uso · BidCo' },
  { ruta: '/privacidad', titulo: 'Política de privacidad · BidCo' }
];

export const USUARIO = {
  usuarioID: 5, nombreUsuario: 'ana', correoElectronico: 'ana@example.com', ciudad: 'Oviedo', codigoPostal: '33001', calle: 'Uría',
  numeroPiso: 3, pais: 'España', saldo: 500, puntos: 80, correoVerificado: true, demo: false
};

/** Token con la forma que lee el frontend; sin firma, ningún servidor lo aceptaría. */
export const tokenDePrueba = (id: number) =>
  `${[{ alg: 'none' }, { sub: String(id) }].map(parte => Buffer.from(JSON.stringify(parte)).toString('base64url')).join('.')}.`;

/** Abre las páginas siguientes con la sesión de `usuario` ya iniciada. Llamar después de `simularApi`. */
export async function conSesion(page: Page, usuario: typeof USUARIO = USUARIO): Promise<void> {
  await responderApi(page, url => url.pathname === `/api/usuarios/${usuario.usuarioID}`, usuario);
  await page.addInitScript(([token, perfil]) => {
    localStorage.setItem('authToken', token);
    localStorage.setItem('authUser', perfil);
  }, [tokenDePrueba(usuario.usuarioID), JSON.stringify(usuario)]);
}

/** Infracciones de accesibilidad graves (WCAG 2.1 A y AA) de lo que se ve en la página. */
export async function infraccionesGraves(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${v.id} (${v.impact}, ${v.nodes.length} nodos): ${v.nodes[0]?.target.join(' ')}`);
}

/** Responde a la API con JSON. La cabecera Date alimenta el reloj del servidor, como en producción. */
export async function responderApi(page: Page, coincide: (url: URL) => boolean, cuerpo: unknown, status = 200): Promise<void> {
  await page.route(coincide, ruta =>
    ruta.fulfill({ status, contentType: 'application/json', headers: { Date: new Date().toUTCString() }, body: JSON.stringify(cuerpo) })
  );
}

/**
 * Deja la página sin red real: lo externo se corta, la API devuelve listas vacías y los
 * listados devuelven dos subastas de ejemplo. Las rutas registradas después tienen prioridad.
 */
export async function simularApi(page: Page): Promise<void> {
  await page.route(url => url.hostname !== 'localhost', ruta => ruta.abort());
  await responderApi(page, url => url.pathname.startsWith('/api/'), []);
  await responderApi(page, url => url.pathname.startsWith('/api/subastas/filtro-'), SUBASTAS);
}

// Servidor estático mínimo para las pruebas e2e: sirve dist/frontend/browser y, como Vercel,
// devuelve index.html en las rutas de la aplicación. Un fichero que no existe es un 404.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

// Las mismas cabeceras y reescrituras que en producción: si la CSP bloquea algo o una ruta deja de
// reescribirse, las pruebas lo notan.
const { headers: reglas, rewrites } = JSON.parse(await readFile('vercel.json', 'utf8'));
const CABECERAS = Object.fromEntries(reglas.flatMap(regla => regla.headers).map(({ key, value }) => [key, value]));

const REESCRITURAS = rewrites.map(({ source, destination }) => ({ origen: new RegExp(`^${source}$`), destination }));

const RAIZ = resolve('dist/frontend/browser');
const PUERTO = Number(process.argv[2] ?? 4300);
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8'
};

async function leer(ruta) {
  try {
    return await readFile(ruta);
  } catch {
    return null;
  }
}

createServer(async (peticion, respuesta) => {
  let ruta;
  let pathname;
  try {
    ({ pathname } = new URL(peticion.url ?? '/', 'http://localhost'));
    ruta = join(RAIZ, normalize(decodeURIComponent(pathname)));
  } catch {
    respuesta.writeHead(400).end();
    return;
  }
  if (!ruta.startsWith(RAIZ)) {
    respuesta.writeHead(403).end();
    return;
  }
  // Primero los ficheros que existen y después las reescrituras, en el mismo orden que Vercel.
  let contenido = await leer(ruta);
  if (!contenido) {
    const destino = REESCRITURAS.find(({ origen }) => origen.test(pathname))?.destination;
    ruta = destino && join(RAIZ, destino);
    contenido = destino ? await leer(ruta) : null;
  }
  if (!contenido) {
    respuesta.writeHead(404, CABECERAS).end();
    return;
  }
  const extension = extname(ruta);
  respuesta.writeHead(200, { ...CABECERAS, 'Content-Type': TIPOS[extension] ?? 'text/html; charset=utf-8' }).end(contenido);
}).listen(PUERTO, () => console.log(`Sirviendo ${RAIZ} en http://localhost:${PUERTO}`));

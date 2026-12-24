/** Apoyo para las pruebas de sesión. */

const base64Url = (texto: string) => btoa(texto).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** Token con la forma que espera el frontend (solo lee el identificador). No lleva firma: ningún servidor lo aceptaría. */
export function tokenDePrueba(id: number, variante = 0): string {
  return [{ alg: 'none' }, { sub: String(id), jti: variante }].map(parte => base64Url(JSON.stringify(parte))).join('.') + '.';
}

export function vaciarAlmacenes(): void {
  localStorage.clear();
  sessionStorage.clear();
}

/** Lo que recibe una pestaña cuando otra cambia el almacén local. */
export function avisarDeOtraPestana(key: string | null = null): void {
  window.dispatchEvent(new StorageEvent('storage', { key }));
}

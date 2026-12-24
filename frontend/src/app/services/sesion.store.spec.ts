import { TestBed } from '@angular/core/testing';

import { avisarDeOtraPestana, vaciarAlmacenes } from '../testing/sesion';
import { SesionStore } from './sesion.store';

describe('SesionStore', () => {
  let store: SesionStore;

  beforeEach(() => {
    vaciarAlmacenes();
    store = TestBed.inject(SesionStore);
  });

  afterEach(vaciarAlmacenes);

  it('sin tokens no hay sesión ni rol', () => {
    expect(store.token()).toBeNull();
    expect(store.rol()).toBeNull();
    expect(store.perfilDe('user')).toBeNull();
  });

  it('el token de usuario tiene prioridad sobre el de experto', () => {
    store.abrir('expert', 't-experto', {}, true);
    expect(store.token()).toBe('t-experto');
    expect(store.rol()).toBe('expert');

    store.abrir('user', 't-usuario', {}, true);
    expect(store.token()).toBe('t-usuario');
    expect(store.rol()).toBe('user');
  });

  it('guarda y recupera el perfil de cada rol por separado', () => {
    store.abrir('user', 't-usuario', { id: 1 }, true);
    store.abrir('expert', 't-experto', { id: 2 }, true);
    store.guardarPerfil('user', { id: 1, saldo: 5 });

    expect(store.perfilDe<object>('user')).toEqual({ id: 1, saldo: 5 });
    expect(store.perfilDe<object>('expert')).toEqual({ id: 2 });
  });

  it('limpiar un rol no toca la sesión del otro', () => {
    store.abrir('user', 't-usuario', { id: 1 }, true);
    store.abrir('expert', 't-experto', { id: 2 }, true);

    store.limpiar('user');

    expect(store.tokenDe('user')).toBeNull();
    expect(store.perfilDe('user')).toBeNull();
    expect(store.tokenDe('expert')).toBe('t-experto');
  });

  it('sin «Recordarme» la sesión no queda en localStorage', () => {
    store.abrir('user', 't-temporal', { id: 1 }, false);

    expect(store.token()).toBe('t-temporal');
    expect(store.perfilDe<object>('user')).toEqual({ id: 1 });
    expect(localStorage.length).toBe(0);
  });

  it('al renovar el token se conservan el perfil y el tipo de sesión', () => {
    store.abrir('user', 't-1', { id: 1 }, false);
    store.renovarToken('user', 't-2');

    expect(store.token()).toBe('t-2');
    expect(store.perfilDe<object>('user')).toEqual({ id: 1 });
    expect(localStorage.length).toBe(0);
  });

  it('una sesión nueva sustituye a la anterior en los dos almacenes', () => {
    store.abrir('user', 't-1', {}, false);
    store.abrir('user', 't-2', {}, true);
    expect(sessionStorage.length).toBe(0);

    store.limpiar('user');
    expect(store.token()).toBeNull();
  });

  it('un perfil ilegible cuenta como si no hubiera', () => {
    localStorage.setItem('authUser', '{roto');
    expect(store.perfilDe('user')).toBeNull();
  });

  it('avisa solo de los cambios de sesión hechos en otra pestaña', () => {
    let avisos = 0;
    store.cambiosEnOtraPestana$.subscribe(() => avisos++);

    avisarDeOtraPestana('tema');
    expect(avisos).toBe(0);
    avisarDeOtraPestana('authToken');
    avisarDeOtraPestana(null);
    expect(avisos).toBe(2);
  });
});

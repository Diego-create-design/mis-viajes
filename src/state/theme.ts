import { useSyncExternalStore } from 'react';

/** Preferencia del usuario (por dispositivo): seguir al sistema o forzar claro/oscuro. */
export type ThemePref = 'auto' | 'claro' | 'oscuro';
export type Theme = 'light' | 'dark';

const KEY = 'tema';
// Color de la barra del sistema (móvil) en cada tema
const BAR = { light: '#0f766e', dark: '#101c1d' };

const mq = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

export function getPref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === 'claro' || v === 'oscuro' ? v : 'auto';
}

function resolve(p: ThemePref): Theme {
  if (p === 'claro') return 'light';
  if (p === 'oscuro') return 'dark';
  return mq.matches ? 'dark' : 'light';
}

function apply() {
  const t = resolve(getPref());
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
  listeners.forEach((l) => l());
}

export function setPref(p: ThemePref) {
  if (p === 'auto') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, p);
  apply();
}

mq.addEventListener('change', () => getPref() === 'auto' && apply());
apply();

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Tema efectivo ('light' | 'dark'), se actualiza al cambiar el ajuste o el del sistema. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => resolve(getPref()));
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, getPref);
}

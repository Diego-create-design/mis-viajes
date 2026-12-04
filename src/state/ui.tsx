import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Tab = 'mapa' | 'viajes' | 'resumen' | 'deseos' | 'ajustes';

export type Modal =
  | { kind: 'trip'; id?: string }
  | { kind: 'place'; id?: string; countryCode?: string; tripId?: string }
  | { kind: 'wish'; countryCode?: string }
  | { kind: 'about' }
  | { kind: 'photos' }
  | { kind: 'share' };

interface UI {
  tab: Tab;
  setTab: (t: Tab) => void;
  selectedIso: string | null;
  /** fly=true centra el mapa en el país (cuando se elige desde una lista). */
  selectCountry: (iso: string | null, fly?: boolean) => void;
  flyRequest: { iso: string; n: number } | null;
  modal: Modal | null;
  openModal: (m: Modal) => void;
  closeModal: () => void;
}

const Ctx = createContext<UI | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('mapa');
  const [selectedIso, setSelected] = useState<string | null>(null);
  const [flyRequest, setFly] = useState<{ iso: string; n: number } | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    setSelected(null);
  }, []);

  const selectCountry = useCallback((iso: string | null, fly = false) => {
    setSelected(iso);
    if (iso) setTabState('mapa');
    if (iso && fly) setFly((f) => ({ iso, n: (f?.n ?? 0) + 1 }));
  }, []);

  // El botón "atrás" de Android cierra primero el modal.
  useEffect(() => {
    if (!modal) return;
    history.pushState({ modal: true }, '');
    const onPop = () => setModal(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [modal]);

  const closeModal = useCallback(() => {
    if (history.state?.modal) history.back();
    else setModal(null);
  }, []);

  return (
    <Ctx.Provider value={{ tab, setTab, selectedIso, selectCountry, flyRequest, modal, openModal: setModal, closeModal }}>
      {children}
    </Ctx.Provider>
  );
}

export function useUI() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUI fuera de UIProvider');
  return v;
}

export function useMedia(query: string) {
  const [m, setM] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

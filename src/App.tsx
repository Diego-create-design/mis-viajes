import { lazy, Suspense, type ReactNode } from 'react';
import { DataProvider } from './state/data';
import { UIProvider, useMedia, useUI } from './state/ui';
import { WorldMap } from './map/WorldMap';
import { BackupBanner, NavTabs, StatsBar, UpdateToast } from './components/Chrome';
import { CountryPanel } from './features/CountryPanel';
import { TripsList } from './features/TripsList';
import { TripForm } from './features/TripForm';
import { PlaceForm } from './features/PlaceForm';
import { WishForm, WishlistView } from './features/Wishlist';
import { SettingsView } from './features/SettingsView';
import { About } from './features/About';
import { Summary } from './features/Summary';
import { StatsView } from './features/StatsView';
import { AchievementToast } from './features/Achievements';

// El importador de fotos (con exifr) solo se descarga al abrirlo.
const PhotoImport = lazy(() => import('./features/photos/PhotoImport'));
const ShareModal = lazy(() => import('./features/share/ShareModal'));

function Shell() {
  const { tab, selectedIso, modal, openModal } = useUI();
  const desktop = useMedia('(min-width: 900px)');

  let panel: ReactNode = null;
  let mode: 'sheet' | 'page' | 'hidden' = 'hidden';
  if (selectedIso) {
    panel = <CountryPanel key={selectedIso} iso={selectedIso} />;
    mode = 'sheet';
  } else if (tab === 'viajes') {
    panel = <TripsList />;
    mode = 'page';
  } else if (tab === 'resumen') {
    panel = <StatsView />;
    mode = 'page';
  } else if (tab === 'deseos') {
    panel = <WishlistView />;
    mode = 'page';
  } else if (tab === 'ajustes') {
    panel = <SettingsView />;
    mode = 'page';
  } else if (desktop) {
    panel = <Summary />;
    mode = 'page';
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
          <span>Mis viajes</span>
        </div>
        <StatsBar />
        {desktop && <NavTabs variant="top" />}
      </header>
      <BackupBanner />
      <main className="body">
        <div className="map-wrap">
          <WorldMap />
          {!desktop && tab === 'mapa' && !selectedIso && (
            <button type="button" className="fab" aria-label="Nuevo viaje" onClick={() => openModal({ kind: 'trip' })}>
              +
            </button>
          )}
          <div className="legend" aria-hidden>
            <span><i className="sw visited" />Visitado</span>
            <span><i className="sw wish" />Deseo</span>
          </div>
        </div>
        {panel && <aside className={`panel panel-${desktop ? 'side' : mode}`}>{panel}</aside>}
      </main>
      {!desktop && <NavTabs variant="bottom" />}

      {modal?.kind === 'trip' && <TripForm key={modal.id ?? 'new'} id={modal.id} />}
      {modal?.kind === 'place' && <PlaceForm key={modal.id ?? 'new'} id={modal.id} countryCode={modal.countryCode} tripId={modal.tripId} />}
      {modal?.kind === 'wish' && <WishForm countryCode={modal.countryCode} />}
      {modal?.kind === 'about' && <About />}
      {modal?.kind === 'photos' && (
        <Suspense fallback={null}>
          <PhotoImport />
        </Suspense>
      )}
      {modal?.kind === 'share' && (
        <Suspense fallback={null}>
          <ShareModal />
        </Suspense>
      )}
      <UpdateToast />
      <AchievementToast />
    </div>
  );
}

export default function App() {
  return (
    <DataProvider>
      <UIProvider>
        <Shell />
      </UIProvider>
    </DataProvider>
  );
}

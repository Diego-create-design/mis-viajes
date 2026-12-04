import { useState } from 'react';
import { db } from '../db/schema';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { CityPicker, CountrySelect, type PickedCity } from '../components/CityPicker';
import { Empty, ModalShell } from '../components/ui';
import { countryName, flag, newId } from '../lib/util';

export function WishlistView() {
  const { wishlist, stats } = useData();
  const { openModal, selectCountry } = useUI();
  const sorted = [...wishlist].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  return (
    <section className="panel-section">
      <header className="panel-head">
        <h2>Deseos {wishlist.length > 0 && <span className="count">{wishlist.length}</span>}</h2>
        <button type="button" className="btn primary" onClick={() => openModal({ kind: 'wish' })}>
          + Añadir
        </button>
      </header>
      {wishlist.length === 0 && (
        <Empty icon="⭐" title="Tu lista de deseos está vacía">
          <p>Apunta los países y ciudades que quieres visitar. Se verán en naranja en el mapa.</p>
        </Empty>
      )}
      <ul className="list">
        {sorted.map((w) => (
          <li key={w.id}>
            <div className="list-item static">
              <span aria-hidden>{flag(w.countryCode)}</span>
              <button type="button" className="li-main as-link" onClick={() => selectCountry(w.countryCode, true)}>
                <strong>{w.name}</strong>
                <small>
                  {w.kind === 'city' ? `Ciudad · ${countryName(w.countryCode)}` : 'País'}
                  {stats.visitedIsos.has(w.countryCode) && w.kind === 'country' && ' · ¡ya visitado!'}
                  {w.note && ` · ${w.note}`}
                </small>
              </button>
              <button type="button" className="icon-btn" aria-label={`Quitar ${w.name}`} onClick={() => void db.wishlist.delete(w.id)}>
                🗑️
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WishForm({ countryCode }: { countryCode?: string }) {
  const { closeModal } = useUI();
  const [kind, setKind] = useState<'country' | 'city'>('country');
  const [iso, setIso] = useState(countryCode ?? '');
  const [city, setCity] = useState<PickedCity | null>(null);
  const [note, setNote] = useState('');
  const ok = kind === 'country' ? !!iso : !!city;

  const save = async () => {
    if (kind === 'country') {
      await db.wishlist.add({ id: newId(), kind, name: countryName(iso), countryCode: iso, note: note.trim() || undefined });
    } else if (city) {
      await db.wishlist.add({
        id: newId(),
        kind,
        name: city.name,
        countryCode: city.countryCode,
        lat: city.approx ? undefined : city.lat,
        lon: city.approx ? undefined : city.lon,
        note: note.trim() || undefined,
      });
    }
    closeModal();
  };

  return (
    <ModalShell
      title="Añadir a deseos"
      onClose={closeModal}
      footer={
        <>
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={closeModal}>
            Cancelar
          </button>
          <button type="button" className="btn primary" disabled={!ok} onClick={() => void save()}>
            Guardar
          </button>
        </>
      }
    >
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={kind === 'country'} className={kind === 'country' ? 'on' : ''} onClick={() => setKind('country')}>
          País
        </button>
        <button type="button" role="tab" aria-selected={kind === 'city'} className={kind === 'city' ? 'on' : ''} onClick={() => setKind('city')}>
          Ciudad
        </button>
      </div>
      {kind === 'country' ? <CountrySelect value={iso} onChange={setIso} /> : <CityPicker value={city} onChange={setCity} autoFocus />}
      <label className="field">
        <span className="field-label">Nota</span>
        <input value={note} placeholder="Ir en primavera, ver la aurora…" onChange={(e) => setNote(e.target.value)} />
      </label>
    </ModalShell>
  );
}

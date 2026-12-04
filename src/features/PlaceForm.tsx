import { useEffect, useState } from 'react';
import { db, type Place } from '../db/schema';
import { useData, requestPersistence } from '../state/data';
import { useUI } from '../state/ui';
import { CityPicker, type PickedCity } from '../components/CityPicker';
import { ModalShell, Stars } from '../components/ui';
import { fmtRange, newId, todayISO } from '../lib/util';

export interface PlaceDraft {
  id: string;
  city: PickedCity | null;
  date: string;
  rating?: 1 | 2 | 3 | 4 | 5;
  note: string;
}

export const draftFromPlace = (p: Place): PlaceDraft => ({
  id: p.id,
  city: { name: p.city, countryCode: p.countryCode, lat: p.lat, lon: p.lon, geonameId: p.geonameId, approx: p.approx },
  date: p.date ?? '',
  rating: p.rating,
  note: p.note ?? '',
});

export function placeFromDraft(d: PlaceDraft, tripId?: string): Place {
  const c = d.city!;
  return {
    id: d.id,
    tripId,
    city: c.name,
    countryCode: c.countryCode,
    lat: c.lat,
    lon: c.lon,
    geonameId: c.geonameId,
    approx: c.approx || undefined,
    date: d.date || undefined,
    rating: d.rating,
    note: d.note.trim() || undefined,
  };
}

/** Campos de un lugar (se usan sueltos y dentro del formulario de viaje). */
export function PlaceFields({ draft, onChange, preferCountry, autoFocus }: { draft: PlaceDraft; onChange: (d: PlaceDraft) => void; preferCountry?: string; autoFocus?: boolean }) {
  return (
    <>
      <CityPicker value={draft.city} onChange={(city) => onChange({ ...draft, city })} preferCountry={preferCountry} autoFocus={autoFocus} />
      <div className="row">
        <label className="field grow">
          <span className="field-label">Fecha</span>
          <input type="date" value={draft.date} onChange={(e) => onChange({ ...draft, date: e.target.value })} />
        </label>
        <div className="field">
          <span className="field-label">Valoración</span>
          <Stars value={draft.rating} onChange={(rating) => onChange({ ...draft, rating })} />
        </div>
      </div>
      <label className="field">
        <span className="field-label">Nota</span>
        <textarea rows={2} value={draft.note} placeholder="Lo mejor, dónde comiste…" onChange={(e) => onChange({ ...draft, note: e.target.value })} />
      </label>
    </>
  );
}

/** Modal para crear o editar un lugar suelto (o uno de un viaje). */
export function PlaceForm({ id, countryCode, tripId }: { id?: string; countryCode?: string; tripId?: string }) {
  const { closeModal, openModal } = useUI();
  const { trips } = useData();
  const [draft, setDraft] = useState<PlaceDraft | null>(id ? null : { id: newId(), city: null, date: todayISO(), note: '' });
  const [trip, setTrip] = useState<string>(tripId ?? '');

  useEffect(() => {
    if (!id) return;
    void db.places.get(id).then((p) => {
      if (!p) return closeModal();
      setDraft(draftFromPlace(p));
      setTrip(p.tripId ?? '');
    });
  }, [id, closeModal]);

  if (!draft) return null;

  const save = async () => {
    if (!draft.city) return;
    await db.places.put(placeFromDraft(draft, trip || undefined));
    void requestPersistence();
    closeModal();
  };
  const remove = async () => {
    if (!id || !confirm(`¿Borrar «${draft.city?.name}»? No se puede deshacer.`)) return;
    await db.places.delete(id);
    closeModal();
  };

  return (
    <ModalShell
      title={id ? 'Editar ciudad' : 'Ciudad visitada'}
      onClose={closeModal}
      footer={
        <>
          {id && (
            <button type="button" className="btn danger ghost" onClick={() => void remove()}>
              Borrar
            </button>
          )}
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={closeModal}>
            Cancelar
          </button>
          <button type="button" className="btn primary" disabled={!draft.city} onClick={() => void save()}>
            Guardar
          </button>
        </>
      }
    >
      <PlaceFields draft={draft} onChange={setDraft} preferCountry={countryCode} autoFocus={!id} />
      <label className="field">
        <span className="field-label">Viaje</span>
        <select value={trip} onChange={(e) => setTrip(e.target.value)}>
          <option value="">Sin viaje</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({fmtRange(t.startDate, t.endDate)})
            </option>
          ))}
        </select>
      </label>
      {trip && (
        <button type="button" className="link" onClick={() => openModal({ kind: 'trip', id: trip })}>
          Abrir el viaje →
        </button>
      )}
    </ModalShell>
  );
}

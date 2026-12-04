import { useEffect, useRef, useState } from 'react';
import { db, TRANSPORTS, type Transport, type Trip } from '../db/schema';
import { requestPersistence } from '../state/data';
import { useUI } from '../state/ui';
import { ModalShell, Stars } from '../components/ui';
import { PlaceFields, draftFromPlace, placeFromDraft, type PlaceDraft } from './PlaceForm';
import { makeThumb } from '../lib/image';
import { countryName, flag, fmtDate, newId, todayISO } from '../lib/util';

interface TripDraft {
  title: string;
  startDate: string;
  endDate: string;
  companions: string;
  transport: Transport[];
  cost: string;
  note: string;
  coverThumb?: string;
}

const emptyTrip = (): TripDraft => ({ title: '', startDate: todayISO(), endDate: todayISO(), companions: '', transport: [], cost: '', note: '' });

export function TripForm({ id }: { id?: string }) {
  const { closeModal } = useUI();
  const [trip, setTrip] = useState<TripDraft | null>(id ? null : emptyTrip());
  const [created, setCreated] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceDraft[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [editing, setEditing] = useState<PlaceDraft | null>(null);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const t = await db.trips.get(id);
      if (!t) return closeModal();
      setCreated(t.createdAt);
      setTrip({
        title: t.title,
        startDate: t.startDate,
        endDate: t.endDate,
        companions: t.companions ?? '',
        transport: t.transport,
        cost: t.totalCostEUR != null ? String(t.totalCostEUR) : '',
        note: t.note ?? '',
        coverThumb: t.coverThumb,
      });
      const ps = await db.places.where('tripId').equals(id).toArray();
      setPlaces(ps.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).map(draftFromPlace));
    })();
  }, [id, closeModal]);

  if (!trip) return null;
  const set = (patch: Partial<TripDraft>) => setTrip({ ...trip, ...patch });

  const onPhoto = async (f?: File) => {
    if (!f) return;
    setBusyPhoto(true);
    try {
      set({ coverThumb: await makeThumb(f) });
    } catch {
      setError('No se pudo leer la foto.');
    } finally {
      setBusyPhoto(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const commitPlace = () => {
    if (!editing?.city) return;
    setPlaces((ps) => {
      const i = ps.findIndex((p) => p.id === editing.id);
      const next = i >= 0 ? ps.map((p) => (p.id === editing.id ? editing : p)) : [...ps, editing];
      return next.sort((a, b) => a.date.localeCompare(b.date));
    });
    setEditing(null);
  };

  const save = async () => {
    setError(null);
    if (!trip.startDate) return setError('Pon al menos la fecha de inicio.');
    const end = trip.endDate || trip.startDate;
    if (end < trip.startDate) return setError('La fecha de fin es anterior a la de inicio.');
    const cost = trip.cost.trim() ? Number(trip.cost.replace(',', '.')) : undefined;
    if (cost != null && (Number.isNaN(cost) || cost < 0)) return setError('El gasto no es un número válido.');
    const title = trip.title.trim() || places.map((p) => p.city?.name).filter(Boolean).slice(0, 3).join(', ') || 'Viaje sin título';
    const now = new Date().toISOString();
    const tripId = id ?? newId();
    const record: Trip = {
      id: tripId,
      title,
      startDate: trip.startDate,
      endDate: end,
      companions: trip.companions.trim() || undefined,
      transport: trip.transport,
      totalCostEUR: cost,
      note: trip.note.trim() || undefined,
      coverThumb: trip.coverThumb,
      createdAt: created ?? now,
      updatedAt: now,
    };
    await db.transaction('rw', db.trips, db.places, async () => {
      await db.trips.put(record);
      if (removed.length) await db.places.bulkDelete(removed);
      await db.places.bulkPut(places.filter((p) => p.city).map((p) => placeFromDraft(p, tripId)));
    });
    void requestPersistence();
    closeModal();
  };

  const remove = async () => {
    if (!id) return;
    const msg = places.length
      ? `¿Borrar el viaje «${trip.title}»?\n\n${places.length === 1 ? 'Su ciudad seguirá contando como visitada' : `Sus ${places.length} ciudades seguirán contando como visitadas`} (en «Ciudades sin viaje»).`
      : `¿Borrar el viaje «${trip.title}»? No se puede deshacer.`;
    if (!confirm(msg)) return;
    await db.transaction('rw', db.trips, db.places, async () => {
      await db.trips.delete(id);
      const ps = await db.places.where('tripId').equals(id).toArray();
      await db.places.bulkPut(ps.map((p) => ({ ...p, tripId: undefined })));
    });
    closeModal();
  };

  if (editing) {
    const isNew = !places.some((p) => p.id === editing.id);
    return (
      <ModalShell
        title={isNew ? 'Añadir ciudad al viaje' : 'Editar ciudad'}
        onClose={() => setEditing(null)}
        footer={
          <>
            {!isNew && (
              <button
                type="button"
                className="btn danger ghost"
                onClick={() => {
                  setPlaces((ps) => ps.filter((p) => p.id !== editing.id));
                  if (id) setRemoved((r) => [...r, editing.id]);
                  setEditing(null);
                }}
              >
                Quitar
              </button>
            )}
            <span className="grow" />
            <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
              Volver
            </button>
            <button type="button" className="btn primary" disabled={!editing.city} onClick={commitPlace}>
              {isNew ? 'Añadir' : 'Hecho'}
            </button>
          </>
        }
      >
        <PlaceFields draft={editing} onChange={setEditing} autoFocus={isNew} preferCountry={places.at(-1)?.city?.countryCode} />
      </ModalShell>
    );
  }

  return (
    <ModalShell
      title={id ? 'Editar viaje' : 'Nuevo viaje'}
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
          <button type="button" className="btn primary" onClick={() => void save()}>
            Guardar
          </button>
        </>
      }
    >
      <div className="cover-edit">
        {trip.coverThumb ? (
          <img src={trip.coverThumb} alt="Portada del viaje" />
        ) : (
          <div className="cover-ph" aria-hidden>
            📷
          </div>
        )}
        <div className="cover-actions">
          <button type="button" className="btn small" disabled={busyPhoto} onClick={() => fileRef.current?.click()}>
            {busyPhoto ? 'Procesando…' : trip.coverThumb ? 'Cambiar foto' : 'Foto de portada'}
          </button>
          {trip.coverThumb && (
            <button type="button" className="btn small ghost" onClick={() => set({ coverThumb: undefined })}>
              Quitar
            </button>
          )}
          <small className="muted">Solo se guarda una miniatura.</small>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
      </div>

      <label className="field">
        <span className="field-label">Título</span>
        <input value={trip.title} placeholder="Escapada a Viena (opcional)" onChange={(e) => set({ title: e.target.value })} />
      </label>
      <div className="row">
        <label className="field grow">
          <span className="field-label">Desde</span>
          <input
            type="date"
            value={trip.startDate}
            onChange={(e) => set({ startDate: e.target.value, endDate: trip.endDate < e.target.value ? e.target.value : trip.endDate })}
          />
        </label>
        <label className="field grow">
          <span className="field-label">Hasta</span>
          <input type="date" value={trip.endDate} min={trip.startDate} onChange={(e) => set({ endDate: e.target.value })} />
        </label>
      </div>

      <div className="field">
        <span className="field-label">Ciudades</span>
        <ul className="list compact">
          {places.map((p) => (
            <li key={p.id}>
              <button type="button" className="list-item" onClick={() => setEditing(p)}>
                <span aria-hidden>{flag(p.city!.countryCode)}</span>
                <span className="li-main">
                  <strong>{p.city!.name}</strong>
                  <small>
                    {countryName(p.city!.countryCode)}
                    {p.date && ` · ${fmtDate(p.date)}`}
                  </small>
                </span>
                <Stars value={p.rating} size="sm" />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn dashed"
          onClick={() => setEditing({ id: newId(), city: null, date: places.at(-1)?.date || trip.startDate, note: '' })}
        >
          + Añadir ciudad
        </button>
      </div>

      <div className="field">
        <span className="field-label">Transporte</span>
        <div className="chips">
          {TRANSPORTS.map((t) => {
            const on = trip.transport.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={() => set({ transport: on ? trip.transport.filter((x) => x !== t.id) : [...trip.transport, t.id] })}
              >
                {t.icon} {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="row">
        <label className="field grow">
          <span className="field-label">Con quién</span>
          <input value={trip.companions} placeholder="Con Ana, en familia…" onChange={(e) => set({ companions: e.target.value })} />
        </label>
        <label className="field" style={{ width: '8.5rem' }}>
          <span className="field-label">Gasto total €</span>
          <input inputMode="decimal" value={trip.cost} placeholder="0" onChange={(e) => set({ cost: e.target.value })} />
        </label>
      </div>
      <label className="field">
        <span className="field-label">Nota</span>
        <textarea rows={3} value={trip.note} onChange={(e) => set({ note: e.target.value })} />
      </label>
      {error && <p className="error">{error}</p>}
    </ModalShell>
  );
}

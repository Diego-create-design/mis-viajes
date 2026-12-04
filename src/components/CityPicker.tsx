import { useId, useMemo, useState } from 'react';
import type { CityRef } from '../db/schema';
import { useCities, useCountries, useCountryOptions } from '../geo/hooks';
import { searchCities } from '../geo/cities';
import { countryName, flag } from '../lib/util';

export interface PickedCity extends CityRef {
  geonameId?: number;
  approx?: boolean;
}

interface Props {
  value: PickedCity | null;
  onChange: (c: PickedCity | null) => void;
  preferCountry?: string;
  placeholder?: string;
  autoFocus?: boolean;
  label?: string;
}

export function CityPicker({ value, onChange, preferCountry, placeholder = 'Busca una ciudad…', autoFocus, label = 'Ciudad' }: Props) {
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<string | null>(null); // nombre libre pendiente de país
  const [manualCountry, setManualCountry] = useState(preferCountry ?? '');
  const { cities, error } = useCities(true);
  const countries = useCountries();
  const options = useCountryOptions();

  const results = useMemo(() => (cities ? searchCities(cities, q, preferCountry) : []), [cities, q, preferCountry]);

  if (value) {
    return (
      <div className="field">
        <span className="field-label">{label}</span>
        <div className="chip-value">
          <span>
            {flag(value.countryCode)} <strong>{value.name}</strong>, {countryName(value.countryCode)}
            {value.approx && <em className="muted"> · ubicación aproximada</em>}
          </span>
          <button type="button" className="icon-btn" aria-label="Cambiar ciudad" onClick={() => onChange(null)}>
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (manual !== null) {
    const confirmManual = () => {
      const e = countries?.index.get(manualCountry);
      if (!e || !manual.trim()) return;
      onChange({ name: manual.trim(), countryCode: e.iso, lat: e.label[1], lon: e.label[0], approx: true });
      setManual(null);
      setQ('');
    };
    return (
      <div className="field">
        <span className="field-label">{label}: «{manual}»</span>
        <p className="hint">
          No está en la lista offline. Elige el país: el pin irá al centro del país.
        </p>
        <div className="row">
          <select value={manualCountry} onChange={(e) => setManualCountry(e.target.value)} aria-label="País">
            <option value="">Elige país…</option>
            {options.map((o) => (
              <option key={o.iso} value={o.iso}>
                {countryName(o.iso)}
              </option>
            ))}
          </select>
          <button type="button" className="btn primary" disabled={!manualCountry} onClick={confirmManual}>
            Usar
          </button>
          <button type="button" className="btn ghost" onClick={() => setManual(null)}>
            Volver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="field combo">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="search"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
      />
      {open && q.trim().length >= 2 && (
        <ul className="combo-list" id={`${id}-list`} role="listbox">
          {!cities && !error && <li className="muted">Cargando ciudades…</li>}
          {error && <li className="error">{error}</li>}
          {results.map((c) => (
            <li key={c.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange({ name: c.name, countryCode: c.cc, lat: c.lat, lon: c.lon, geonameId: c.id });
                  setQ('');
                  setOpen(false);
                }}
              >
                <span>{flag(c.cc)}</span>
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {countryName(c.cc)}
                    {c.cap ? ' · capital' : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
          {cities && (
            <li>
              <button
                type="button"
                className="combo-manual"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setManual(q.trim());
                  setOpen(false);
                }}
              >
                ➕ Usar «{q.trim()}» (no está en la lista)
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function CountrySelect({ value, onChange, label = 'País' }: { value: string; onChange: (iso: string) => void; label?: string }) {
  const options = useCountryOptions();
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Elige país…</option>
        {options.map((o) => (
          <option key={o.iso} value={o.iso}>
            {flag(o.iso)} {countryName(o.iso)}
          </option>
        ))}
      </select>
    </div>
  );
}

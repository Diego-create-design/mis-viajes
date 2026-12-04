import { useEffect, useState } from 'react';
import { loadCountries, type CountryIndexEntry } from './countries';
import { loadCities, type City } from './cities';
import { countryName } from '../lib/util';

type CountriesData = Awaited<ReturnType<typeof loadCountries>>;

export function useCountries(): CountriesData | null {
  const [d, setD] = useState<CountriesData | null>(null);
  useEffect(() => {
    let alive = true;
    loadCountries().then((x) => alive && setD(x), console.error);
    return () => {
      alive = false;
    };
  }, []);
  return d;
}

/** Lista de países elegibles en selectores (códigos ISO de 2 letras), ordenada en español. */
export function useCountryOptions(): CountryIndexEntry[] {
  const d = useCountries();
  if (!d) return [];
  return [...d.index.values()]
    .filter((e) => /^[A-Z]{2}$/.test(e.iso))
    .sort((a, b) => countryName(a.iso).localeCompare(countryName(b.iso), 'es'));
}

export function useCities(enabled = true) {
  const [cities, setCities] = useState<City[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || cities) return;
    let alive = true;
    loadCities().then(
      (c) => alive && setCities(c),
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [enabled, cities]);
  return { cities, error };
}

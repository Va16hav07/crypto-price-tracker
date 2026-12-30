import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

function read<T>(key: string, initial: T, valid: (x: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return initial;
    let value: unknown = raw;
    try {
      value = JSON.parse(raw);
    } catch {
      // Older versions stored plain strings, such as the theme.
    }
    return valid(value) ? (value as T) : initial;
  } catch {
    return initial;
  }
}

/** State saved in this browser and kept in step across open tabs. */
export function useStored<T>(
  key: string,
  initial: T,
  valid: (x: unknown) => boolean
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => read(key, initial, valid));

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage is full or blocked; the app still works for this visit.
    }
  }, [key, value]);

  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key) setValue(read(key, initial, valid));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
    // `initial` and `valid` are constants at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return [value, setValue];
}

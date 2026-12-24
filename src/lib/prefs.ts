import { useEffect, useRef, useState } from 'react';
export type Prefs = { voice: string; voice2: string; two: boolean; quality: 'std' | 'fast' | 'pro'; speed: number; fav: string[]; draft: string };
const DEF: Prefs = { voice: 'Kore', voice2: 'Puck', two: false, quality: 'std', speed: 1, fav: [], draft: '' };
const KEY = 'ttv.prefs.v1';
/** Settings and the unfinished draft live in localStorage. They load after first paint so the page renders the same on the server. */
export function usePrefs() {
  const [p, setP] = useState<Prefs>(DEF); const [ready, setReady] = useState(false); const t = useRef<number | undefined>(undefined);
  useEffect(() => { try { setP({ ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }); } catch {} setReady(true); }, []);
  useEffect(() => {
    if (!ready) return; window.clearTimeout(t.current);
    t.current = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }, 300);
  }, [p, ready]);
  const set = (x: Partial<Prefs>) => setP((o) => ({ ...o, ...x }));
  return [p, set, ready] as const;
}

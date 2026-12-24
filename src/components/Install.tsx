'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from './Icon';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
const KEY = 'ttv.install.dismissed'; const COOL = 7 * 86400000;

/** Install state for the app: Chrome and Edge give a prompt event, iPhone and iPad need manual steps. */
export function useInstall() {
  const [ev, setEv] = useState<BIP | null>(null); const [ios, setIos] = useState(false); const [done, setDone] = useState(true); const [banner, setBanner] = useState(false);
  useEffect(() => {
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setDone(standalone); setIos(isIos && !standalone);
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as BIP); };
    const onInstalled = () => { setDone(true); setEv(null); setBanner(false); };
    addEventListener('beforeinstallprompt', onPrompt); addEventListener('appinstalled', onInstalled);
    let t: number | undefined;
    if (!standalone) { const last = Number(localStorage.getItem(KEY) || 0); if (Date.now() - last > COOL) t = window.setTimeout(() => setBanner(true), 2500); }
    return () => { removeEventListener('beforeinstallprompt', onPrompt); removeEventListener('appinstalled', onInstalled); window.clearTimeout(t); };
  }, []);
  const can = !done && (!!ev || ios);
  const dismiss = useCallback(() => { setBanner(false); try { localStorage.setItem(KEY, String(Date.now())); } catch {} }, []);
  const install = useCallback(async () => {
    if (!ev) { setBanner(true); return; }
    await ev.prompt(); const r = await ev.userChoice.catch(() => null); setEv(null);
    if (r?.outcome === 'accepted') setBanner(false); else dismiss();
  }, [ev, dismiss]);
  return { can, ios, ev: !!ev, banner: banner && can, install, dismiss };
}

export function InstallBanner({ i }: { i: ReturnType<typeof useInstall> }) {
  if (!i.banner) return null;
  return (
    <div className="inst" role="dialog" aria-label="Install the app">
      <span className="logo"><Icon n="logo" s={22} /></span>
      <div className="itext">
        <b>Install Text to Voice</b>
        {i.ev ? <small>Opens like an app, starts faster and plays your saved audio offline.</small>
          : <small>Tap <span className="inline"><Icon n="share" s={15} /></span> Share, then <b>Add to Home Screen</b>.</small>}
      </div>
      <div className="iact">
        {i.ev && <button className="btn solid" onClick={i.install}>Install</button>}
        <button className="btn" onClick={i.dismiss}>{i.ev ? 'Not now' : 'Got it'}</button>
      </div>
    </div>
  );
}

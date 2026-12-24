'use client';
import { useEffect, useState, type RefObject } from 'react';
import Icon from './Icon';
import { wavToMp3 } from '@/lib/mp3';

export type ClipView = { id: string; title: string; seconds: number; blob: Blob };
export type Ctx = {
  au: RefObject<HTMLAudioElement | null>; key: string; playing: boolean; speed: number;
  play: (key: string, url: string, title?: string) => void; setSpeed: (n: number) => void; urlFor: (c: ClipView) => string; canShare: boolean;
};
export const fmt = (s: number) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const slug = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'audio';
const mp3Cache = new Map<string, Blob>();
function save(b: Blob, name: string) { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

function Scrub({ ctx, active, seconds }: { ctx: Ctx; active: boolean; seconds: number }) {
  const [t, setT] = useState(0); const [d, setD] = useState(seconds);
  useEffect(() => {
    const a = ctx.au.current; if (!a || !active) { setT(0); return; }
    const f = () => { setT(a.currentTime); if (isFinite(a.duration) && a.duration > 0) setD(a.duration); };
    f(); a.addEventListener('timeupdate', f); a.addEventListener('loadedmetadata', f); a.addEventListener('seeked', f);
    return () => { a.removeEventListener('timeupdate', f); a.removeEventListener('loadedmetadata', f); a.removeEventListener('seeked', f); };
  }, [active, ctx.au]);
  return (
    <div className="scrub">
      <input type="range" min={0} max={d || 1} step={0.1} value={Math.min(t, d || 1)} aria-label="Seek" style={{ ['--p' as string]: `${d ? (t / d) * 100 : 0}%` }}
        onChange={(e) => { const v = +e.target.value; setT(v); if (active && ctx.au.current) ctx.au.current.currentTime = v; }} />
      <div className="times"><span>{fmt(t)}</span><span>{fmt(d)}</span></div>
    </div>
  );
}

export default function Player({ c, ctx, onReuse, onDelete }: { c: ClipView; ctx: Ctx; onReuse?: () => void; onDelete?: () => void }) {
  const key = 'c:' + c.id; const active = ctx.key === key; const on = active && ctx.playing;
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const next = () => ctx.setSpeed(SPEEDS[(SPEEDS.indexOf(ctx.speed) + 1) % SPEEDS.length] ?? 1);
  async function mp3() {
    setErr(''); setBusy('Encoding');
    try { let b = mp3Cache.get(c.id); if (!b) { b = await wavToMp3(c.blob); mp3Cache.set(c.id, b); } save(b, slug(c.title) + '.mp3'); }
    catch { setErr('Could not make the MP3. Download the WAV instead.'); } finally { setBusy(''); }
  }
  async function share() {
    try { const f = new File([c.blob], slug(c.title) + '.wav', { type: 'audio/wav' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: c.title }); else save(c.blob, f.name); } catch { /* cancelled */ }
  }
  return (
    <div className="player">
      <div className="prow">
        <button className="playbtn" onClick={() => ctx.play(key, ctx.urlFor(c), c.title)} aria-label={on ? 'Pause' : 'Play'}><Icon n={on ? 'pause' : 'play'} s={26} /></button>
        <Scrub ctx={ctx} active={active} seconds={c.seconds} />
        <button className="pill" onClick={next} aria-label={`Speed ${ctx.speed} times, tap to change`}>{ctx.speed}x</button>
      </div>
      <div className="acts">
        <button className="btn" onClick={() => save(c.blob, slug(c.title) + '.wav')}><Icon n="down" s={18} />WAV</button>
        <button className="btn" onClick={mp3} disabled={!!busy}><Icon n="down" s={18} />{busy ? 'Encoding' : 'MP3'}</button>
        {ctx.canShare && <button className="btn" onClick={share} aria-label="Share"><Icon n="share" s={18} />Share</button>}
        {onReuse && <button className="btn" onClick={onReuse}><Icon n="reuse" s={18} />Reuse text</button>}
        {onDelete && <button className="btn danger" onClick={onDelete} aria-label="Delete"><Icon n="trash" s={18} /></button>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

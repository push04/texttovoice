'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { useInstall, InstallBanner } from './Install';
import Player, { fmt, type ClipView, type Ctx } from './Player';
import { VOICES, sampleUrl } from '@/lib/voices';
import { usePrefs } from '@/lib/prefs';
import { clean, planOne, planTwo, MAX_CHARS, EXAMPLE, type Part } from '@/lib/text';
import { joinPcm, wavBlob, secondsOf, RATE } from '@/lib/wav';
import { listClips, saveClip, deleteClip, clearClips, type Clip } from '@/lib/db';

type Tab = 'create' | 'voices' | 'library';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mb = (b: number) => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576 < 10 ? (b / 1048576).toFixed(1) : Math.round(b / 1048576)) + ' MB');
const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

async function fetchPart(p: Part, signal: AbortSignal) {
  for (let a = 0; ; a++) {
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p), signal }).catch((e) => { if ((e as Error).name === 'AbortError') throw e; throw new Error('Could not reach the server. Check your connection and try again.'); });
    if (r.ok) return { pcm: new Uint8Array(await r.arrayBuffer()), rate: +(r.headers.get('X-Rate') || RATE) };
    const j = await r.json().catch(() => ({} as { error?: string }));
    if (r.status === 429 || r.status === 400 || a >= 1) throw new Error(j.error || 'Could not make the audio. Try again.');
    await sleep(900);
  }
}

export default function App() {
  const [prefs, setPrefs, ready] = usePrefs();
  const [tab, setTab] = useState<Tab>('create');
  const [clips, setClips] = useState<Clip[]>([]);
  const [cur, setCur] = useState<ClipView | null>(null);
  const [busy, setBusy] = useState<{ i: number; n: number } | null>(null);
  const [err, setErr] = useState('');
  const [slot, setSlot] = useState<'a' | 'b'>('a');
  const [filter, setFilter] = useState<'all' | 'fav' | 'f' | 'm'>('all');
  const [open, setOpen] = useState('');
  const [armed, setArmed] = useState(false);
  const [store, setStore] = useState('');
  const [canShare, setCanShare] = useState(false);
  const inst = useInstall(); const [online, setOnline] = useState(true);
  const au = useRef<HTMLAudioElement>(null); const ac = useRef<AbortController | null>(null); const urls = useRef(new Map<string, string>());
  const [pl, setPl] = useState({ key: '', playing: false });
  const speedRef = useRef(1); speedRef.current = prefs.speed;

  useEffect(() => { listClips().then(setClips); setCanShare(typeof navigator !== 'undefined' && 'share' in navigator); if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {});
    const q = new URLSearchParams(location.search).get('tab'); if (q === 'library' || q === 'voices') setTab(q);
    const on = () => setOnline(navigator.onLine); on(); addEventListener('online', on); addEventListener('offline', on); return () => { removeEventListener('online', on); removeEventListener('offline', on); }; }, []);
  useEffect(() => { if (tab === 'library') navigator.storage?.estimate?.().then((e) => setStore(e.usage ? `${mb(e.usage)} used` : '')).catch(() => {}); }, [tab, clips]);

  const urlFor = useCallback((c: ClipView) => { let u = urls.current.get(c.id); if (!u) { u = URL.createObjectURL(c.blob); urls.current.set(c.id, u); } return u; }, []);
  const play = useCallback((key: string, url: string, title?: string) => {
    const a = au.current; if (!a) return;
    if (pl.key === key) { if (a.paused) a.play().catch(() => {}); else a.pause(); return; }
    a.src = url; a.playbackRate = key.startsWith('v:') ? 1 : speedRef.current; a.play().catch(() => {});
    setPl({ key, playing: true });
    if ('mediaSession' in navigator && title) {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Text to Voice' });
      navigator.mediaSession.setActionHandler('play', () => a.play()); navigator.mediaSession.setActionHandler('pause', () => a.pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => { a.currentTime = Math.max(0, a.currentTime - 10); }); navigator.mediaSession.setActionHandler('seekforward', () => { a.currentTime += 10; });
    }
  }, [pl.key]);
  const setSpeed = useCallback((n: number) => { setPrefs({ speed: n }); const a = au.current; if (a && pl.key.startsWith('c:')) a.playbackRate = n; }, [pl.key, setPrefs]);
  const ctx: Ctx = { au, key: pl.key, playing: pl.playing, speed: prefs.speed, play, setSpeed, urlFor, canShare };

  async function generate() {
    setErr(''); const t = clean(prefs.draft);
    if (!t) return; if (t.length > MAX_CHARS) { setErr(`That is ${t.length.toLocaleString()} characters. The limit is ${MAX_CHARS.toLocaleString()}.`); return; }
    let parts: Part[];
    if (prefs.two) { const r = planTwo(t, prefs.voice, prefs.voice2); if (r.error) { setErr(r.error); return; } parts = r.parts; } else parts = planOne(t, prefs.voice);
    parts = parts.map((x) => ({ ...x, quality: prefs.quality })); au.current?.pause(); const ctl = new AbortController(); ac.current = ctl; setBusy({ i: 0, n: parts.length });
    try {
      const out: Uint8Array[] = []; let rate = RATE;
      for (let i = 0; i < parts.length; i++) { setBusy({ i, n: parts.length }); const r = await fetchPart(parts[i], ctl.signal); out.push(r.pcm); rate = r.rate; }
      const pcm = joinPcm(out, 220, rate); const blob = wavBlob(pcm, rate);
      const title = t.split('\n')[0].replace(/^[^:]{1,24}:\s*/, '').slice(0, 70) || 'Audio';
      const clip: Clip = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: Date.now(), title, text: prefs.draft, voice: prefs.two ? `${prefs.voice} + ${prefs.voice2}` : prefs.voice, seconds: secondsOf(pcm, rate), bytes: blob.size, blob };
      setCur(clip); navigator.storage?.persist?.().catch(() => {});
      saveClip(clip).then(() => listClips().then(setClips)).catch(() => setErr('Made the audio, but this browser would not save it to your library.'));
      setTimeout(() => play('c:' + clip.id, urlFor(clip), clip.title), 50);
    } catch (e) { if ((e as Error).name !== 'AbortError') setErr((e as Error).message || 'Something went wrong.'); }
    finally { setBusy(null); ac.current = null; }
  }
  async function drop(id: string) { await deleteClip(id); const u = urls.current.get(id); if (u) { URL.revokeObjectURL(u); urls.current.delete(id); } if (pl.key === 'c:' + id) { au.current?.pause(); setPl({ key: '', playing: false }); } if (cur?.id === id) setCur(null); setOpen(''); setClips(await listClips()); }
  async function wipe() { if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 3500); return; } au.current?.pause(); await clearClips(); urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current.clear(); setClips([]); setCur(null); setOpen(''); setPl({ key: '', playing: false }); setArmed(false); }
  async function paste() { try { const t = await navigator.clipboard.readText(); if (t) setPrefs({ draft: (prefs.draft ? prefs.draft + '\n' : '') + t }); } catch { setErr('Your browser blocked clipboard access. Paste into the box by hand.'); } }
  const pick = (v: string) => { if (prefs.two && slot === 'b') setPrefs({ voice2: v }); else setPrefs({ voice: v }); };
  const toggleFav = (v: string) => setPrefs({ fav: prefs.fav.includes(v) ? prefs.fav.filter((x) => x !== v) : [...prefs.fav, v] });
  const chosen = prefs.two && slot === 'b' ? prefs.voice2 : prefs.voice;
  const list = useMemo(() => VOICES.filter((v) => filter === 'all' || (filter === 'fav' ? prefs.fav.includes(v.name) : v.sex === filter)), [filter, prefs.fav]);
  const chars = clean(prefs.draft).length; const est = chars / 15;
  const editVoice = (s: 'a' | 'b') => { setSlot(s); setTab('voices'); };
  const prevOn = (n: string) => pl.key === 'v:' + n && pl.playing;
  const prev = (n: string) => play('v:' + n, sampleUrl(n));

  const nav: { id: Tab; label: string; icon: string }[] = [{ id: 'create', label: 'Create', icon: 'create' }, { id: 'voices', label: 'Voices', icon: 'voices' }, { id: 'library', label: 'Library', icon: 'library' }];
  const VoiceChip = ({ name, s, label }: { name: string; s: 'a' | 'b'; label?: string }) => (
    <div className="vchip">
      <button className="vplay" onClick={() => prev(name)} aria-label={`Preview ${name}`}><Icon n={prevOn(name) ? 'pause' : 'play'} s={18} /></button>
      <button className="vmain" onClick={() => editVoice(s)}><small>{label || 'Voice'}</small><b>{name}</b></button>
      <Icon n="chev" s={16} />
    </div>
  );

  return (
    <div className="app">
      <audio ref={au} preload="none" onPlay={() => setPl((p) => ({ ...p, playing: true }))} onPause={() => setPl((p) => ({ ...p, playing: false }))} onEnded={() => setPl((p) => ({ ...p, playing: false }))} />
      <header className="top">
        <div className="brand"><span className="logo"><Icon n="logo" s={22} /></span><span>Text to Voice</span></div>
        {inst.can && <button className="instbtn" onClick={inst.install}><Icon n="down" s={16} />Install</button>}
        <nav className="tabs" aria-label="Sections">{nav.map((n) => <button key={n.id} className={tab === n.id ? 'on' : ''} aria-current={tab === n.id ? 'page' : undefined} onClick={() => setTab(n.id)}>{n.label}{n.id === 'library' && clips.length ? <i>{clips.length}</i> : null}</button>)}</nav>
      </header>

      {!online && <p className="offline" role="status">You are offline. Saved audio still plays. Making new audio needs a connection.</p>}
      <main className="main" key={tab}>
        {tab === 'create' && (
          <section className="view">
            <div className="seg" role="group" aria-label="Voices">
              <button className={!prefs.two ? 'on' : ''} onClick={() => setPrefs({ two: false })}>One voice</button>
              <button className={prefs.two ? 'on' : ''} onClick={() => setPrefs({ two: true })}>Two voices</button>
            </div>
            <div className={'vrow' + (prefs.two ? ' two' : '')}>
              <VoiceChip name={prefs.voice} s="a" label={prefs.two ? 'Voice A, first name' : 'Voice'} />
              {prefs.two && <VoiceChip name={prefs.voice2} s="b" label="Voice B, second name" />}
            </div>
            <div className="seg small" role="group" aria-label="Quality">
              {([['fast', 'Fast'], ['std', 'Standard'], ['pro', 'Studio']] as const).map(([k, l]) => <button key={k} className={prefs.quality === k ? 'on' : ''} onClick={() => setPrefs({ quality: k })}>{l}</button>)}
            </div>
            <div className="field">
              <textarea value={prefs.draft} onChange={(e) => setPrefs({ draft: e.target.value })} spellCheck placeholder={prefs.two ? 'Write a script. One line per turn, starting with a name:\nAnna: Hello\nBen: Hi there' : 'Type or paste anything. It can be in any language and as long as a few pages.'} aria-label="Text to read" disabled={!!busy} />
              <div className="fbar">
                <span className={chars > MAX_CHARS ? 'bad' : ''}>{chars.toLocaleString()} / {MAX_CHARS.toLocaleString()}{chars > 0 && <> · about {est < 60 ? Math.max(1, Math.round(est)) + ' sec' : Math.round(est / 60) + ' min'}</>}</span>
                <span className="fbtns">
                  {prefs.two && !prefs.draft && <button onClick={() => setPrefs({ draft: EXAMPLE })}>Example</button>}
                  {!prefs.draft && <button onClick={paste}><Icon n="paste" s={16} />Paste</button>}
                  {prefs.draft && !busy && <button onClick={() => setPrefs({ draft: '' })}><Icon n="x" s={16} />Clear</button>}
                </span>
              </div>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="bar">
              {busy ? (
                <div className="prog" role="status">
                  <div className="track"><i style={{ width: `${((busy.i + 0.4) / busy.n) * 100}%` }} /></div>
                  <span>{busy.n > 1 ? `Part ${busy.i + 1} of ${busy.n}` : 'Recording'}</span>
                  <button className="btn" onClick={() => ac.current?.abort()}>Cancel</button>
                </div>
              ) : <button className="go" onClick={generate} disabled={!ready || !chars}>Make audio</button>}
            </div>
            {cur && !busy && <div className="result"><h2>Your audio</h2><Player c={cur} ctx={ctx} /></div>}
          </section>
        )}

        {tab === 'voices' && (
          <section className="view">
            <p className="lead">Tap play to hear a voice. Tap a row to use it.</p>
            {prefs.two && <div className="seg" role="group" aria-label="Which voice"><button className={slot === 'a' ? 'on' : ''} onClick={() => setSlot('a')}>Voice A · {prefs.voice}</button><button className={slot === 'b' ? 'on' : ''} onClick={() => setSlot('b')}>Voice B · {prefs.voice2}</button></div>}
            <div className="chips" role="group" aria-label="Filter">{([['all', 'All'], ['fav', 'Favourites'], ['f', 'Female'], ['m', 'Male']] as const).map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
            {list.length === 0 && <p className="empty">No favourites yet. Tap the star on a voice to keep it here.</p>}
            <ul className="vlist">
              {list.map((v) => (
                <li key={v.name} className={chosen === v.name ? 'sel' : ''}>
                  <button className="vplay" onClick={() => prev(v.name)} aria-label={`Preview ${v.name}`}><Icon n={prevOn(v.name) ? 'pause' : 'play'} s={20} /></button>
                  <button className="vinfo" onClick={() => pick(v.name)} aria-pressed={chosen === v.name}><b>{v.name}</b><small>{v.tone} · {v.sex === 'f' ? 'Female' : 'Male'}</small></button>
                  {chosen === v.name && <span className="tick"><Icon n="check" s={18} /></span>}
                  <button className={'star' + (prefs.fav.includes(v.name) ? ' on' : '')} onClick={() => toggleFav(v.name)} aria-label={prefs.fav.includes(v.name) ? `Remove ${v.name} from favourites` : `Add ${v.name} to favourites`} aria-pressed={prefs.fav.includes(v.name)}><Icon n="star" s={20} fill={prefs.fav.includes(v.name)} /></button>
                </li>
              ))}
            </ul>
            <div className="bar"><button className="go" onClick={() => setTab('create')}><Icon n="back" s={18} />Back to text</button></div>
          </section>
        )}

        {tab === 'library' && (
          <section className="view">
            <div className="lhead"><div><h2>Saved audio</h2><small>{clips.length ? `${clips.length} saved on this device${store ? ' · ' + store : ''}` : 'Stored in this browser only'}</small></div>{clips.length > 0 && <button className={'btn' + (armed ? ' danger' : '')} onClick={wipe}>{armed ? 'Tap again to delete all' : 'Clear all'}</button>}</div>
            {!clips.length && <div className="empty"><Icon n="library" s={34} /><p>Nothing saved yet.<br />Audio you make is kept here, so it is still there when you come back.</p><button className="go small" onClick={() => setTab('create')}>Make audio</button></div>}
            <ul className="clips">
              {clips.map((c) => {
                const on = open === c.id; const playing = pl.key === 'c:' + c.id && pl.playing;
                return (
                  <li key={c.id} className={on ? 'open' : ''}>
                    <div className="crow">
                      <button className="vplay" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { play('c:' + c.id, urlFor(c), c.title); setOpen(c.id); }}><Icon n={playing ? 'pause' : 'play'} s={20} /></button>
                      <button className="cinfo" onClick={() => setOpen(on ? '' : c.id)} aria-expanded={on}><b>{c.title}</b><small>{c.voice} · {fmt(c.seconds)} · {mb(c.bytes)} · {when(c.created)}</small></button>
                    </div>
                    {on && <Player c={c} ctx={ctx} onReuse={() => { setPrefs({ draft: c.text }); setTab('create'); }} onDelete={() => drop(c.id)} />}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>

 <InstallBanner i={inst} />
      <nav className="bottom" aria-label="Sections">{nav.map((n) => <button key={n.id} className={tab === n.id ? 'on' : ''} aria-current={tab === n.id ? 'page' : undefined} onClick={() => setTab(n.id)}><Icon n={n.icon} s={24} /><span>{n.label}</span>{n.id === 'library' && clips.length ? <i>{clips.length}</i> : null}</button>)}</nav>
    </div>
  );
}

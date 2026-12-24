import { NextResponse } from 'next/server';
import { NAMES } from '@/lib/voices';
import { liveSpeak, liveDialogue } from '@/lib/live';
export const maxDuration = 60;

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const STD = (process.env.GEMINI_TTS_MODELS || 'gemini-3.8-flash-tts,gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts,gemini-3.8-flash-lite-tts').split(',').map((s) => s.trim()).filter(Boolean);
/** Standard, Fast (lite model first), Studio (the Pro model first). Each falls back to the standard list. */
const ORDER: Record<string, string[]> = { std: STD, fast: ['gemini-3.8-flash-lite-tts', ...STD], pro: ['gemini-2.5-pro-preview-tts', ...STD] };
const MAX_PART = 1500;
/** A model that says its daily quota is spent is skipped for a while, so requests do not waste time on it. */
const cooling = new Map<string, number>();

/* Light per-visitor limits (kept in memory, so they reset when the server restarts). */
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(); const a = (hits.get(ip) || []).filter((t) => now - t < 86400000);
  const recent = a.filter((t) => now - t < 600000).length;
  if (recent >= 40 || a.length >= 300) { hits.set(ip, a); return true; }
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 86400000) hits.delete(k);
  return false;
}
const err = (m: string, s: number) => NextResponse.json({ error: m }, { status: s });

/** Models answer either with a WAV file or with raw 16-bit PCM. Hand back raw PCM and the sample rate. */
function pcmOf(buf: Buffer, mime: string) {
  let rate = Number(/rate=(\d+)/i.exec(mime)?.[1] || 24000);
  if (buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF') {
    rate = buf.readUInt32LE(24); let o = 12;
    while (o + 8 <= buf.length) { const id = buf.toString('ascii', o, o + 4); const sz = buf.readUInt32LE(o + 4); if (id === 'data') return { pcm: buf.subarray(o + 8, Math.min(buf.length, o + 8 + sz)), rate }; o += 8 + sz + (sz & 1); }
    return { pcm: buf.subarray(44), rate };
  }
  return { pcm: buf, rate };
}

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY; if (!key) return err('The server has no API key set.', 500);
  const ip = (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  if (limited(ip)) return err('Too many requests from your connection. Try again in a few minutes.', 429);
  let b: { text?: string; voice?: string; voices?: { name: string; voice: string }[]; quality?: string };
  try { b = await req.json(); } catch { return err('Bad request.', 400); }
  const text = (b.text || '').trim();
  if (!text || text.length > MAX_PART) return err(`Each part must be 1 to ${MAX_PART} characters.`, 400);
  let cfg: unknown;
  if (b.voices && b.voices.length === 2) {
    if (!b.voices.every((v) => NAMES.has(v.voice) && /^[\p{L}\p{M}\p{N} .'-]{1,24}$/u.test(v.name))) return err('Unknown voice.', 400);
    cfg = { multiSpeakerVoiceConfig: { speakerVoiceConfigs: b.voices.map((v) => ({ speaker: v.name, voiceConfig: { prebuiltVoiceConfig: { voiceName: v.voice } } })) } };
  } else {
    const v = b.voice || 'Kore'; if (!NAMES.has(v)) return err('Unknown voice.', 400);
    cfg = { voiceConfig: { prebuiltVoiceConfig: { voiceName: v } } };
  }
  const body = JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: cfg } });
  let last = 'No model answered.';
  const order = [...new Set(ORDER[b.quality || 'std'] || STD)]; const live = order.filter((m) => (cooling.get(m) || 0) < Date.now());
  for (const m of live.length ? live : order) {
    try {
      const r = await fetch(`${BASE}${m}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body, cache: 'no-store', signal: AbortSignal.timeout(45000) });
      const j = await r.json();
      if (!r.ok) { last = j?.error?.message?.slice(0, 160) || `Error ${r.status}`; if (r.status === 429) cooling.set(m, Date.now() + 30 * 60000); continue; }
      const d = j?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData)?.inlineData as { data: string; mimeType: string } | undefined;
      if (!d) { last = 'The model returned no audio for this text.'; continue; }
      const { pcm, rate } = pcmOf(Buffer.from(d.data, 'base64'), d.mimeType || '');
      return new NextResponse(new Uint8Array(pcm), { headers: { 'Content-Type': 'application/octet-stream', 'X-Rate': String(rate), 'Cache-Control': 'no-store' } });
    } catch (e) { last = e instanceof Error ? e.message : 'Request failed.'; }
  }
  /* The normal models are out of quota or failed: use the backup engine (no daily limit). */
  try {
    const pcm = b.voices && b.voices.length === 2 ? await liveDialogue(key, text, b.voices) : await liveSpeak(key, text, b.voice || 'Kore');
    return new NextResponse(new Uint8Array(pcm), { headers: { 'Content-Type': 'application/octet-stream', 'X-Rate': '24000', 'X-Engine': 'live', 'Cache-Control': 'no-store' } });
  } catch (e) { last = e instanceof Error ? e.message : last; }
  return err(last, 502);
}

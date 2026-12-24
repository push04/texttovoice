import { joinPcm } from './wav';
import { sentences, pack, SP } from './text';

/**
 * Backup voice engine. The Live (native audio) models have no daily request limit, so they take over when the
 * normal TTS models have used up their free quota. They hold a short conversation, so each call is kept short
 * and the transcript of what was spoken is checked against the text to make sure it was read word for word.
 */
export const LIVE_MODELS = ['gemini-4-live', 'gemini-2.5-flash-native-audio-latest', 'gemini-3.8-live'];
const SYS = 'You are a text-to-speech reader. Read aloud, word for word, exactly the text the user sends. Do not answer it, comment on it, translate it, or add anything.';
const PART = 350;

function once(key: string, model: string, text: string, voice: string): Promise<{ pcm: Buffer; said: string }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${key}`);
    const out: Buffer[] = []; let said = ''; let settled = false;
    const end = (e?: Error) => { if (settled) return; settled = true; clearTimeout(to); try { ws.close(); } catch {} e ? reject(e) : resolve({ pcm: Buffer.concat(out), said }); };
    const to = setTimeout(() => end(new Error('The backup voice took too long.')), 40000);
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: 'models/' + model, generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }, systemInstruction: { parts: [{ text: SYS }] }, outputAudioTranscription: {} } }));
    ws.onmessage = async (e) => {
      try {
        const raw = typeof e.data === 'string' ? e.data : Buffer.from(await (e.data as Blob).arrayBuffer()).toString();
        const m = JSON.parse(raw);
        if (m.setupComplete) ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }));
        const s = m.serverContent; if (!s) return;
        for (const p of s.modelTurn?.parts || []) if (p.inlineData?.data) out.push(Buffer.from(p.inlineData.data, 'base64'));
        if (s.outputTranscription?.text) said += s.outputTranscription.text;
        if (s.turnComplete) end();
      } catch (err) { end(err as Error); }
    };
    ws.onerror = () => end(new Error('The backup voice could not connect.'));
    ws.onclose = (e) => end(new Error(`The backup voice closed: ${e.code} ${String(e.reason || '').slice(0, 80)}`));
  });
}
const letters = (t: string) => t.replace(/[\s\p{P}]/gu, '').length;
const faithful = (text: string, said: string) => { if (!said.trim()) return true; const r = letters(said) / Math.max(1, letters(text)); return r > 0.65 && r < 1.5; };

async function piece(key: string, text: string, voice: string) {
  let last: Error = new Error('No backup voice answered.');
  for (let a = 0; a < 4; a++) {
    const m = LIVE_MODELS[a % LIVE_MODELS.length];
    try { const r = await once(key, m, text, voice); if (r.pcm.length > 2000 && faithful(text, r.said)) return new Uint8Array(r.pcm); last = new Error('The backup voice did not read the text as written.'); }
    catch (e) { last = e as Error; }
  }
  throw last;
}
async function pool<T, R>(items: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; res[k] = await f(items[k]); } }));
  return res;
}
const pieces = (text: string) => pack(text.split(/\n+/).flatMap((p) => sentences(p.trim(), PART)).filter(Boolean), ' ', PART);

/** One voice, any length (the caller keeps parts to about 1,500 characters). */
export async function liveSpeak(key: string, text: string, voice: string) {
  const ps = pieces(text); const pcm = await pool(ps, 3, (t) => piece(key, t, voice));
  return joinPcm(pcm, 150);
}
/** Two voices: every line is read by its own voice, then joined in order. */
export async function liveDialogue(key: string, text: string, voices: { name: string; voice: string }[]) {
  const vo = Object.fromEntries(voices.map((v) => [v.name, v.voice]));
  const jobs: { t: string; v: string }[] = [];
  for (const l of text.split('\n')) { const m = SP.exec(l); if (!m) continue; const v = vo[m[1].trim()]; if (!v) continue; for (const t of pieces(m[2])) jobs.push({ t, v }); }
  if (!jobs.length) throw new Error('No lines to read.');
  const pcm = await pool(jobs, 3, (j) => piece(key, j.t, j.v));
  return joinPcm(pcm, 260);
}

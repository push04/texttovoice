// Generates one short preview clip per voice into public/samples (needs GEMINI_API_KEY in .env.local). Run once: npm run samples
import fs from 'node:fs'; import { Mp3Encoder } from '@breezystack/lamejs';
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const models = [...new Set(['gemini-3.8-flash-lite-tts', ...env.GEMINI_TTS_MODELS.split(',')])];
const src = fs.readFileSync('src/lib/voices.ts', 'utf8'); const names = [...src.matchAll(/name: '(\w+)'/g)].map((m) => m[1]);
const pcmOf = (buf, mime) => { let rate = +(/rate=(\d+)/i.exec(mime)?.[1] || 24000); if (buf.toString('ascii', 0, 4) === 'RIFF') { rate = buf.readUInt32LE(24); let o = 12; while (o + 8 <= buf.length) { const id = buf.toString('ascii', o, o + 4), sz = buf.readUInt32LE(o + 4); if (id === 'data') return { pcm: buf.subarray(o + 8, o + 8 + sz), rate }; o += 8 + sz + (sz & 1); } } return { pcm: buf, rate }; };
fs.mkdirSync('public/samples', { recursive: true });
for (const n of names) {
  const out = `public/samples/${n}.mp3`; if (fs.existsSync(out)) continue;
  let done = false;
  for (let t = 0; t < 4 && !done; t++) for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: `Hi, I am ${n}. This is how I sound when I read your text out loud.` }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: n } } } } }) });
    const j = await r.json(); const d = j?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!d) { console.log(n, m, r.status, j?.error?.message?.slice(0, 80)); continue; }
    const { pcm, rate } = pcmOf(Buffer.from(d.data, 'base64'), d.mimeType || ''); const s = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.length & ~1)));
    const enc = new Mp3Encoder(1, rate, 56); const parts = []; for (let i = 0; i < s.length; i += 1152) { const b = enc.encodeBuffer(s.subarray(i, i + 1152)); if (b.length) parts.push(Buffer.from(b)); } parts.push(Buffer.from(enc.flush()));
    fs.writeFileSync(out, Buffer.concat(parts)); console.log(n, m, (s.length / rate).toFixed(1) + 's', fs.statSync(out).size + 'B'); done = true; break;
  }
  if (!done) console.log('FAILED', n);
  await new Promise((r) => setTimeout(r, 1500));
}

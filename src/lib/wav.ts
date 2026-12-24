export const RATE = 24000;
export function wavBlob(pcm: Uint8Array, rate = RATE) {
  const h = new DataView(new ArrayBuffer(44)); const w = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  return new Blob([h.buffer, pcm as BlobPart], { type: 'audio/wav' });
}
/** Join PCM parts with a short silence between them. */
export function joinPcm(parts: Uint8Array[], gapMs = 220, rate = RATE) {
  const gap = Math.round((rate * gapMs) / 1000) * 2; const n = parts.reduce((s, p) => s + p.length, 0) + gap * Math.max(0, parts.length - 1);
  const out = new Uint8Array(n); let o = 0;
  parts.forEach((p, i) => { out.set(p, o); o += p.length; if (i < parts.length - 1) o += gap; });
  return out;
}
export const secondsOf = (pcm: Uint8Array, rate = RATE) => pcm.length / 2 / rate;

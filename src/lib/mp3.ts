/** Encode a WAV blob (16-bit mono) to MP3 in the browser. The encoder is loaded only when needed. */
export async function wavToMp3(wav: Blob, onProgress?: (p: number) => void): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const buf = await wav.arrayBuffer(); const dv = new DataView(buf);
  const rate = dv.getUint32(24, true); const pcm = new Int16Array(buf.slice(44, 44 + ((buf.byteLength - 44) & ~1)));
  const enc = new Mp3Encoder(1, rate, 96); const out: Uint8Array[] = []; const N = 1152;
  for (let i = 0, k = 0; i < pcm.length; i += N, k++) {
    const b = enc.encodeBuffer(pcm.subarray(i, i + N)); if (b.length) out.push(new Uint8Array(b));
    if (k % 150 === 0) { onProgress?.(i / pcm.length); await new Promise((r) => setTimeout(r)); }
  }
  const f = enc.flush(); if (f.length) out.push(new Uint8Array(f));
  return new Blob(out as BlobPart[], { type: 'audio/mpeg' });
}

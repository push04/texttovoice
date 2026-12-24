export const MAX_CHARS = 20000;
export const CHUNK = 900;
export type Part = { text: string; voice?: string; voices?: { name: string; voice: string }[]; quality?: string };

/** Tidy markup that would be spoken aloud. */
export function clean(t: string) {
  return t.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' link ').replace(/[*_`#>~|]+/g, '')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
export const SP = /^\s*([\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,23}?)\s*:\s*(\S.*)$/u;
/** Distinct speaker names, in the order they first appear ("Anna: Hello"). */
export function speakerNames(t: string) {
  const out: string[] = [];
  for (const l of t.split('\n')) { const m = SP.exec(l); if (m && !out.includes(m[1].trim())) out.push(m[1].trim()); }
  return out;
}
export function sentences(p: string, max = CHUNK): string[] {
  const s = p.match(/[^.!?\u0964\u2026]+(?:[.!?\u0964\u2026]+["')\]]*|$)\s*/g) || [p];
  const out: string[] = [];
  for (const x of s) {
    let r = x.trim();
    while (r.length > max) {
      let k = r.lastIndexOf(',', max); if (k < max / 2) k = r.lastIndexOf(' ', max); if (k < 1) k = max;
      out.push(r.slice(0, k + 1).trim()); r = r.slice(k + 1).trim();
    }
    if (r) out.push(r);
  }
  return out;
}
export function pack(units: string[], sep: string, max = CHUNK) {
  const out: string[] = []; let cur = '';
  for (const u of units) {
    if (cur && cur.length + u.length + sep.length > max) { out.push(cur); cur = u; } else cur = cur ? cur + sep + u : u;
  }
  if (cur) out.push(cur);
  return out;
}
/** One voice: split into parts the model can read in one go. */
export function planOne(text: string, voice: string): Part[] {
  const units = text.split(/\n+/).flatMap((p) => (p.length > CHUNK ? sentences(p) : [p.trim()])).filter(Boolean);
  return pack(units, '\n').map((t) => ({ text: t, voice }));
}
/** Two voices: lines look like "Anna: ..." and "Ben: ...". */
export function planTwo(text: string, a: string, b: string): { parts: Part[]; error?: string } {
  const names = speakerNames(text);
  if (names.length < 2) return { parts: [], error: 'Write the script as lines like "Anna: Hello" and "Ben: Hi there", with two names.' };
  if (names.length > 2) return { parts: [], error: 'Two voices only. Found ' + names.length + ' names: ' + names.join(', ') + '.' };
  const vo: Record<string, string> = { [names[0]]: a, [names[1]]: b };
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = SP.exec(l); return m ? { who: m[1].trim(), say: m[2].trim() } : null; });
  if (lines.some((l) => !l)) return { parts: [], error: 'Every line needs a name before the colon, for example "Anna: Hello".' };
  const L = lines as { who: string; say: string }[];
  const parts: Part[] = []; let cur: typeof L = [];
  const flush = () => {
    if (!cur.length) return;
    const present = [...new Set(cur.map((l) => l.who))];
    if (present.length === 2) parts.push({ text: cur.map((l) => `${l.who}: ${l.say}`).join('\n'), voices: present.map((n) => ({ name: n, voice: vo[n] })) });
    else parts.push({ text: cur.map((l) => l.say).join('\n'), voice: vo[present[0]] });
    cur = [];
  };
  let len = 0;
  for (const l of L) { if ((len + l.say.length > CHUNK || cur.length >= 6) && cur.length) { flush(); len = 0; } cur.push(l); len += l.say.length + l.who.length + 3; }
  flush();
  return { parts };
}
export const EXAMPLE = 'Anna: Did you hear? The new bus line opens on Monday.\nBen: Finally. Does it stop near the library?\nAnna: Right outside the main gate.\nBen: Then I am taking it every morning.';

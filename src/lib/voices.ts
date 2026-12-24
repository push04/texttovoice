export type Voice = { name: string; tone: string; sex: 'f' | 'm' };
/** The 30 prebuilt Gemini voices. Tone words are Google's own descriptions. */
export const VOICES: Voice[] = [
  { name: 'Zephyr', tone: 'Bright', sex: 'f' }, { name: 'Kore', tone: 'Firm', sex: 'f' }, { name: 'Leda', tone: 'Youthful', sex: 'f' },
  { name: 'Aoede', tone: 'Breezy', sex: 'f' }, { name: 'Callirrhoe', tone: 'Easy-going', sex: 'f' }, { name: 'Autonoe', tone: 'Bright', sex: 'f' },
  { name: 'Despina', tone: 'Smooth', sex: 'f' }, { name: 'Erinome', tone: 'Clear', sex: 'f' }, { name: 'Laomedeia', tone: 'Upbeat', sex: 'f' },
  { name: 'Achernar', tone: 'Soft', sex: 'f' }, { name: 'Gacrux', tone: 'Mature', sex: 'f' }, { name: 'Pulcherrima', tone: 'Forward', sex: 'f' },
  { name: 'Vindemiatrix', tone: 'Gentle', sex: 'f' }, { name: 'Sulafat', tone: 'Warm', sex: 'f' },
  { name: 'Puck', tone: 'Upbeat', sex: 'm' }, { name: 'Charon', tone: 'Informative', sex: 'm' }, { name: 'Fenrir', tone: 'Excitable', sex: 'm' },
  { name: 'Orus', tone: 'Firm', sex: 'm' }, { name: 'Enceladus', tone: 'Breathy', sex: 'm' }, { name: 'Iapetus', tone: 'Clear', sex: 'm' },
  { name: 'Umbriel', tone: 'Easy-going', sex: 'm' }, { name: 'Algieba', tone: 'Smooth', sex: 'm' }, { name: 'Algenib', tone: 'Gravelly', sex: 'm' },
  { name: 'Rasalgethi', tone: 'Informative', sex: 'm' }, { name: 'Alnilam', tone: 'Firm', sex: 'm' }, { name: 'Schedar', tone: 'Even', sex: 'm' },
  { name: 'Achird', tone: 'Friendly', sex: 'm' }, { name: 'Zubenelgenubi', tone: 'Casual', sex: 'm' }, { name: 'Sadachbia', tone: 'Lively', sex: 'm' },
  { name: 'Sadaltager', tone: 'Knowledgeable', sex: 'm' },
];
export const NAMES = new Set(VOICES.map((v) => v.name));
export const sampleUrl = (n: string) => `/samples/${n}.mp3`;

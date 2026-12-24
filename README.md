# Text to Voice

Paste any text, pick a voice, get natural speech you can play, download (WAV or MP3) or share. Built for phones first, and works well on a desktop too.

- 30 voices, each with a short preview you can play before choosing. Star the ones you like.
- One voice, or two voices for a script (`Anna: Hello` / `Ben: Hi there`).
- Any language. The voice model detects it from the text.
- Long text is split into parts and joined, up to 20,000 characters.
- Quality: Fast, Standard or Studio (different models).
- Playback speed 0.75x to 2x, seek bar, lock-screen controls.
- Saved audio, the last voice choices, favourites and an unfinished draft are kept in your browser (IndexedDB and localStorage). Nothing is stored on a server.
- Installable as an app. Chrome and Edge show an install prompt (and an Install button in the header); on iPhone it shows the Add to Home Screen steps. The app shell, voice previews and saved audio work offline; making new audio needs a connection.
- Hindi and other languages work: the voice model detects the language from the text.

## Run it

```bash
npm install
cp .env.example .env.local   # then put your key in GEMINI_API_KEY
npm run dev
```

The key stays on the server (`src/app/api/tts/route.ts`). It is never sent to the browser and `.env*` files are git-ignored.

## Deploy

Import the repo into Vercel and set `GEMINI_API_KEY` (and optionally `GEMINI_TTS_MODELS`). 

The free Gemini TTS models allow only about 10 requests per day each. When they are used up, the server switches to a backup engine (the Gemini Live models), which has no daily request limit, so audio keeps working. The backup reads each piece word for word (it checks the spoken transcript against your text) and two-voice scripts are read line by line. The normal TTS models are tried first because they are steadier on long text. For a busy public site, still enable billing on the key's project. The route also limits each visitor (40 requests per 10 minutes, 300 per day) so one person cannot drain the quota.

## Voice previews

The preview clips in `public/samples` were made once with `npm run samples` and are committed, so previews cost nothing at runtime.

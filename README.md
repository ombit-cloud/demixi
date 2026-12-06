# Demixi

A personal speech coach for one person: an experienced English teacher preparing for stage speeches.
Demixi helps her prepare a speech, rehearse it aloud, get honest spoken feedback, and practise the
words she personally finds tricky, in her own natural Indian English voice.

It's an installable web app (PWA): it opens from her Android home screen like any other app.

## Build stages

1. **Foundation** (0.1): the app shell, installable on Android, plus a server check.
2. **Core loop** (0.2): paste a speech, rehearse it, get Demixi's spoken feedback.
3. **Preparation** (0.3): "make it sound like you" and the performance script; feedback listens twice and only counts mistakes both listens agree on.
4. **My Words** and the **daily five minutes** (0.4): words collected from rehearsals and preparation, a word card with an instant "try it" check, and a short daily session (words, a line from her speech, a one-minute on-the-spot talk).
5. **After-event check-in** and polish (this version, 1.0): "How did it go?" with a confidence rating, Demixi's reply and one takeaway; first-vs-latest rehearsal; Settings with vibration, backup and restore.

## How it's put together

| Part | Service |
| --- | --- |
| App (React + Vite) | This repository |
| Hosting and private server functions (`/api`) | Vercel, free plan |
| Listening, pronunciation checking, feedback | Gemini API, free tier (`api/feedback.js`) |
| Demixi's voice | Gemini text-to-speech, free tier (`api/speak.js`), cached on the phone; the phone's own voice is the backup |
| Speeches, recordings, My Words | Stored on the phone itself |

## Secret keys

Keys are **never** put in this repository. They're added in Vercel, under
Project → Settings → Environment Variables:

- `GEMINI_API_KEY` (required)
- `GEMINI_MODEL` (optional; defaults to `gemini-3.5-flash`, falling back to `gemini-2.5-flash`)
- `GEMINI_VOICE` (optional; Demixi's voice, default `Sulafat`, which Google describes as warm)
- `GEMINI_TTS_MODEL` (optional; tried before the built-in list of voice models)

## Running it on a computer (optional)

```bash
npm install
npm run dev
```

The `/api` server functions only run on Vercel, so the home screen shows "Server not reachable yet"
on a local computer. That's expected.

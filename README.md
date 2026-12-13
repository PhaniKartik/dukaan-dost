# Dukaan Dost — voice-first inventory & khata for India's small shops

**Theme:** Livelihoods and small business

Millions of kirana stores, small wholesalers and local retailers track stock in notebooks and track customer credit (*udhaar*) in a separate khata book, or simply from memory. During busy hours, updating records is the last thing a shopkeeper can do, which leads to stockouts, over-ordering, forgotten dues and money stuck in unsold goods.

**Dukaan Dost lets a shopkeeper run both books by speaking in their own language**, mixing in English the way people really talk:

| Say | What happens |
|---|---|
| "Aaj 20 rice bags aaye hain" / "20 బియ్యం బస్తాలు వచ్చాయి" | Adds 20 bags of rice after a spoken "haan" |
| "5 biscuit packet bech diye" / "5 पैकेट बिस्कुट बेच दिए" | Records a sale (blocks it if stock would go negative) |
| "Sugar kitna bacha hai?" / "చక్కెర ఎంత మిగిలి ఉంది?" | Speaks the current stock |
| "Kya khatam ho raha hai?" | Lists low-stock items |
| "10 oil packets order karne hain" | Adds to an order list you can share on WhatsApp |
| "Soap ka stock 30 hai" | Corrects stock to 30 (always confirmed) |
| "Ramesh ne 500 udhaar liya" / "రమేష్ 300 అప్పు తీసుకున్నాడు" | Writes credit to Ramesh's khata. Any new name ("Kamala ne 300 udhaar liya", "Ravi Kumar ko 200 udhaar", "రాజుకి 300 అప్పు") becomes a new customer after you confirm |
| "Lakshmi ne 200 jama kiye" / "లక్ష్మి 500 కట్టింది" | Records a payment |
| "Ramesh ka kitna baaki hai?" / "Total udhaar kitna hai?" | Speaks dues for one customer or the whole shop |

## The core voice flow

1. Tap **Talk to Dukaan Dost**. It greets you in your language and listens, with a live mic-level indicator.
2. Your words are transcribed and shown on screen.
3. The parser works out the **intent, item or customer, quantity, unit and amount**.
4. If something is missing it **asks a follow-up** ("Kaun sa saamaan?", "Aaye ya bike?") and listens for the answer.
5. It **reads back a confirmation** ("20 बोरी चावल जोड़ दूँ?") and listens for *haan / nahi / avunu / vaddu*, or you can tap a button.
6. It updates the record and speaks the new balance, with **Undo** one tap away.

**Unclear speech never changes the books.** Low-confidence transcripts are shown for editing or retrying. Alternative transcripts from the recogniser are tried before giving up. Risky actions (stock corrections, new items or customers, large numbers, unit mismatches, AI-interpreted commands) are always confirmed, even in Quick mode.

## Languages

Telugu, Hindi and English are fully supported for voice in and voice out. Tamil and Kannada work wherever the browser supports those speech languages. The parser understands native scripts (Devanagari, Telugu, Tamil, Kannada), romanised Hinglish and Tenglish, native-script digits and number words. Replies are spoken in the chosen language. If the device has no voice for that language, the reply is shown on screen.

## Run it

```bash
docker compose up --build
```

Open <http://localhost:3000>. No `.env` file and no API keys are needed: the app starts and the whole voice flow works offline using the built-in parser.

Use **Chrome or Edge** for voice input (Web Speech API). Other browsers can use the typing box and the buttons. Voice needs `localhost` or HTTPS.

Optional settings (copy `.env.example` to `.env`):

| Variable | Purpose |
|---|---|
| `WISPR_API_KEY` | Turns on **Wispr Flow** Speech-to-Text (`platform-api.wisprflow.ai`) with live shop dictionary context (`products` + `customers`). Falls back to Web Speech API if unset or offline. |
| `GEMINI_API_KEY` | Turns on **Google Gemini** NLU (`gemini-2.5-flash`) as primary command understanding, with the offline rule parser as backup. Also accepts `GOOGLE_API_KEY`. |
| `PORT` | Host port (default 3000). |

Without Docker: `npm install && npm start` (Node 20+; builds the React frontend and starts the server). For hot-reloading UI development, run `npm run dev:server` and `npm run dev` in separate terminals. Tests: `npm test`.

Handy demo links: `/?lang=hi`, `/?lang=te#khata`, `/?lang=en#history`.

## How it's built

```
src/               React + Vite mobile-first web app
  App.jsx          Conversation state, voice flow, confirm/undo, routing
  components/      Header, StockView, KhataView, HistoryView, SettingsView, VoiceSheet, ManualFormModal, OnboardingModal, TabBar, Toast
  voice.js         Speech recognition, speech synthesis, mic level meter
  strings.js       UI text in 5 languages, examples, yes/no words
  utils.js         Formatting, storage, i18n helpers, yes/no classifier
  api.js           JSON API client
public/            Static PWA assets copied to dist/ (icon.svg, manifest.webmanifest)
server/            Node.js (no framework), one dependency
  parser.js        Offline multilingual rule parser (intent, entity, number, unit)
  lexicon.js       Keyword stems, units and number words for 5 languages
  engine.js        Follow-ups, confirmations, validation, apply, undo
  ai.js            AI-first NLU via Google Gemini (structured JSON output)
  wispr.js         Wispr Flow Voice Interface API client (16kHz WAV + shop dictionary)
  i18n.js          Spoken replies in 5 languages
  store.js         JSON-file store on a Docker volume (swap for Postgres/Supabase later)
test/              node:test suite: 49 cases across languages and flows
```

**Confidence-gated hybrid architecture:** When `WISPR_API_KEY` is set, Wispr Flow handles Speech-to-Text seeded with the shop's live catalog and customer names (falling back to Web Speech API if unconfigured/offline). On NLU, clean high-confidence single commands resolve locally in `<5ms` via the offline rule parser (`⚡ Offline`), while compound, self-corrected, or low-confidence utterances escalate automatically to **Google Gemini** (`✨ AI Fallback (Gemini)`), with offline rules still available as backup if Gemini is unreachable.

## Third-party dependencies and risks

| Dependency | Used for | Cost / risk | Mitigation |
|---|---|---|---|
| Browser Web Speech API (Chrome/Edge, Google/Microsoft speech services) | Speech-to-text | Free; quality in Telugu, Tamil and Kannada varies; needs internet; not available in Firefox | Typing fallback, editable transcript, alternative transcripts; roadmap: Sarvam / AI4Bharat IndicConformer / Bhashini STT |
| Browser `speechSynthesis` voices | Spoken replies | Free; Telugu, Tamil and Kannada voices missing on many devices | Replies always shown on screen; roadmap: server TTS (Sarvam Bulbul / Bhashini) |
| Google Gemini API (optional) | Fallback understanding | Pay per use, called only for unparsed sentences; network latency of about 1–2 s | Fully optional; rules handle the common phrasings offline |

## Roadmap

WhatsApp voice-note bot (no app install needed), server-side Indic speech-to-text and text-to-speech, per-shop accounts with sync, item prices and daily sales summaries, supplier ordering, and credit reminders on a schedule.

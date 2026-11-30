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
| `ANTHROPIC_API_KEY` | Turns on **AI understanding** with Claude as a fallback for sentences the offline parser can't work out. If it isn't set, Settings shows "Key not set" and everything else works. |
| `ANTHROPIC_MODEL` | Claude model for the fallback (default `claude-opus-5-5`). |
| `PORT` | Host port (default 3000). |

Without Docker: `npm install && npm start` (Node 20+). Tests: `npm test`.

Handy demo links: `/?lang=hi`, `/?lang=te#khata`, `/?lang=en#history`.

## How it's built

```
public/            Mobile-first web app (no build step)
  app.js           UI, conversation state, confirm/undo flow
  voice.js         Speech recognition, speech synthesis, mic level meter
  strings.js       UI text in 5 languages, examples, yes/no words
server/            Node.js (no framework), one dependency
  parser.js        Offline multilingual rule parser (intent, entity, number, unit)
  lexicon.js       Keyword stems, units and number words for 5 languages
  engine.js        Follow-ups, confirmations, validation, apply, undo
  ai.js            Optional Claude fallback (structured JSON output)
  i18n.js          Spoken replies in 5 languages
  store.js         JSON-file store on a Docker volume (swap for Postgres/Supabase later)
test/              node:test suite: 41 cases across languages and flows
```

**Hybrid understanding:** rules first, because they are instant, free and work offline, and they handle the everyday phrasings. Claude is used only when the rules fail, so AI costs stay small and stay tied to the hard cases.

## Third-party dependencies and risks

| Dependency | Used for | Cost / risk | Mitigation |
|---|---|---|---|
| Browser Web Speech API (Chrome/Edge, Google/Microsoft speech services) | Speech-to-text | Free; quality in Telugu, Tamil and Kannada varies; needs internet; not available in Firefox | Typing fallback, editable transcript, alternative transcripts; roadmap: Sarvam / AI4Bharat IndicConformer / Bhashini STT |
| Browser `speechSynthesis` voices | Spoken replies | Free; Telugu, Tamil and Kannada voices missing on many devices | Replies always shown on screen; roadmap: server TTS (Sarvam Bulbul / Bhashini) |
| Anthropic Claude API (optional) | Fallback understanding | Pay per use, called only for unparsed sentences; network latency of about 2–3 s | Fully optional; rules handle the common phrasings offline |

## Roadmap

WhatsApp voice-note bot (no app install needed), server-side Indic speech-to-text and text-to-speech, per-shop accounts with sync, item prices and daily sales summaries, supplier ordering, and credit reminders on a schedule.

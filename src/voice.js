// Browser voice I/O: speech recognition (Web Speech API), speech synthesis,
// and a live microphone level meter (with noise suppression constraints).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const srSupported = Boolean(SR);
export const ttsSupported = 'speechSynthesis' in window;

let voices = [];
function loadVoices() {
  voices = ttsSupported ? speechSynthesis.getVoices() : [];
}
if (ttsSupported) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

export function voiceFor(speechLang) {
  const base = speechLang.split('-')[0];
  return (
    voices.find((v) => v.lang === speechLang && /google|natural|online/i.test(v.name)) ||
    voices.find((v) => v.lang === speechLang) ||
    voices.find((v) => v.lang.replace('_', '-').startsWith(`${base}-`)) ||
    null
  );
}

let current = null;
let silenceTimer = null;
let aborted = false;

/**
 * Listen for speech. Resolves { text, alternatives, confidence } or { error }.
 * Uses continuous mode by default with an end-of-utterance silence debounce so
 * natural pauses mid-sentence don't cut the speaker off prematurely.
 */
export function listen(speechLang, { onInterim, continuous = true, silenceMs = 1800 } = {}) {
  return new Promise((resolve) => {
    if (!SR) return resolve({ error: 'unsupported' });
    stopListening();
    aborted = false;

    const rec = new SR();
    current = rec;
    rec.lang = speechLang;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = continuous;

    let finalParts = [];
    let lastInterim = '';
    let lastConfidence = 0;
    let lastAlternatives = [];
    let errorCode = null;
    let settled = false;

    const clearTimer = () => {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }
    };

    const scheduleFinish = (ms) => {
      clearTimer();
      if (!continuous) return;
      silenceTimer = setTimeout(() => {
        if (current === rec) {
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
        }
      }, ms);
    };

    rec.onresult = (e) => {
      finalParts = [];
      const interimParts = [];
      const confidences = [];
      let segAlts = [];

      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const txt = r[0]?.transcript?.trim() || '';
        if (r.isFinal) {
          if (txt) finalParts.push(txt);
          if (r[0]?.confidence > 0) confidences.push(r[0].confidence);
          if (e.results.length === 1) {
            segAlts = Array.from(r)
              .slice(1)
              .map((a) => a.transcript.trim())
              .filter(Boolean);
          }
        } else if (txt) {
          interimParts.push(txt);
        }
      }

      lastInterim = interimParts.join(' ').trim();
      lastConfidence = confidences.length ? Math.min(...confidences) : 0;
      lastAlternatives = segAlts;

      const display = [...finalParts, lastInterim].filter(Boolean).join(' ').trim();
      if (display && onInterim) onInterim(display);

      if (display) {
        // Wait longer if the user is still mid-phrase (interim active) vs after a finalized phrase
        scheduleFinish(lastInterim ? silenceMs + 600 : silenceMs);
      }
    };

    rec.onerror = (e) => {
      errorCode = e.error;
    };

    rec.onend = () => {
      clearTimer();
      if (current === rec) current = null;
      if (settled) return;
      settled = true;
      if (aborted) return resolve({ error: 'aborted' });

      const text = [...finalParts, finalParts.length ? '' : lastInterim]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (text) {
        resolve({ text, confidence: lastConfidence, alternatives: lastAlternatives });
      } else {
        resolve({ error: errorCode || 'no-speech' });
      }
    };

    try {
      rec.start();
    } catch {
      current = null;
      resolve({ error: 'busy' });
    }
  });
}

/** Gracefully finish listening and submit whatever was spoken so far. */
export function finishListening() {
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }
  if (current) {
    try {
      current.stop();
    } catch {
      /* ignore */
    }
  }
}

/** Cancel listening immediately without submitting. */
export function stopListening() {
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }
  if (current) {
    aborted = true;
    try {
      current.abort();
    } catch {
      /* ignore */
    }
    current = null;
  }
}

/** Speak text. Resolves true when finished, false if no voice is available. */
export function speak(text, speechLang) {
  return new Promise((resolve) => {
    if (!ttsSupported || !text) return resolve(false);
    const voice = voiceFor(speechLang);
    if (!voice) return resolve(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/₹/g, ' ₹ '));
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 1;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve(true);
      }
    };
    u.onend = finish;
    u.onerror = finish;
    setTimeout(finish, 1500 + text.length * 120); // safety net: some browsers never fire onend
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (ttsSupported) speechSynthesis.cancel();
}

// ---- Mic level meter (visual "I can hear you" feedback) ----
let meter = null;
export async function startMeter(onLevel) {
  if (meter || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) {
        const x = (v - 128) / 128;
        sum += x * x;
      }
      onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      raf = requestAnimationFrame(tick);
    };
    tick();
    meter = {
      stop: () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
      },
    };
  } catch {
    meter = null; // permission denied or unavailable: recognition still reports its own errors
  }
}

export function stopMeter() {
  if (meter) {
    meter.stop();
    meter = null;
  }
}

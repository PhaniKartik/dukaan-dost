// Browser voice I/O: speech recognition (Web Speech API), speech synthesis,
// and a live microphone level meter (with noise suppression constraints).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const srSupported = Boolean(SR);
export const ttsSupported = 'speechSynthesis' in window;

let voices = [];
function loadVoices() { voices = ttsSupported ? speechSynthesis.getVoices() : []; }
if (ttsSupported) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

export function voiceFor(speechLang) {
  const base = speechLang.split('-')[0];
  return voices.find((v) => v.lang === speechLang && /google|natural|online/i.test(v.name))
    || voices.find((v) => v.lang === speechLang)
    || voices.find((v) => v.lang.replace('_', '-').startsWith(`${base}-`))
    || null;
}

let current = null;

/** Listen once. Resolves { text, alternatives, confidence } or { error }. */
export function listen(speechLang, { onInterim } = {}) {
  return new Promise((resolve) => {
    if (!SR) return resolve({ error: 'unsupported' });
    stopListening();
    const rec = new SR();
    current = rec;
    rec.lang = speechLang;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = false;
    let final = null;
    let errorCode = null;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          final = {
            text: r[0].transcript.trim(),
            confidence: r[0].confidence,
            alternatives: Array.from(r).slice(1).map((a) => a.transcript.trim()),
          };
        } else interim += r[0].transcript;
      }
      if (interim && onInterim) onInterim(interim);
    };
    rec.onerror = (e) => { errorCode = e.error; };
    rec.onend = () => {
      current = null;
      if (final && final.text) resolve(final);
      else resolve({ error: errorCode || 'no-speech' });
    };
    try { rec.start(); } catch { resolve({ error: 'busy' }); }
  });
}

export function stopListening() {
  if (current) { try { current.abort(); } catch { /* ignore */ } current = null; }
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
    const finish = () => { if (!done) { done = true; resolve(true); } };
    u.onend = finish;
    u.onerror = finish;
    setTimeout(finish, 1500 + text.length * 120); // safety net: some browsers never fire onend
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() { if (ttsSupported) speechSynthesis.cancel(); }

// ---- Mic level meter (visual "I can hear you" feedback) ----
let meter = null;
export async function startMeter(onLevel) {
  if (meter || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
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
      for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      raf = requestAnimationFrame(tick);
    };
    tick();
    meter = { stop: () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
  } catch {
    meter = null; // permission denied or unavailable: recognition still reports its own errors
  }
}
export function stopMeter() { if (meter) { meter.stop(); meter = null; } }

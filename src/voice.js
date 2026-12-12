// Browser voice I/O:
// - Primary (when SARVAM_API_KEY is configured): Sarvam AI STT (saaras:v4) via MediaRecorder + VAD,
//   and Sarvam AI TTS (bulbul:v3) via /api/tts.
// - Backup (offline / no Sarvam key / fallback): Web Speech API + browser speechSynthesis.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const srSupported = Boolean(SR);
export const mediaRecSupported = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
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
let finishActive = null;
let cancelActive = null;
let currentAudio = null;

function pickMimeType() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
}

function listenWithSarvam(speechLang, { onInterim, onLevel, onProcessing, silenceMs = 1800 } = {}) {
  return new Promise(async (resolve) => {
    aborted = false;
    let stream;
    let ctx;
    let raf;
    let settled = false;
    let noSpeechTimer = null;
    let maxDurationTimer = null;

    const cleanup = () => {
      if (raf) cancelAnimationFrame(raf);
      if (noSpeechTimer) clearTimeout(noSpeechTimer);
      if (maxDurationTimer) clearTimeout(maxDurationTimer);
      finishActive = null;
      cancelActive = null;
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
    };

    const done = (val) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(val);
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
      });
    } catch (e) {
      const code = e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError' ? 'not-allowed' : 'no-speech';
      return done({ error: code });
    }

    if (aborted) return done({ error: 'aborted' });

    const mimeType = pickMimeType();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data);
    };

    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);

    let spoke = false;
    let speechFrames = 0;
    let lastSpeechAt = performance.now();

    const stopAndTranscribe = () => {
      if (rec.state === 'recording') {
        try { rec.stop(); } catch { /* ignore */ }
      }
    };

    finishActive = stopAndTranscribe;
    cancelActive = () => {
      aborted = true;
      if (rec.state === 'recording') {
        try { rec.stop(); } catch { /* ignore */ }
      } else {
        done({ error: 'aborted' });
      }
    };

    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) {
        const x = (v - 128) / 128;
        sum += x * x;
      }
      const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      if (onLevel) onLevel(lvl);

      const now = performance.now();
      if (lvl > 0.06) {
        speechFrames++;
        if (speechFrames >= 2) {
          spoke = true;
          lastSpeechAt = now;
          if (noSpeechTimer) {
            clearTimeout(noSpeechTimer);
            noSpeechTimer = null;
          }
        }
      } else if (spoke && now - lastSpeechAt >= silenceMs) {
        stopAndTranscribe();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    rec.onstop = async () => {
      if (aborted) return done({ error: 'aborted' });
      if (!chunks.length) return done({ error: 'no-speech' });
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
      if (blob.size < 900) return done({ error: 'no-speech' });

      if (onProcessing) onProcessing();
      else if (onInterim) onInterim('…');

      try {
        const res = await fetch(`/api/stt?lang=${encodeURIComponent(speechLang)}`, {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'audio/webm' },
          body: blob,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `STT HTTP ${res.status}`);
        const text = String(json.text || '').trim();
        if (!text) return done({ error: 'no-speech' });
        return done({ text, confidence: 1, alternatives: [], source: 'sarvam' });
      } catch (err) {
        console.warn('[sarvam-stt] failed:', err.message);
        return done({ error: 'sarvam-stt-failed' });
      }
    };

    noSpeechTimer = setTimeout(() => {
      if (!spoke && rec.state === 'recording') {
        aborted = false;
        chunks.length = 0;
        stopAndTranscribe();
      }
    }, 7500);

    maxDurationTimer = setTimeout(() => {
      if (rec.state === 'recording') stopAndTranscribe();
    }, 25000);

    rec.start(250);
    tick();
  });
}

function listenWithWebSpeech(speechLang, { onInterim, continuous = true, silenceMs = 1800 } = {}) {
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
          try { rec.stop(); } catch { /* ignore */ }
        }
      }, ms);
    };

    finishActive = () => {
      clearTimer();
      if (current === rec) {
        try { rec.stop(); } catch { /* ignore */ }
      }
    };
    cancelActive = () => {
      clearTimer();
      aborted = true;
      if (current === rec) {
        try { rec.abort(); } catch { /* ignore */ }
        current = null;
      }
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
        scheduleFinish(lastInterim ? silenceMs + 600 : silenceMs);
      }
    };

    rec.onerror = (e) => {
      errorCode = e.error;
    };

    rec.onend = () => {
      clearTimer();
      if (current === rec) current = null;
      finishActive = null;
      cancelActive = null;
      if (settled) return;
      settled = true;
      if (aborted) return resolve({ error: 'aborted' });

      const text = [...finalParts, finalParts.length ? '' : lastInterim]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (text) {
        resolve({ text, confidence: lastConfidence, alternatives: lastAlternatives, source: 'webspeech' });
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

/**
 * Listen for speech. Uses Sarvam STT when preferSarvam is enabled, falling back
 * to Web Speech API if Sarvam is unavailable or fails.
 */
export async function listen(speechLang, opts = {}) {
  const { preferSarvam = false, onLevel, ...rest } = opts;
  if (preferSarvam && mediaRecSupported) {
    const r = await listenWithSarvam(speechLang, {
      ...rest,
      onLevel,
      silenceMs: rest.continuous === false ? 900 : rest.silenceMs || 1800,
    });
    if (r.error !== 'sarvam-stt-failed') return r;
  }
  if (!SR) return { error: 'unsupported' };
  if (onLevel) startMeter(onLevel);
  const ws = await listenWithWebSpeech(speechLang, rest);
  stopMeter();
  return ws;
}

/** Gracefully finish listening and submit whatever was spoken so far. */
export function finishListening() {
  if (finishActive) finishActive();
}

/** Cancel listening immediately without submitting. */
export function stopListening() {
  if (cancelActive) {
    cancelActive();
    cancelActive = null;
  }
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }
  if (current) {
    aborted = true;
    try { current.abort(); } catch { /* ignore */ }
    current = null;
  }
}

function speakWithBrowser(text, speechLang) {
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
    setTimeout(finish, 1500 + text.length * 120);
    speechSynthesis.speak(u);
  });
}

/** Speak text via Sarvam TTS when enabled, falling back to browser speechSynthesis. */
export async function speak(text, speechLang, { preferSarvam = false } = {}) {
  if (!text) return false;
  stopSpeaking();

  if (preferSarvam) {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: speechLang }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.audioBase64) {
        return await new Promise((resolve) => {
          const audio = new Audio(`data:${json.mimeType || 'audio/mpeg'};base64,${json.audioBase64}`);
          currentAudio = audio;
          let done = false;
          const finish = (ok) => {
            if (currentAudio === audio) currentAudio = null;
            if (!done) {
              done = true;
              resolve(ok);
            }
          };
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);
          audio.play().catch(() => finish(false));
        });
      }
    } catch {
      // Fall back to browser speechSynthesis
    }
  }

  return speakWithBrowser(text, speechLang);
}

export function stopSpeaking() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      /* ignore */
    }
    currentAudio = null;
  }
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
    meter = null;
  }
}

export function stopMeter() {
  if (meter) {
    meter.stop();
    meter = null;
  }
}

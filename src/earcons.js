// Subtle Web Audio API earcons for hands-free Counter Mode (no external audio files).
let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqs, duration = 0.09, type = 'sine', gainVal = 0.08) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    let t = ctx.currentTime;
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(gainVal, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.01);
      t += duration * 0.85;
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export const chimeListen = () => playTone([520, 680], 0.07, 'sine', 0.06);
export const chimeSaved = () => playTone([587, 880], 0.09, 'triangle', 0.08);
export const chimeError = () => playTone([320, 240], 0.11, 'sine', 0.07);

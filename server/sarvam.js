// Sarvam AI REST client: Speech-to-Text (saaras:v4), Text-to-Speech (bulbul:v3),
// and Indian-language LLM Chat Completions (sarvam-105b).
try { process.loadEnvFile?.(); } catch { /* .env is optional */ }

const KEY = (process.env.SARVAM_API_KEY || '').trim();
export const sarvamEnabled = Boolean(KEY) && !/^your|placeholder|xxx/i.test(KEY);

const BASE_URL = 'https://api.sarvam.ai';
const STT_MODEL = process.env.SARVAM_STT_MODEL || 'saaras:v4';
const STT_MODE = process.env.SARVAM_STT_MODE || 'transcribe';
const TTS_MODEL = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
const TTS_SPEAKER = process.env.SARVAM_TTS_SPEAKER || 'priya';
const LLM_MODEL = process.env.SARVAM_LLM_MODEL || 'sarvam-105b';

const VALID_LANGS = new Set(['en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN']);

export async function sarvamStt(audioBuffer, mimeType = 'audio/webm', langCode = 'en-IN') {
  if (!sarvamEnabled) throw new Error('Sarvam API key not configured');
  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const ext = cleanMime.includes('mp4') ? 'mp4' : cleanMime.includes('wav') ? 'wav' : cleanMime.includes('ogg') ? 'ogg' : 'webm';

  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: cleanMime }), `speech.${ext}`);
  form.append('model', STT_MODEL);
  form.append('mode', STT_MODE);
  form.append('language_code', VALID_LANGS.has(langCode) ? langCode : 'unknown');

  const res = await fetch(`${BASE_URL}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': KEY },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || json.message || `Sarvam STT HTTP ${res.status}`);
  return {
    transcript: String(json.transcript || '').trim(),
    languageCode: json.language_code || langCode,
  };
}

export async function sarvamTts(text, langCode = 'en-IN') {
  if (!sarvamEnabled) throw new Error('Sarvam API key not configured');
  const cleanText = String(text || '').replace(/₹/g, ' rupees ').trim().slice(0, 2400);
  if (!cleanText) throw new Error('Empty TTS text');

  const res = await fetch(`${BASE_URL}/text-to-speech`, {
    method: 'POST',
    headers: {
      'api-subscription-key': KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: cleanText,
      target_language_code: VALID_LANGS.has(langCode) ? langCode : 'en-IN',
      model: TTS_MODEL,
      speaker: TTS_SPEAKER,
      output_audio_codec: 'mp3',
      speech_sample_rate: 22050,
      pace: 1.0,
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || json.message || `Sarvam TTS HTTP ${res.status}`);
  const audioBase64 = json.audios?.[0];
  if (!audioBase64) throw new Error('Sarvam TTS returned no audio');
  return { audioBase64, mimeType: 'audio/mpeg' };
}

export async function sarvamChatJson(systemPrompt, userPrompt, schema) {
  if (!sarvamEnabled) return null;
  const res = await fetch(`${BASE_URL}/v2/chat/completions`, {
    method: 'POST',
    headers: {
      'api-subscription-key': KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      temperature: 0,
      max_tokens: 1200,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'dukaan_command',
          strict: true,
          schema,
        },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error?.message || json.message || `Sarvam LLM HTTP ${res.status}`);
  const raw = json.choices?.[0]?.message?.content;
  if (!raw) return null;
  return JSON.parse(raw);
}

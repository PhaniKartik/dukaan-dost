// Wispr Flow Voice Interface API client (REST 16kHz 16-bit PCM WAV).
// Used as the primary Speech-to-Text engine when WISPR_API_KEY is set, with
// automatic fallback to browser Web Speech API when offline or unconfigured.
try { process.loadEnvFile?.(); } catch { /* .env is optional */ }

const KEY = (process.env.WISPR_API_KEY || '').trim();
export const wisprEnabled = Boolean(KEY) && !/^your|placeholder|xxx/i.test(KEY);

const API_URL = process.env.WISPR_API_URL || 'https://platform-api.wisprflow.ai/api/v1/dash/api';
const SUPPORTED_LANGS = new Set(['en', 'hi', 'te', 'ta', 'kn']);

function buildDictionaryContext(db) {
  if (!db) return [];
  const terms = new Set([
    'Dukaan Dost', 'udhaar', 'khata', 'jama', 'baaki', 'rupees', 'packets', 'bags', 'kg', 'litres',
  ]);
  for (const p of db.products || []) {
    if (p.name) terms.add(p.name);
    for (const a of p.aliases || []) {
      if (a && String(a).length >= 2) terms.add(String(a));
    }
  }
  for (const c of db.customers || []) {
    if (c.name) terms.add(c.name);
  }
  return [...terms].slice(0, 120);
}

export async function wisprStt(wavBuffer, langCode = 'en-IN', db = null) {
  if (!wisprEnabled) throw new Error('Wispr API key not configured');

  const base = String(langCode || 'en').split('-')[0].toLowerCase();
  const language = SUPPORTED_LANGS.has(base)
    ? (base === 'en' ? ['en'] : [base, 'en'])
    : ['en'];

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audio: wavBuffer.toString('base64'),
      language,
      context: {
        app: { name: 'Dukaan Dost', type: 'ai' },
        dictionary_context: buildDictionaryContext(db),
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error?.message || json.detail || json.message || `Wispr HTTP ${res.status}`);
  }

  return {
    text: String(json.text || '').trim(),
    detectedLanguage: json.detected_language || base,
    totalTime: json.total_time ?? null,
  };
}

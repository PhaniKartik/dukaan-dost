import { LANGS, S, UNIT_LABELS, YES, NO } from './strings.js';

export const money = (n) => Math.round(n).toLocaleString('en-IN');
export const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

export const store = {
  get: (k, d) => {
    try {
      const v = localStorage.getItem(`dd.${k}`);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set: (k, v) => localStorage.setItem(`dd.${k}`, JSON.stringify(v)),
};

export function createI18n(langCode) {
  const code = langCode || 'en';
  const tr = (k, vars = {}) =>
    ((S[code] && S[code][k]) || S.en[k] || k).replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '');
  const speechLang = LANGS.find((l) => l.code === code)?.speech || 'en-IN';
  const langLabel = LANGS.find((l) => l.code === code)?.label || 'EN';
  const pname = (p) => (p ? p.names?.[code] || p.name : '');
  const unitL = (u) => UNIT_LABELS[u]?.[code] || UNIT_LABELS[u]?.en || u;
  return { code, tr, speechLang, langLabel, pname, unitL };
}

export function classifyYesNo(text) {
  const toks = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  // Long utterances (e.g. "no I said Divya bought 5 biscuit packets...") are corrections, not bare yes/no.
  if (toks.length > 3) return null;
  const no = toks.some((t) => NO.includes(t));
  const yes = toks.some((t) => YES.includes(t));
  if (no) return 'no';
  if (yes) return 'yes';
  return null;
}

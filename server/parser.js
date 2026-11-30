// Rule-based parser: turns a spoken sentence (any of 5 Indian languages,
// code-mixed, native script or romanised) into a structured command.
// Works fully offline, needs no API key. The optional AI parser (ai.js)
// is only consulted when this parser cannot work out the command.
import {
  INTENT_WORDS, UNIT_WORDS, NUMBER_WORDS, MULTIPLIERS, CURRENCY_WORDS, STOPWORDS,
  HONORIFICS, POSTPOSITIONS, PREPOSITIONS, NAME_SUFFIXES, NOT_NAMES,
} from './lexicon.js';

const DIGIT_MAPS = [
  '०१२३४५६७८९', // Devanagari
  '౦౧౨౩౪౫౬౭౮౯', // Telugu
  '௦௧௨௩௪௫௬௭௮௯', // Tamil
  '೦೧೨೩೪೫೬೭೮೯', // Kannada
];

export function normalize(text) {
  let s = String(text || '').normalize('NFC').toLowerCase();
  for (const map of DIGIT_MAPS) {
    for (let d = 0; d < 10; d++) s = s.split(map[d]).join(String(d));
  }
  s = s
    .replace(/[‌‍]/g, '') // zero-width joiners
    .replace(/़/g, '') // Devanagari nukta (ख़ -> ख)
    .replace(/ँ/g, 'ं') // chandrabindu -> anusvara (हाँ -> हां)
    .replace(/(\d),(\d)/g, '$1$2') // 1,200 -> 1200
    .replace(/₹\s*/g, ' ₹ ')
    .replace(/(\d+(?:\.\d+)?)([^\d\s.])/gu, '$1 $2') // 20kg -> 20 kg
    .replace(/([^\d\s.])(\d)/gu, '$1 $2')
    .replace(/[^\p{L}\p{M}\p{N}₹.\s]/gu, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

const normWord = (w) => normalize(w);
const norm = (list) => list.map((w) => (w.endsWith('$') ? `${normWord(w.slice(0, -1))}$` : normWord(w))); // trailing $ = exact word
const stemMatch = (t, s) => (s.endsWith('$') ? t === s.slice(0, -1) : t.startsWith(s));
const W = Object.fromEntries(Object.entries(INTENT_WORDS).map(([k, v]) => [k, norm(v)]));
const UNITS = Object.fromEntries(Object.entries(UNIT_WORDS).map(([k, v]) => [k, norm(v)]));
const NUMS = Object.fromEntries(Object.entries(NUMBER_WORDS).map(([k, v]) => [normWord(k), v]));
const MULTS = Object.fromEntries(Object.entries(MULTIPLIERS).map(([k, v]) => [normWord(k), v]));
const CURRENCY = norm(CURRENCY_WORDS);
const STOP = new Set([...STOPWORDS].map(normWord));
const HON = new Set([...HONORIFICS].map(normWord));
const POSTP = new Set([...POSTPOSITIONS].map(normWord));
const PREP = new Set([...PREPOSITIONS].map(normWord));
const NOT_NAME = new Set([...NOT_NAMES].map(normWord));
const SUFFIXES = NAME_SUFFIXES.map(normWord);
// Endings allowed after a known customer's name ("Rameshji", "రమేష్కి"), so
// that "Rameshwar" is NOT taken to be Ramesh.
const NAME_TAILS = new Set([...SUFFIXES, 'ji', 'ko', 'ka', 'ki', 'ke', 'ne', 'se', 'ku', 'garu', 'gaaru', 'bhai', 'जी'].map(normWord));
const CREDIT_INTENTS = new Set(['credit_give', 'credit_payment', 'credit_check']);

const isNumeric = (t) => /^\d+(\.\d+)?$/.test(t);

function tokenHas(tokens, stems) {
  return tokens.some((t) => stems.some((s) => s && stemMatch(t, s)));
}
function phraseHas(text, phrases) {
  return phrases.some((p) => p.includes(' ') && ` ${text} `.includes(` ${p} `));
}
const has = (tokens, text, key) => tokenHas(tokens, W[key]) || phraseHas(text, W[key]);

function isKeyword(t) {
  if (STOP.has(t)) return true;
  if (CURRENCY.some((c) => t.startsWith(c))) return true;
  for (const list of Object.values(W)) if (list.some((s) => s && !s.includes(' ') && stemMatch(t, s))) return true;
  for (const list of Object.values(UNITS)) if (list.some((u) => t.startsWith(u))) return true;
  return false;
}

export function extractNumbers(tokens) {
  const digits = [];
  tokens.forEach((t, i) => {
    if (isNumeric(t)) {
      let v = parseFloat(t);
      const next = tokens[i + 1];
      if (next && MULTS[next]) v *= MULTS[next];
      digits.push({ value: v, index: i });
    }
  });
  // If the recogniser produced digits, trust them and ignore number words
  // (avoids "de do" being read as the number two).
  if (digits.length) return digits;
  const words = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (NUMS[t] !== undefined) {
      let v = NUMS[t];
      const next = tokens[i + 1];
      if (next && MULTS[next] && !MULTS[t]) { v *= MULTS[next]; i++; }
      words.push({ value: v, index: i });
    }
  }
  return words;
}

function detectUnit(tokens) {
  for (const [unit, words] of Object.entries(UNITS)) {
    if (tokens.some((t) => words.some((w) => t === w || (w.length > 2 && t.startsWith(w))))) return unit;
  }
  return null;
}

// Find the entity (product or customer) whose alias matches best.
// strict (customers): a longer word only matches if the extra part is a case
// ending, so "Rameshji" is Ramesh but "Rameshwar" is someone else.
export function matchEntity(tokens, text, entities, { strict = false } = {}) {
  const prefixOk = (t, a) => a.length >= 3 && t.startsWith(a)
    && (!strict || t.length - a.length <= 1 || NAME_TAILS.has(t.slice(a.length)));
  let best = null;
  for (const e of entities) {
    const aliases = [e.name, ...(e.aliases || []), ...Object.values(e.names || {})].filter(Boolean).map(normWord);
    for (const a of aliases) {
      let hit = false;
      if (a.includes(' ')) hit = ` ${text} `.includes(` ${a} `) || text.includes(a);
      else hit = tokens.some((t) => t === a || prefixOk(t, a));
      if (hit && (!best || a.length > best.len)) best = { entity: e, len: a.length };
    }
  }
  return best ? best.entity : null;
}

function leftoverWords(tokens, exclude) {
  return tokens.filter((t) => !isNumeric(t) && NUMS[t] === undefined && !MULTS[t] && !isKeyword(t) && !NOT_NAME.has(t) && !exclude.has(t));
}

// Title-case romanised names; leave native scripts untouched.
const pretty = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- names
const isUnitWord = (t) => Object.values(UNITS).some((ws) => ws.some((w) => t === w || (w.length > 3 && t.startsWith(w))));
const isExactKeyword = (t) => Object.values(W).some((list) => list.some((s) => s === t || s === `${t}$`));

/** Remove a Telugu/Tamil/Kannada case ending glued to a name ("రాజుకి" -> "రాజు"). */
export function stripSuffix(t) {
  for (const s of SUFFIXES) if (t.length > s.length + 1 && t.endsWith(s)) return t.slice(0, -s.length);
  return t;
}

/**
 * Could this word be (part of) a person's name? Deliberately does NOT reject
 * words that merely start like a keyword: "Kamala" starts like "kam" (low),
 * "Payal" like "pay", "Udhay" like "udh". The sentence around it decides.
 */
function nameable(t, digitsPresent) {
  return Boolean(t) && t.length >= 2 && /\p{L}/u.test(t) && !isNumeric(t)
    && !(NUMS[t] !== undefined && !digitsPresent) && !MULTS[t]
    && !STOP.has(t) && !POSTP.has(t) && !PREP.has(t) && !NOT_NAME.has(t) && !HON.has(t)
    && !CURRENCY.some((c) => t.startsWith(c)) && !isUnitWord(t) && !isExactKeyword(t);
}

// "Dalbir" only starts like "dal", but "chawalon" is still rice.
function isProductish(words, db) {
  const joined = words.join(' ');
  return db.products.some((p) => [p.name, ...(p.aliases || []), ...Object.values(p.names || {})]
    .filter(Boolean).map(normWord).some((a) => (a.includes(' ')
      ? ` ${joined} `.includes(` ${a} `)
      : words.some((t) => t === a || (a.length >= 3 && t.startsWith(a) && t.length - a.length <= 2)))));
}

// Where a name sits in a sentence, strongest signal first: before ne/ko/ka/से,
// after English to/from/by/for, a glued case ending, then the first word.
// Returns [start, end) token ranges; names can be up to 3 words ("Ravi Kumar").
function nameSpans(tokens) {
  const digits = tokens.some(isNumeric);
  const ok = (t) => nameable(t, digits);
  const plain = (t) => ok(t) && !isKeyword(t);
  const spans = [];
  tokens.forEach((t, i) => {
    if (POSTP.has(t) && i > 0 && ok(tokens[i - 1])) {
      let s = i - 1;
      while (s > 0 && i - s < 3 && plain(tokens[s - 1])) s--;
      spans.push([s, i]);
    }
    if (PREP.has(t) && i + 1 < tokens.length && ok(tokens[i + 1])) {
      let e = i + 2;
      while (e < tokens.length && e - i <= 3 && plain(tokens[e])) e++;
      spans.push([i + 1, e]);
    }
  });
  tokens.forEach((t, i) => { const b = stripSuffix(t); if (b !== t && ok(b)) spans.push([i, i + 1]); });
  if (tokens.length && ok(tokens[0])) spans.push([0, 1]);
  return spans;
}

const tokenize = (raw) => { const s = normalize(raw); return s ? s.split(' ').filter((t) => !HON.has(t)) : []; };

/**
 * Parse a sentence into { intent, productId, productName, quantity, unit,
 * customerId, customerName, amount, confidence }.
 * intent: add_stock | sell_stock | check_stock | set_stock | restock |
 *         low_stock | credit_give | credit_payment | credit_check | unknown
 */
export function parseCommand(rawText, db) {
  const tokens = tokenize(rawText);
  const base = analyse(tokens, rawText, db);
  if (base.customerId) return base;
  // A new customer's name may look like a keyword or a product ("Kamala",
  // "Payal", "Dalbir"). Take the word(s) from where a name sits, and accept
  // them if the rest of the sentence is still a khata command without them.
  for (const [s, e] of nameSpans(tokens)) {
    const name = tokens.slice(s, e).map(stripSuffix);
    if (isProductish(name, db)) continue;
    const r = analyse([...tokens.slice(0, s), ...tokens.slice(e)], rawText, db);
    if (!CREDIT_INTENTS.has(r.intent)) continue;
    if (r.customerId) return r;
    return { ...r, productId: null, productName: null, customerName: pretty(name.join(' ')) };
  }
  return base;
}

/** Read a bare answer to "Which customer?" as an existing customer or a new name. */
export function parseName(rawText, db) {
  const tokens = tokenize(rawText);
  const customer = matchEntity(tokens, tokens.join(' '), db.customers, { strict: true });
  if (customer) return { customerId: customer.id };
  const digits = tokens.some(isNumeric);
  const words = tokens.map(stripSuffix).filter((t) => nameable(t, digits));
  return words.length ? { customerName: pretty(words.slice(0, 3).join(' ')) } : null;
}

function analyse(tokens, rawText, db) {
  const text = tokens.join(' ');
  const numbers = extractNumbers(tokens);
  const quantity = numbers.length ? numbers[0].value : null;
  const unit = detectUnit(tokens);
  const product = matchEntity(tokens, text, db.products);
  const customer = matchEntity(tokens, text, db.customers, { strict: true });

  const f = {
    add: has(tokens, text, 'add') || phraseHas(text, W.addPhrases),
    sell: has(tokens, text, 'sell'),
    check: has(tokens, text, 'check'),
    order: has(tokens, text, 'order'),
    low: has(tokens, text, 'low'),
    set: has(tokens, text, 'set'),
    stock: has(tokens, text, 'stock'),
    credit: has(tokens, text, 'credit'),
    pay: has(tokens, text, 'pay'),
    gave: has(tokens, text, 'gave'),
    due: has(tokens, text, 'due'),
  };
  const out = {
    intent: 'unknown', text: rawText, quantity, unit,
    productId: product?.id ?? null, productName: null,
    customerId: customer?.id ?? null, customerName: null,
    amount: null, confidence: 0.9, source: 'rules',
  };

  // Words that are not keywords/numbers/known names: candidate new product or customer name.
  const known = new Set();
  for (const e of [product, customer].filter(Boolean)) {
    [e.name, ...(e.aliases || []), ...Object.values(e.names || {})].forEach((a) => normWord(a).split(' ').forEach((p) => known.add(p)));
  }
  const rest = leftoverWords(tokens, new Set());
  const restUnknown = rest.filter((t) => ![...known].some((k) => k.length >= 3 && t.startsWith(k)) && !known.has(t));

  // ---------- Credit ledger (khata) ----------
  const creditish = f.credit || f.pay || f.due || (customer && (f.gave || numbers.length > 0) && !product);
  if (creditish && !(product && (f.add || f.sell) && !f.credit && !f.pay)) {
    const amount = quantity;
    const cust = customer || null;
    const newName = !cust && restUnknown.length ? pretty(stripSuffix(restUnknown[0])) : null;
    out.customerName = newName;
    out.amount = amount;
    if (f.pay || (f.gave && !f.credit && cust)) out.intent = 'credit_payment';
    else if (f.credit && amount) out.intent = 'credit_give';
    else if (f.due || f.check || f.credit) out.intent = 'credit_check';
    else if (cust && amount) { out.intent = 'credit_give'; out.confidence = 0.6; }
    if (out.intent !== 'unknown') return out;
  }

  // ---------- Inventory ----------
  if (!product && restUnknown.length) out.productName = pretty(restUnknown.slice(0, 3).join(' '));

  if (f.order) out.intent = (product || out.productName) ? 'restock' : 'low_stock';
  else if (f.sell) out.intent = 'sell_stock';
  else if (f.add) out.intent = 'add_stock';
  else if (f.check && !numbers.length) out.intent = 'check_stock';
  else if ((f.set || f.stock) && numbers.length) out.intent = 'set_stock';
  else if (f.low && !numbers.length) out.intent = 'low_stock';
  else if (f.check || f.stock) out.intent = product ? 'check_stock' : 'low_stock';
  else if (product && numbers.length) { out.intent = 'unknown'; out.confidence = 0.5; } // ask: added or sold?
  else if (product) { out.intent = 'check_stock'; out.implicit = true; } // just a product name

  if (out.intent === 'unknown' && !product && !numbers.length) out.confidence = 0.2;
  return out;
}

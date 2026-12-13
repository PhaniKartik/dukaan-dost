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
const PAYABLE_INTENTS = new Set(['payable_give', 'payable_payment', 'payable_check']);
const FIRST_PERSON = new Set(['i', 'we', 'maine', 'main', 'mai', 'humne', 'hum', 'मैंने', 'मैने', 'हमने', 'నేను', 'நான்', 'ನಾನು'].map(normWord));
const PAYABLE_PHRASES = [
  'need to pay', 'have to pay', 'got to pay', 'need to give', 'have to give', 'i owe', 'we owe',
  'dena hai', 'dene hain', 'dene hai', 'chukana hai', 'देना है', 'देने हैं', 'चुकाना है',
  'ఇవ్వాలి', 'கொடுக்க வேண்டும்', 'ಕೊಡಬೇಕು',
].map(normWord);
const TOOK_WORDS = new Set([
  'took', 'take', 'taken', 'liya', 'liye',
  'teeskunnadu', 'teeskundi', 'teesukunnadu', 'teesukundi', 'tisukunnadu', 'tisukundi', 'teeskunnaru',
  'लिया', 'लिए', 'తీసుకున్నాడు', 'తీసుకుంది', 'తీసుకున్నారు', 'తీసుకున్నది',
  'வாங்கினார்', 'வாங்கினாள்', 'வாங்கினான்', 'ತೆಗೆದುಕೊಂಡರು', 'ತೆಗೆದುಕೊಂಡ', 'ತೆಗೆದುಕೊಂಡಳು',
].map(normWord));
const BOUGHT_STEMS = ['bought', 'purchas', 'kharid', 'konna', 'vaangin'].map(normWord);
const CREDIT_MISHEAR = new Set(['ohms', 'ohm', 'olds', 'owed', 'own', 'owns', 'os', 'oz']);
const ADDITIVE_WORDS = new Set(['another', 'more', 'extra', 'additional', 'plus', 'aur', 'और', 'ఇంకా', 'మరింత', 'மேலும்', 'ಇನ್ನೂ'].map(normWord));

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
function extractSupplierName(tokens, digitsPresent, db) {
  const plain = (t) => nameable(t, digitsPresent) && !FIRST_PERSON.has(t);
  for (let i = 0; i < tokens.length; i++) {
    if ((tokens[i] === 'from' || tokens[i] === 'to' || tokens[i] === 'for') && i + 1 < tokens.length && plain(tokens[i + 1])) {
      let e = i + 2;
      while (e < tokens.length && e - i <= 4 && plain(tokens[e]) && !isKeyword(tokens[e])) e++;
      const phrase = tokens.slice(i + 1, e);
      if (!isProductish(phrase, db)) return pretty(phrase.join(' '));
    }
    if ((tokens[i] === 'se' || tokens[i] === 'से') && i > 0 && plain(tokens[i - 1])) {
      let s = i - 1;
      while (s > 0 && i - s < 3 && plain(tokens[s - 1]) && !isKeyword(tokens[s - 1])) s--;
      const phrase = tokens.slice(s, i);
      if (!isProductish(phrase, db)) return pretty(phrase.join(' '));
    }
  }
  return null;
}

export function parseCommand(rawText, db) {
  const tokens = tokenize(rawText);
  const base = analyse(tokens, rawText, db);
  if (base.customerId || base.supplierId || base.supplierName || PAYABLE_INTENTS.has(base.intent)) return base;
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
  const supplier = matchEntity(tokens, text, db.suppliers || [], { strict: true });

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
    undo: has(tokens, text, 'undo') || phraseHas(text, W.undo),
  };
  const out = {
    intent: 'unknown', text: rawText, quantity, unit,
    productId: product?.id ?? null, productName: null,
    customerId: customer?.id ?? null, customerName: null,
    supplierId: supplier?.id ?? null, supplierName: null,
    amount: null, confidence: 0.9, source: 'rules',
  };

  if (f.undo && !numbers.length && !product && !customer && !supplier) {
    out.intent = 'undo';
    return out;
  }

  // Explicit prohibition ("do not add 10 bags of rice", "don't sell...") must never trigger a write or follow-up.
  if (/^(do\s+not|don\s*'?\s*t)\b/i.test(String(rawText || '').trim())) {
    out.confidence = 0.2;
    return out;
  }

  // Words that are not keywords/numbers/known names: candidate new product or customer name.
  const known = new Set();
  for (const e of [product, customer, supplier].filter(Boolean)) {
    [e.name, ...(e.aliases || []), ...Object.values(e.names || {})].forEach((a) => normWord(a).split(' ').forEach((p) => known.add(p)));
  }
  const rest = leftoverWords(tokens, new Set());
  const restUnknown = rest.filter((t) => ![...known].some((k) => k.length >= 3 && t.startsWith(k)) && !known.has(t));
  out.unknownCount = restUnknown.length;

  const digitsPresent = numbers.length > 0;
  const hasFirstPerson = tokens.some((t, i) => FIRST_PERSON.has(t) && tokens[i + 1] !== 'said' && tokens[i + 1] !== 'told');
  const hasTook = tokens.some((t) => TOOK_WORDS.has(t));
  const hasBought = tokenHas(tokens, BOUGHT_STEMS);
  const hasAdditive = tokens.some((t) => ADDITIVE_WORDS.has(t));
  const hasPayablePhrase = phraseHas(text, PAYABLE_PHRASES);
  const hasFromCue = tokens.includes('from') || tokens.includes('se') || tokens.includes('से');
  const supplierFromCue = !supplier && (hasFromCue || hasPayablePhrase)
    ? extractSupplierName(tokens, digitsPresent, db)
    : null;
  const supplierTarget = supplier || supplierFromCue;

  // ---------- Supplier purchase (shopkeeper took/bought goods from supplier) ----------
  if (product && numbers.length && hasFirstPerson && (hasTook || hasBought || f.add) && (supplierTarget || hasFromCue)) {
    out.intent = 'add_stock';
    if (supplier) out.supplierId = supplier.id;
    else if (supplierFromCue) out.supplierName = supplierFromCue;
    return out;
  }

  // ---------- Supplier payables (shopkeeper owes / pays a supplier) ----------
  if ((hasPayablePhrase || (supplier && (f.pay || f.due || f.check || f.gave || f.add || hasAdditive || numbers.length > 0)) || (hasFirstPerson && f.pay && !customer && !product))
    && !(product && (f.add || f.sell) && !hasPayablePhrase)) {
    if (supplier) out.supplierId = supplier.id;
    else if (supplierFromCue) out.supplierName = supplierFromCue;
    else if (!hasPayablePhrase && restUnknown.length) out.supplierName = pretty(restUnknown.slice(0, 2).map(stripSuffix).join(' '));
    if ((hasPayablePhrase || (supplier && (hasAdditive || f.add || f.due) && !f.pay)) && quantity) {
      out.intent = 'payable_give';
      out.amount = quantity;
      return out;
    }
    if (supplier && (f.pay || f.gave) && quantity) {
      out.intent = 'payable_payment';
      out.amount = quantity;
      return out;
    }
    if (hasFirstPerson && f.pay && quantity && (supplier || supplierFromCue || tokens.includes('them'))) {
      out.intent = 'payable_payment';
      out.amount = quantity;
      return out;
    }
    if (supplier && (f.due || f.check)) {
      out.intent = 'payable_check';
      return out;
    }
    if (supplier && quantity) {
      out.intent = 'payable_give';
      out.amount = quantity;
      out.confidence = 0.65;
      return out;
    }
    if (hasPayablePhrase && !quantity) {
      out.intent = 'payable_give';
      return out;
    }
  }

  // ---------- Credit ledger (khata) ----------
  const hasCurrency = tokens.some((t) => CURRENCY.some((c) => t === c || (c.length > 1 && t.startsWith(c))));
  const hasCreditMishear = hasCurrency && tokens.some((t) => CREDIT_MISHEAR.has(t));
  const creditish = f.credit || f.pay || f.due || ((hasCurrency || hasAdditive) && !product && (!f.add || customer) && !f.sell && !f.order && !f.set) || (customer && (f.gave || f.add || hasAdditive || numbers.length > 0) && !product);
  if (creditish && !(product && (f.add || f.sell) && !f.credit && !f.pay)) {
    const amount = quantity;
    const cust = customer || null;
    const custRest = hasCurrency ? restUnknown.filter((w) => !CREDIT_MISHEAR.has(w)) : restUnknown;
    const newName = !cust && custRest.length ? pretty(stripSuffix(custRest[0])) : null;
    out.customerName = newName;
    out.amount = amount;
    if (f.pay || (f.gave && !f.credit && cust)) out.intent = 'credit_payment';
    else if ((f.credit || ((f.due || hasCreditMishear || hasAdditive || f.add) && !f.check) || (hasCurrency && (cust || newName) && !f.check)) && amount) out.intent = 'credit_give';
    else if (hasCurrency && !f.check && amount) { out.intent = 'unknown'; out.confidence = 0.5; return out; } // ask: credit or payment?
    else if (f.due || f.check || f.credit) out.intent = 'credit_check';
    else if (cust && amount) { out.intent = 'credit_give'; out.confidence = 0.6; }
    if (out.intent !== 'unknown') return out;
  }

  // ---------- Inventory ----------
  if (!product && restUnknown.length) out.productName = pretty(restUnknown.slice(0, 3).join(' '));

  const candidateName = !customer && !(hasFirstPerson && hasFromCue) && restUnknown.length && nameable(restUnknown[0], digitsPresent)
    ? pretty(stripSuffix(restUnknown[0]))
    : null;
  const saleWithPerson = Boolean(product && numbers.length && (customer || (candidateName && (hasTook || hasBought || f.sell))));

  if (f.order) out.intent = (product || out.productName) ? 'restock' : 'low_stock';
  else if (f.sell || ((hasTook || hasBought) && saleWithPerson)) {
    out.intent = 'sell_stock';
    if (customer) out.customerId = customer.id;
    else if (candidateName) out.customerName = candidateName;
  }
  else if (f.add) out.intent = 'add_stock';
  else if (f.check && !numbers.length) out.intent = 'check_stock';
  else if ((f.set || f.stock) && numbers.length) out.intent = 'set_stock';
  else if (f.low && !numbers.length) out.intent = 'low_stock';
  else if (f.check || f.stock) out.intent = product ? 'check_stock' : 'low_stock';
  else if (product && numbers.length) { out.intent = 'unknown'; out.confidence = 0.5; } // ask: added or sold?
  else if (product) { out.intent = 'check_stock'; out.implicit = true; } // just a product name

  if (out.intent === 'unknown' && !product && !numbers.length) out.confidence = 0.2;
  else if (out.intent !== 'unknown' && restUnknown.length > 0 && !out.customerName && !out.productName) {
    // Unexpected leftover words in a known-entity command (e.g. "why didn't you add 5 biscuits")
    out.confidence = 0.55;
  }
  return out;
}

// ------------------------------------------------------------------ compound & self-corrections
const FILLER_PREFIX = '(?:(?:oh|um|uh|ah|er|arey|अरे)\\s+)*';
const REPAIR_WORDS = '(?:wait\\s+no|no\\s+wait|no\\s+no|sorry|actually|i\\s+mean|nahi\\s+nahi|nahi|matlab|galat|नहीं|सॉरी|मतलब|కాదు|సారీ)';
const REPAIR_RE = new RegExp(`[\\s,]*${FILLER_PREFIX}(?:\\b${REPAIR_WORDS}\\b|नहीं|सॉरी|मतलब|కాదు|సారీ)[\\s,]*`, 'iu');
const REPAIR_TEST_RE = new RegExp(`(?:\\b${REPAIR_WORDS}\\b|नहीं|सॉरी|मतलब|కాదు|సారీ)`, 'iu');
const CLAUSE_SPLIT_RE = /\s*(?:,(?!\d)|;|—|\s+(?:and|aur|plus|or|మరియు|ఇంకా|மற்றும்|ಮತ್ತು|और|तथा)\s+)\s*/iu;
const STOCK_WRITE_INTENTS = new Set(['add_stock', 'sell_stock', 'restock', 'set_stock']);

export function hasCompoundOrRepairCue(rawText) {
  let s = String(rawText || '').trim();
  // A leading spoken filler is not a compound utterance or repair.  Remove it
  // (including an immediately following comma) before checking clause cues.
  s = s.replace(/^(?:(?:um+|uh+|hmm|oh)[\s,.-]+)+/iu, '').trim();
  return REPAIR_TEST_RE.test(s) || CLAUSE_SPLIT_RE.test(s);
}

function resolveRepairSegment(segmentText, db) {
  const parts = String(segmentText || '').split(REPAIR_RE).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) {
    return { parse: parseCommand(segmentText, db), corrections: [] };
  }

  let acc = parseCommand(parts[0], db);
  const corrections = [];

  for (let i = 1; i < parts.length; i++) {
    let next = parseCommand(parts[i], db);
    // Bare customer name on the right side ("... sorry Suresh")
    if (next.intent === 'unknown' && !next.productId && !next.customerId && next.quantity == null) {
      const who = parseName(parts[i], db);
      if (who) next = { ...next, ...who };
    }

    const merged = { ...acc, text: segmentText };
    const isCredit = ['credit_give', 'credit_payment', 'credit_check'].includes(next.intent)
      || ['credit_give', 'credit_payment', 'credit_check'].includes(acc.intent);

    // Track human-readable correction notes
    if (next.productId && acc.productId && next.productId !== acc.productId) {
      const oldP = db.products.find((p) => p.id === acc.productId)?.name || acc.productId;
      const newP = db.products.find((p) => p.id === next.productId)?.name || next.productId;
      corrections.push(`${oldP} → ${newP}`);
      merged.productId = next.productId;
      merged.productName = null;
    } else if (next.productId && !acc.productId) {
      merged.productId = next.productId;
      merged.productName = null;
    } else if (next.productName && !next.productId) {
      merged.productName = next.productName;
    }

    if (next.customerId && acc.customerId && next.customerId !== acc.customerId) {
      const oldC = db.customers.find((c) => c.id === acc.customerId)?.name || acc.customerId;
      const newC = db.customers.find((c) => c.id === next.customerId)?.name || next.customerId;
      corrections.push(`${oldC} → ${newC}`);
      merged.customerId = next.customerId;
      merged.customerName = null;
    } else if (next.customerName && (acc.customerId || acc.customerName)) {
      const oldC = acc.customerId ? (db.customers.find((c) => c.id === acc.customerId)?.name || acc.customerId) : acc.customerName;
      if (oldC !== next.customerName) corrections.push(`${oldC} → ${next.customerName}`);
      merged.customerId = null;
      merged.customerName = next.customerName;
    } else if (next.customerId && !acc.customerId) {
      merged.customerId = next.customerId;
      merged.customerName = null;
    }

    if (isCredit) {
      const nextAmt = next.amount ?? next.quantity;
      const prevAmt = acc.amount ?? acc.quantity;
      if (nextAmt != null && prevAmt != null && nextAmt !== prevAmt) {
        corrections.push(`₹${prevAmt} → ₹${nextAmt}`);
      }
      if (nextAmt != null) merged.amount = nextAmt;
    } else {
      if (next.quantity != null && acc.quantity != null && next.quantity !== acc.quantity) {
        corrections.push(`${acc.quantity} → ${next.quantity}`);
      }
      if (next.quantity != null) merged.quantity = next.quantity;
    }

    if (next.unit) merged.unit = next.unit;
    if (next.intent !== 'unknown' && !next.implicit) merged.intent = next.intent;
    acc = merged;
  }

  return { parse: acc, corrections };
}

/**
 * Offline parser for multi-item / compound sentences and mid-sentence repairs.
 * Returns { actions: Parse[], corrections: string[] } or null if single-command suffices.
 */
export function parseBatchOffline(rawText, db) {
  const hasRepair = REPAIR_TEST_RE.test(rawText);
  // Keep thousands separators intact (10,000 -> 10000) and repair markers glued with spaces before splitting clauses.
  const prepared = String(rawText || '')
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(
      new RegExp(`[,\\s]*${FILLER_PREFIX}(${REPAIR_WORDS})[,\\s]*`, 'giu'),
      ' $1 '
    );
  const rawClauses = prepared.split(CLAUSE_SPLIT_RE).map((s) => s.trim()).filter(Boolean);

  if (rawClauses.length <= 1) {
    if (!hasRepair) return null;
    const { parse, corrections } = resolveRepairSegment(prepared, db);
    if (!corrections.length && parse.intent === 'unknown') return null;
    return { actions: [parse], corrections };
  }

  const resolved = rawClauses.map((c) => resolveRepairSegment(c, db));
  const actions = resolved.map((r) => r.parse);
  const corrections = resolved.flatMap((r) => r.corrections);

  // Propagate shared stock verb (e.g., "20 rice bags, 10 kg sugar came in" or "Sold 2 oil and 5 biscuits")
  const explicitStockIntent =
    actions.find((a) => STOCK_WRITE_INTENTS.has(a.intent) && !a.implicit)?.intent || null;

  for (const a of actions) {
    if ((a.intent === 'unknown' || a.implicit) && (a.productId || a.productName) && a.quantity != null && explicitStockIntent) {
      a.intent = explicitStockIntent;
      a.implicit = false;
      a.confidence = 0.85;
    }
  }

  // Propagate customer and supplier across compound clauses
  let activeCustomer = null;
  let activeSupplier = null;
  for (const a of actions) {
    if (a.customerId || a.customerName) {
      activeCustomer = { customerId: a.customerId || null, customerName: a.customerName || null };
    } else if (activeCustomer && (CREDIT_INTENTS.has(a.intent) || a.intent === 'sell_stock')) {
      a.customerId = activeCustomer.customerId;
      a.customerName = activeCustomer.customerName;
    }
    if (a.supplierId || a.supplierName) {
      activeSupplier = { supplierId: a.supplierId || null, supplierName: a.supplierName || null };
    } else if (activeSupplier && (PAYABLE_INTENTS.has(a.intent) || a.intent === 'add_stock')) {
      a.supplierId = activeSupplier.supplierId;
      a.supplierName = activeSupplier.supplierName;
    }
  }

  const valid = actions.filter(
    (a) => a.intent !== 'unknown' || a.productId || a.customerId || a.customerName || a.supplierId || a.supplierName
  );
  if (valid.length < 2) {
    if (hasRepair && actions.length) {
      const { parse, corrections: wholeCorr } = resolveRepairSegment(prepared, db);
      if (parse.intent !== 'unknown') return { actions: [parse], corrections: wholeCorr };
    }
    return null;
  }

  return { actions: valid, corrections };
}

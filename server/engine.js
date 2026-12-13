// Turns a parsed command into a reply: an answer, a follow-up question,
// a confirmation card, or an error. Writes happen only in applyAction(),
// after the shopkeeper confirms, so unclear speech never changes stock.
import { parseCommand, parseName, parseBatchOffline, hasCompoundOrRepairCue } from './parser.js';
import { t, unitLabel, localName } from './i18n.js';
import { save } from './store.js';

const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));
const money = (n) => Math.round(n).toLocaleString('en-IN');

export const isLow = (p) => p.qty <= p.threshold;
export const suggestQty = (p) => Math.max(p.threshold * 2 - p.qty, p.threshold);

function mergeContext(parse, ctx, db) {
  if (!ctx) return parse;
  const fresh = parse.intent !== 'unknown' && !parse.implicit && (parse.productId || parse.customerId || parse.supplierId) && ctx.ask !== 'intent';
  if (fresh) return parse; // the user started a brand-new command
  const merged = { ...parse };
  for (const k of ['productId', 'productName', 'quantity', 'unit', 'customerId', 'customerName', 'supplierId', 'supplierName', 'amount']) {
    if (merged[k] === null || merged[k] === undefined) merged[k] = ctx[k] ?? null;
  }
  // A bare number answers whichever amount/quantity was asked for.
  if (ctx.ask === 'amount' && parse.amount == null && parse.quantity != null) merged.amount = parse.quantity;
  if (ctx.ask === 'quantity' && parse.quantity == null && parse.amount != null) merged.quantity = parse.amount;
  const keepCtxIntent = parse.intent === 'unknown' || parse.implicit
    || (ctx.ask === 'customer' && parse.intent === 'credit_check')
    || (ctx.ask === 'supplier' && parse.intent === 'payable_check');
  if (keepCtxIntent && ctx.intent) merged.intent = ctx.intent;
  if (ctx.ask === 'customer' && !parse.customerId) {
    // We asked for a name, so read the answer as one ("Kamala", "Ravi Kumar"),
    // even if it happens to look like a keyword or a product.
    const who = parseName(parse.text, db);
    merged.customerId = who?.customerId ?? null;
    merged.customerName = who?.customerName ?? null;
    merged.productId = null;
    merged.productName = null;
    if (ctx.intent) merged.intent = ctx.intent;
  }
  if (ctx.ask === 'supplier' && !parse.supplierId) {
    const who = parseName(parse.text, { ...db, customers: db.suppliers || [] });
    merged.supplierId = who?.customerId ?? null;
    merged.supplierName = who?.customerName ?? null;
    merged.productId = null;
    merged.productName = null;
    if (ctx.intent) merged.intent = ctx.intent;
  }
  return merged;
}

const ask = (message, context, choices) => ({ kind: 'ask', message, context, choices });
const err = (message) => ({ kind: 'error', message });

function describeAction(action, db, lang) {
  const p = db.products.find((x) => x.id === action.productId);
  const c = db.customers.find((x) => x.id === action.customerId);
  const s = (db.suppliers || []).find((x) => x.id === action.supplierId);
  const pName = p ? localName(p, lang) : action.name || action.productId || '';
  const uLabel = p ? unitLabel(p.unit, lang) : unitLabel(action.unit || 'piece', lang);
  const cName = c ? c.name : action.customerName || '';
  const sName = s ? s.name : action.supplierName || '';
  switch (action.type) {
    case 'stock_add': return `${pName} +${fmt(action.qty)} ${uLabel}${sName ? ` (${sName})` : ''}`;
    case 'stock_sell': return `${pName} −${fmt(action.qty)} ${uLabel}${cName ? ` (${cName})` : ''}`;
    case 'stock_set': return `${pName} = ${fmt(action.qty)} ${uLabel}`;
    case 'product_create': return `+ ${pName} (${fmt(action.qty)} ${uLabel})`;
    case 'restock': return `🛒 ${pName} +${fmt(action.qty)} ${uLabel}`;
    case 'credit_give': return `${cName} +₹${money(action.amount)}`;
    case 'credit_pay': return `${cName} −₹${money(action.amount)}`;
    case 'payable_give': return `${sName} +₹${money(action.amount)} payable`;
    case 'payable_pay': return `${sName} −₹${money(action.amount)} paid`;
    default: return action.type;
  }
}

function normalizeAiResult(ai, text) {
  if (!ai) return null;
  if (Array.isArray(ai.actions)) {
    const valid = ai.actions.filter((a) => a && a.intent !== 'unknown');
    if (!valid.length) return null;
    return { actions: valid, corrections: ai.corrections || [], provider: ai.provider || 'ai' };
  }
  if (ai.intent && ai.intent !== 'unknown') {
    return { actions: [{ ...ai, text }], corrections: [], provider: ai.provider || 'ai' };
  }
  return null;
}

function resolveBatch(parses, db, lang, corrections = []) {
  if (parses.length === 1) {
    const res = resolve(parses[0], db, lang);
    if (corrections.length) {
      res.corrections = corrections;
      if (res.kind === 'confirm') res.risky = true;
    }
    res.parse = parses[0];
    return res;
  }

  const actions = [];
  const warnings = [];
  const summary = [];
  let risky = corrections.length > 0;
  let view = null;
  let highlight = null;

  // Carry customer/supplier context across items in the same batch (e.g. sell_stock -> credit_give, add_stock -> payable_give)
  let activeCust = null;
  let activeSupp = null;
  const linkedParses = parses.map((p) => {
    let next = p;
    if (next.customerId || next.customerName) {
      activeCust = { customerId: next.customerId || null, customerName: next.customerName || null };
    } else if (activeCust && ['credit_give', 'credit_payment', 'credit_check', 'sell_stock'].includes(next.intent)) {
      next = { ...next, ...activeCust };
    }
    if (next.supplierId || next.supplierName) {
      activeSupp = { supplierId: next.supplierId || null, supplierName: next.supplierName || null };
    } else if (activeSupp && ['payable_give', 'payable_payment', 'payable_check', 'add_stock'].includes(next.intent)) {
      next = { ...next, ...activeSupp };
    }
    return next;
  });

  // Track cumulative stock/credit/payable changes across items in the same batch
  const simQty = new Map(db.products.map((p) => [p.id, p.qty]));
  const simBal = new Map(db.customers.map((c) => [c.id, c.balance]));
  const simPayable = new Map((db.suppliers || []).map((s) => [s.id, s.balance]));

  for (const p of linkedParses) {
    const r = resolve(p, db, lang);
    if (r.kind === 'error') return r;
    if (r.kind === 'ask') return r;
    if (r.kind !== 'confirm' || !r.action) return r;

    const a = r.action;
    if (a.type === 'stock_sell' && a.productId) {
      const avail = simQty.get(a.productId) ?? 0;
      if (a.qty > avail) {
        const prod = db.products.find((x) => x.id === a.productId);
        return err(t(lang, 'not_enough', {
          product: localName(prod, lang),
          qty: fmt(avail),
          unit: unitLabel(prod.unit, lang),
          req: fmt(a.qty),
        }));
      }
      simQty.set(a.productId, avail - a.qty);
    } else if (a.type === 'stock_add' && a.productId) {
      simQty.set(a.productId, (simQty.get(a.productId) ?? 0) + a.qty);
    } else if (a.type === 'credit_pay' && a.customerId) {
      const due = simBal.get(a.customerId) ?? 0;
      if (a.amount > due) {
        const cust = db.customers.find((x) => x.id === a.customerId);
        return err(t(lang, 'overpay', { customer: cust.name, balance: money(due) }));
      }
      simBal.set(a.customerId, due - a.amount);
    } else if (a.type === 'credit_give' && a.customerId) {
      simBal.set(a.customerId, (simBal.get(a.customerId) ?? 0) + a.amount);
    } else if (a.type === 'payable_pay' && a.supplierId) {
      const due = simPayable.get(a.supplierId) ?? 0;
      if (a.amount > due) {
        const supp = (db.suppliers || []).find((x) => x.id === a.supplierId);
        return err(t(lang, 'overpay_supplier', { supplier: supp.name, balance: money(due) }));
      }
      simPayable.set(a.supplierId, due - a.amount);
    } else if (a.type === 'payable_give' && a.supplierId) {
      simPayable.set(a.supplierId, (simPayable.get(a.supplierId) ?? 0) + a.amount);
    }

    actions.push(a);
    summary.push(describeAction(a, db, lang));
    if (r.warning) warnings.push(r.warning);
    if (r.risky) risky = true;
    if (r.view) view = r.view;
    if (!highlight && r.highlight) highlight = r.highlight;
  }

  return {
    kind: 'confirm',
    message: t(lang, 'confirm_batch', { count: actions.length, items: summary.join(', ') }),
    warning: warnings.length ? warnings.join(' ') : null,
    risky,
    view,
    highlight,
    actions,
    action: actions[0],
    batchSummary: summary,
    corrections,
    parse: parses[0],
  };
}

export async function handleCommand(input, db, { aiParse, aiFirst = false } = {}) {
  const t0 = performance.now();
  const lang = input.lang || 'en';
  const withMeta = (res, engine, provider = null, mode = 'offline') => {
    res.meta = { engine, provider, mode, ms: Math.max(1, Math.round(performance.now() - t0)) };
    return res;
  };

  if (input.structured) {
    const parse = { quantity: null, unit: null, productId: null, productName: null, customerId: null, customerName: null, amount: null, ...input.structured, source: 'manual', confidence: 1 };
    const res = resolve(parse, db, lang);
    res.parse = parse;
    return withMeta(res, 'manual', null, 'manual');
  }

  const candidates = [input.text, ...(input.alternatives || [])].filter((s) => s && s.trim());
  const isCompoundOrRepair = !input.context && hasCompoundOrRepairCue(input.text);
  let offlineBatch = isCompoundOrRepair ? parseBatchOffline(input.text, db) : null;

  let parse = null;
  for (const c of candidates) {
    const p = mergeContext(parseCommand(c, db), input.context, db);
    if (!parse) parse = p;
    if (p.intent !== 'unknown') { parse = p; break; }
  }

  // Explicit prohibitions must never execute, ask a follow-up, or fall through to AI.
  if (/^(?:do\s+not|don\s*'\s*t)\b/i.test(String(input.text || '').trim())) {
    return withMeta(err(t(lang, 'not_understood')), 'rules', null, 'offline');
  }

  // AI-first mode: use Sarvam / Gemini as the primary NLU engine for natural speech,
  // keeping the offline rule parser as the instant zero-downtime backup.
  if (aiFirst && aiParse && !input.context && parse?.intent !== 'undo') {
    try {
      const ai = normalizeAiResult(await aiParse(input.text, db, lang), input.text);
      if (ai) {
        return withMeta(resolveBatch(ai.actions, db, lang, ai.corrections), 'ai', ai.provider, 'primary');
      }
    } catch (e) {
      console.warn('[ai-first] falling back to offline rules:', e.message);
    }
  }

  if (!parse && !offlineBatch) return withMeta(err(t(lang, 'not_understood')), 'rules', null, 'offline');

  const exactAmbiguousProductQty = parse?.intent === 'unknown' && parse.productId && parse.quantity != null && (parse.unknownCount || 0) === 0;
  const weak = !exactAmbiguousProductQty && (
    !parse || parse.intent === 'unknown' || parse.confidence < 0.75
    || (['add_stock', 'sell_stock', 'set_stock', 'restock', 'check_stock'].includes(parse.intent) && !parse.productId)
    || (!input.context && ['add_stock', 'sell_stock', 'set_stock'].includes(parse.intent) && parse.quantity == null)
    || (!input.context && ['credit_give', 'credit_payment'].includes(parse.intent) && (!parse.customerId || parse.amount == null))
    || (!input.context && ['payable_give', 'payable_payment'].includes(parse.intent) && (!parse.supplierId || parse.amount == null))
    || (!input.context && (parse.unknownCount || 0) > 0)
  );

  if ((weak || isCompoundOrRepair) && aiParse) {
    try {
      const rawAi = await aiParse(input.text, db, lang);
      const ai = normalizeAiResult(rawAi, input.text);
      if (ai) {
        if (ai.actions.length > 1 || ai.corrections.length > 0) {
          return withMeta(resolveBatch(ai.actions, db, lang, ai.corrections), 'ai', ai.provider, 'fallback');
        }
        parse = mergeContext(ai.actions[0], input.context, db);
        const res = resolve(parse, db, lang);
        res.parse = parse;
        return withMeta(res, 'ai', ai.provider, 'fallback');
      }
      // If Gemini explicitly determined a low-confidence leftover-word utterance is not a command, don't execute the weak rule guess.
      if (rawAi && parse && parse.confidence < 0.75 && (parse.unknownCount || 0) > 0) {
        return withMeta(err(t(lang, 'not_understood')), 'ai', rawAi.provider || 'ai', 'fallback');
      }
    } catch (e) {
      console.warn('[ai] falling back to rules:', e.message);
    }
  }

  if (offlineBatch && offlineBatch.actions.length) {
    return withMeta(resolveBatch(offlineBatch.actions, db, lang, offlineBatch.corrections), 'rules', null, 'offline');
  }

  const res = resolve(parse, db, lang);
  res.parse = parse;
  return withMeta(res, 'rules', null, 'offline');
}

export function resolve(parse, db, lang) {
  const product = db.products.find((p) => p.id === parse.productId) || null;
  const customer = db.customers.find((c) => c.id === parse.customerId) || null;
  const supplier = (db.suppliers || []).find((s) => s.id === parse.supplierId) || null;
  const pName = product ? localName(product, lang) : parse.productName;
  const unit = product ? product.unit : (parse.unit || 'piece');
  const uLabel = unitLabel(unit, lang);
  const qty = parse.quantity;
  const base = { intent: parse.intent, productId: product?.id || null, productName: parse.productName, quantity: qty, unit: parse.unit, customerId: customer?.id || null, customerName: parse.customerName, supplierId: supplier?.id || null, supplierName: parse.supplierName, amount: parse.amount };

  switch (parse.intent) {
    case 'check_stock': {
      if (!product) return ask(t(lang, 'ask_product'), { ...base, ask: 'product' });
      return { kind: 'info', message: t(lang, 'stock_info', { product: pName, qty: fmt(product.qty), unit: uLabel }) + (isLow(product) ? t(lang, 'low_warn', { product: pName }) : ''), highlight: product.id };
    }
    case 'low_stock': {
      const low = db.products.filter(isLow);
      if (!low.length) return { kind: 'info', message: t(lang, 'low_none') };
      const list = low.map((p) => `${localName(p, lang)} ${fmt(p.qty)} ${unitLabel(p.unit, lang)}`).join(', ');
      return { kind: 'info', message: t(lang, 'low_list', { list }), view: 'low' };
    }
    case 'add_stock': case 'sell_stock': case 'set_stock': case 'restock': {
      if (!product && !(parse.productName && parse.intent === 'add_stock')) {
        return ask(t(lang, 'ask_product'), { ...base, ask: 'product' });
      }
      let q = qty;
      if (q == null && parse.intent === 'restock' && product) q = suggestQty(product);
      if (q == null) return ask(t(lang, 'ask_qty', { product: pName }), { ...base, ask: 'quantity' });
      if (!(q > 0) && parse.intent !== 'set_stock') return err(t(lang, 'bad_qty'));
      if (q < 0) return err(t(lang, 'bad_qty'));
      const vars = { product: pName, qty: fmt(q), unit: uLabel };
      const warning = product && parse.unit && parse.unit !== product.unit ? t(lang, 'unit_note', { product: pName, unit: uLabel }) : null;
      const risky = Boolean(warning) || q >= 200 || parse.confidence < 0.7;
      if (!product) {
        return { kind: 'confirm', message: t(lang, 'confirm_new_product', vars), risky: true, action: { type: 'product_create', name: parse.productName, unit, qty: q, text: parse.text } };
      }
      if (parse.intent === 'sell_stock' && q > product.qty) {
        return err(t(lang, 'not_enough', { ...vars, qty: fmt(product.qty), req: fmt(q) }));
      }
      const map = {
        add_stock: ['stock_add', 'confirm_add'], sell_stock: ['stock_sell', 'confirm_sell'],
        set_stock: ['stock_set', 'confirm_set'], restock: ['restock', 'confirm_restock'],
      };
      const [type, key] = map[parse.intent];
      const action = { type, productId: product.id, qty: q, text: parse.text, source: parse.source };
      if (type === 'stock_sell' && (customer || parse.customerName)) {
        action.customerId = customer?.id || null;
        action.customerName = customer ? null : parse.customerName;
      }
      if (type === 'stock_add' && (supplier || parse.supplierName)) {
        action.supplierId = supplier?.id || null;
        action.supplierName = supplier ? null : parse.supplierName;
      }
      return {
        kind: 'confirm', message: t(lang, key, { ...vars, before: `${fmt(product.qty)} ${uLabel}` }), warning,
        risky: risky || type === 'stock_set', highlight: product.id,
        action,
      };
    }
    case 'credit_give': case 'credit_payment': {
      const name = customer ? customer.name : parse.customerName;
      if (!name) return ask(t(lang, 'ask_customer'), { ...base, ask: 'customer' });
      if (parse.intent === 'credit_payment' && !customer) return err(t(lang, 'no_customer', { customer: name }));
      const amount = parse.amount ?? parse.quantity;
      if (amount == null) return ask(t(lang, 'ask_amount'), { ...base, ask: 'amount' });
      if (!(amount > 0)) return err(t(lang, 'bad_qty'));
      if (parse.intent === 'credit_payment' && amount > customer.balance) {
        return err(t(lang, 'overpay', { customer: name, balance: money(customer.balance) }));
      }
      const give = parse.intent === 'credit_give';
      let message = t(lang, give ? 'confirm_credit_give' : 'confirm_credit_pay', { customer: name, amount: money(amount) });
      if (!customer) message += t(lang, 'new_customer', { customer: name });
      else if (give && customer.balance > 0) message += ` (₹${money(customer.balance)} → ₹${money(customer.balance + amount)})`;
      else if (!give && customer.balance > 0) message += ` (₹${money(customer.balance)} → ₹${money(Math.max(0, customer.balance - amount))})`;
      return {
        kind: 'confirm', message, risky: !customer || amount >= 5000 || parse.confidence < 0.7,
        highlight: customer?.id, view: 'khata',
        action: { type: give ? 'credit_give' : 'credit_pay', customerId: customer?.id || null, customerName: customer ? null : name, amount, text: parse.text, source: parse.source },
      };
    }
    case 'credit_check': {
      if (customer) return { kind: 'info', message: t(lang, 'due_info', { customer: customer.name, balance: money(customer.balance) }), highlight: customer.id, view: 'khata' };
      if (parse.customerName) return { kind: 'info', message: t(lang, 'no_customer', { customer: parse.customerName }), view: 'khata' };
      const owing = db.customers.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance);
      if (!owing.length) return { kind: 'info', message: t(lang, 'no_dues'), view: 'khata' };
      const total = owing.reduce((s, c) => s + c.balance, 0);
      return { kind: 'info', message: t(lang, 'due_total', { total: money(total), count: owing.length, top: `${owing[0].name} ₹${money(owing[0].balance)}` }), view: 'khata' };
    }
    case 'payable_give': case 'payable_payment': {
      const name = supplier ? supplier.name : parse.supplierName;
      if (!name) return ask(t(lang, 'ask_supplier'), { ...base, ask: 'supplier' });
      if (parse.intent === 'payable_payment' && !supplier) return err(t(lang, 'no_supplier', { supplier: name }));
      const amount = parse.amount ?? parse.quantity;
      if (amount == null) return ask(t(lang, 'ask_amount'), { ...base, ask: 'amount' });
      if (!(amount > 0)) return err(t(lang, 'bad_qty'));
      if (parse.intent === 'payable_payment' && amount > supplier.balance) {
        return err(t(lang, 'overpay_supplier', { supplier: name, balance: money(supplier.balance) }));
      }
      const give = parse.intent === 'payable_give';
      let message = t(lang, give ? 'confirm_payable_give' : 'confirm_payable_pay', { supplier: name, amount: money(amount) });
      if (!supplier) message += t(lang, 'new_supplier', { supplier: name });
      else if (give && supplier.balance > 0) message += ` (₹${money(supplier.balance)} → ₹${money(supplier.balance + amount)})`;
      else if (!give && supplier.balance > 0) message += ` (₹${money(supplier.balance)} → ₹${money(Math.max(0, supplier.balance - amount))})`;
      return {
        kind: 'confirm', message, risky: !supplier || amount >= 5000 || parse.confidence < 0.7,
        highlight: supplier?.id, view: 'khata',
        action: { type: give ? 'payable_give' : 'payable_pay', supplierId: supplier?.id || null, supplierName: supplier ? null : name, amount, text: parse.text, source: parse.source },
      };
    }
    case 'payable_check': {
      if (supplier) return { kind: 'info', message: t(lang, 'payable_info', { supplier: supplier.name, balance: money(supplier.balance) }), highlight: supplier.id, view: 'khata' };
      if (parse.supplierName) return { kind: 'info', message: t(lang, 'no_supplier', { supplier: parse.supplierName }), view: 'khata' };
      const owed = (db.suppliers || []).filter((s) => s.balance > 0).sort((a, b) => b.balance - a.balance);
      if (!owed.length) return { kind: 'info', message: t(lang, 'no_payables'), view: 'khata' };
      const total = owed.reduce((s, x) => s + x.balance, 0);
      return { kind: 'info', message: t(lang, 'payable_total', { total: money(total), count: owed.length, top: `${owed[0].name} ₹${money(owed[0].balance)}` }), view: 'khata' };
    }
    case 'undo': {
      return { kind: 'undo' };
    }
    default: {
      if (product && qty != null) {
        return ask(t(lang, 'ask_intent', { qty: fmt(qty), product: pName }), { ...base, ask: 'intent' }, [
          { intent: 'add_stock', label: { en: 'Came in', hi: 'आए', te: 'వచ్చాయి', ta: 'வந்தது', kn: 'ಬಂತು' } },
          { intent: 'sell_stock', label: { en: 'Sold', hi: 'बिके', te: 'అమ్మాను', ta: 'விற்றேன்', kn: 'ಮಾರಿದೆ' } },
        ]);
      }
      if (parse.amount != null && !customer && !parse.customerName) {
        return ask(t(lang, 'ask_credit_intent', { amount: money(parse.amount) }), { ...base, ask: 'intent' }, [
          { intent: 'credit_give', label: { en: 'Give Credit', hi: 'उधार दिया', te: 'అప్పు ఇచ్చాను', ta: 'கடன் கொடுத்தேன்', kn: 'ಸಾಲ ಕೊಟ್ಟೆ' } },
          { intent: 'credit_payment', label: { en: 'Payment Received', hi: 'पैसे मिले', te: 'డబ్బు వచ్చింది', ta: 'பணம் வந்தது', kn: 'ಹಣ ಬಂತು' } },
        ]);
      }
      if (qty != null && !product && !customer && !parse.customerName) {
        return ask(t(lang, 'ask_number_intent', { qty: fmt(qty) }), { ...base, ask: 'intent' }, [
          { intent: 'add_stock', label: { en: 'Came in', hi: 'आए', te: 'వచ్చాయి', ta: 'வந்தது', kn: 'ಬಂತು' } },
          { intent: 'sell_stock', label: { en: 'Sold', hi: 'बिके', te: 'అమ్మాను', ta: 'விற்றேன்', kn: 'ಮಾರಿದೆ' } },
          { intent: 'credit_give', label: { en: 'Credit (₹)', hi: 'उधार (₹)', te: 'అప్పు (₹)', ta: 'கடன் (₹)', kn: 'ಸಾಲ (₹)' } },
        ]);
      }
      return err(t(lang, 'not_understood'));
    }
  }
}

function slug(name, db) {
  const b = String(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';
  let id = b; let i = 2;
  while (db.products.some((p) => p.id === id) || db.customers.some((c) => c.id === id) || (db.suppliers || []).some((s) => s.id === id)) id = `${b}-${i++}`;
  return id;
}

export function applyAction(action, lang, db, { skipSave = false, batchId = null } = {}) {
  if (!Array.isArray(db.suppliers)) db.suppliers = [];
  const tx = { id: uid('t'), ts: Date.now(), type: action.type, text: action.text || '', source: action.source || 'voice' };
  if (batchId) tx.batchId = batchId;
  let message;
  const product = db.products.find((p) => p.id === action.productId);
  const q = Number(action.qty);

  switch (action.type) {
    case 'stock_add': case 'stock_sell': case 'stock_set': {
      if (!product) throw new Error('Unknown product');
      const before = product.qty;
      let after = action.type === 'stock_add' ? before + q : action.type === 'stock_sell' ? before - q : q;
      if (action.type === 'stock_sell' && after < 0) {
        return { ok: false, message: t(lang, 'not_enough', { product: localName(product, lang), qty: fmt(before), unit: unitLabel(product.unit, lang), req: fmt(q) }) };
      }
      after = Math.round(after * 1000) / 1000;
      product.qty = after;
      Object.assign(tx, { productId: product.id, qty: q, before, after });
      if (action.type === 'stock_sell') {
        if (action.customerId) tx.customerId = action.customerId;
        if (action.customerName) tx.customerName = action.customerName;
      }
      if (action.type === 'stock_add') {
        if (action.supplierId) tx.supplierId = action.supplierId;
        if (action.supplierName) tx.supplierName = action.supplierName;
      }
      message = t(lang, 'done_stock', { product: localName(product, lang), after: fmt(after), unit: unitLabel(product.unit, lang) });
      if (action.type === 'stock_sell' && isLow(product)) message += t(lang, 'low_warn', { product: localName(product, lang) });
      break;
    }
    case 'product_create': {
      const id = slug(action.name, db);
      const p = { id, name: action.name, names: {}, aliases: [String(action.name).toLowerCase()], unit: action.unit || 'piece', qty: q, threshold: Math.max(5, Math.round(q * 0.25)) };
      db.products.push(p);
      Object.assign(tx, { productId: id, qty: q, before: 0, after: q });
      message = t(lang, 'done_stock', { product: p.name, after: fmt(q), unit: unitLabel(p.unit, lang) });
      break;
    }
    case 'restock': {
      if (!product) throw new Error('Unknown product');
      const order = { id: uid('o'), productId: product.id, qty: q, ts: Date.now() };
      db.orders.push(order);
      Object.assign(tx, { productId: product.id, qty: q, orderId: order.id });
      message = t(lang, 'done_restock', { product: localName(product, lang) });
      break;
    }
    case 'credit_give': case 'credit_pay': {
      let c = db.customers.find((x) => x.id === action.customerId);
      if (!c) {
        if (!action.customerName) throw new Error('Unknown customer');
        const full = String(action.customerName).trim();
        const first = full.split(/\s+/)[0].toLowerCase();
        const aliases = [full.toLowerCase()];
        // "Ravi Kumar" can later be called just "Ravi", unless another customer is already "Ravi".
        if (first !== aliases[0] && first.length >= 3 && !db.customers.some((x) => [x.name, ...(x.aliases || [])].some((a) => String(a).toLowerCase() === first))) aliases.push(first);
        c = { id: slug(full, db), name: full, balance: 0, aliases };
        db.customers.push(c);
        tx.createdCustomer = true;
      }
      const amt = Number(action.amount);
      const before = c.balance;
      const after = action.type === 'credit_give' ? before + amt : Math.max(0, before - amt);
      c.balance = after;
      Object.assign(tx, { customerId: c.id, amount: amt, before, after });
      message = t(lang, 'done_credit', { customer: c.name, balance: money(after) });
      break;
    }
    case 'payable_give': case 'payable_pay': {
      let s = db.suppliers.find((x) => x.id === action.supplierId);
      if (!s) {
        if (!action.supplierName) throw new Error('Unknown supplier');
        const full = String(action.supplierName).trim();
        const first = full.split(/\s+/)[0].toLowerCase();
        const aliases = [full.toLowerCase()];
        if (first !== aliases[0] && first.length >= 3 && !db.suppliers.some((x) => [x.name, ...(x.aliases || [])].some((a) => String(a).toLowerCase() === first))) aliases.push(first);
        s = { id: slug(full, db), name: full, balance: 0, aliases };
        db.suppliers.push(s);
        tx.createdSupplier = true;
      }
      const amt = Number(action.amount);
      const before = s.balance;
      const after = action.type === 'payable_give' ? before + amt : Math.max(0, before - amt);
      s.balance = after;
      Object.assign(tx, { supplierId: s.id, amount: amt, before, after });
      message = t(lang, 'done_payable', { supplier: s.name, balance: money(after) });
      break;
    }
    default:
      throw new Error(`Unknown action ${action.type}`);
  }
  db.transactions.push(tx);
  if (!skipSave) save(db);
  return { ok: true, message, tx };
}

export function applyBatch(actions, lang, db) {
  if (!Array.isArray(actions) || !actions.length) throw new Error('No actions provided');
  if (actions.length === 1) return applyAction(actions[0], lang, db);

  if (!Array.isArray(db.suppliers)) db.suppliers = [];
  // Pre-validate cumulative stock/credit/payable constraints so partial failure never mutates db
  const simQty = new Map(db.products.map((p) => [p.id, p.qty]));
  const simBal = new Map(db.customers.map((c) => [c.id, c.balance]));
  const simPayable = new Map(db.suppliers.map((s) => [s.id, s.balance]));
  for (const a of actions) {
    if (a.type === 'stock_sell' && a.productId) {
      const avail = simQty.get(a.productId) ?? 0;
      if (a.qty > avail) {
        const prod = db.products.find((x) => x.id === a.productId);
        return { ok: false, message: t(lang, 'not_enough', { product: localName(prod, lang), qty: fmt(avail), unit: unitLabel(prod.unit, lang), req: fmt(a.qty) }) };
      }
      simQty.set(a.productId, avail - a.qty);
    } else if (a.type === 'stock_add' && a.productId) {
      simQty.set(a.productId, (simQty.get(a.productId) ?? 0) + a.qty);
    } else if (a.type === 'credit_pay' && a.customerId) {
      const due = simBal.get(a.customerId) ?? 0;
      simBal.set(a.customerId, Math.max(0, due - Number(a.amount)));
    } else if (a.type === 'credit_give' && a.customerId) {
      simBal.set(a.customerId, (simBal.get(a.customerId) ?? 0) + Number(a.amount));
    } else if (a.type === 'payable_pay' && a.supplierId) {
      const due = simPayable.get(a.supplierId) ?? 0;
      simPayable.set(a.supplierId, Math.max(0, due - Number(a.amount)));
    } else if (a.type === 'payable_give' && a.supplierId) {
      simPayable.set(a.supplierId, (simPayable.get(a.supplierId) ?? 0) + Number(a.amount));
    }
  }

  const batchId = uid('b');
  const results = actions.map((a) => applyAction(a, lang, db, { skipSave: true, batchId }));
  // Link any stock_sell / stock_add transactions in this batch to customers/suppliers created or matched in the same batch
  for (const r of results) {
    if (r.tx?.customerName && !r.tx.customerId) {
      const target = String(r.tx.customerName).toLowerCase();
      const matched = db.customers.find((c) => c.name.toLowerCase() === target);
      if (matched) r.tx.customerId = matched.id;
    }
    if (r.tx?.supplierName && !r.tx.supplierId) {
      const target = String(r.tx.supplierName).toLowerCase();
      const matched = db.suppliers.find((s) => s.name.toLowerCase() === target);
      if (matched) r.tx.supplierId = matched.id;
    }
  }
  save(db);
  const items = results.map((r) => describeTx(r.tx, db, lang));
  return {
    ok: true,
    message: t(lang, 'done_batch', { count: results.length, items: items.join(', ') }),
    tx: results[0]?.tx,
    txs: results.map((r) => r.tx),
  };
}

export function describeTx(tx, db, lang) {
  const p = db.products.find((x) => x.id === tx.productId);
  const c = db.customers.find((x) => x.id === tx.customerId);
  const s = (db.suppliers || []).find((x) => x.id === tx.supplierId);
  const sign = { stock_add: '+', stock_sell: '−', stock_set: '=', product_create: '+', restock: '🛒 ', credit_give: '+₹', credit_pay: '−₹', payable_give: '+₹', payable_pay: '−₹' }[tx.type] || '';
  if (tx.type.startsWith('credit_') && c) return `${c.name} ${sign}${money(tx.amount)}`;
  if (tx.type.startsWith('payable_') && s) return `${s.name} ${sign}${money(tx.amount)}`;
  const who = c ? c.name : s ? s.name : tx.customerName || tx.supplierName || '';
  const base = `${p ? localName(p, lang) : tx.productId} ${sign}${fmt(tx.qty)} ${p ? unitLabel(p.unit, lang) : ''}`.trim();
  return who ? `${base} (${who})` : base;
}

function revertOneTx(tx, db) {
  const p = db.products.find((x) => x.id === tx.productId);
  const c = db.customers.find((x) => x.id === tx.customerId);
  const s = (db.suppliers || []).find((x) => x.id === tx.supplierId);
  if (tx.type === 'product_create') db.products = db.products.filter((x) => x.id !== tx.productId);
  else if (tx.type === 'restock') db.orders = db.orders.filter((o) => o.id !== tx.orderId);
  else if (p && tx.before !== undefined) p.qty = tx.before;
  if (tx.type.startsWith('credit_') && c) {
    if (tx.createdCustomer) db.customers = db.customers.filter((x) => x.id !== c.id);
    else c.balance = tx.before;
  }
  if (tx.type.startsWith('payable_') && s) {
    if (tx.createdSupplier) db.suppliers = db.suppliers.filter((x) => x.id !== s.id);
    else s.balance = tx.before;
  }
}

export function undoLast(lang, db) {
  const last = db.transactions[db.transactions.length - 1];
  if (!last) return { ok: false, message: t(lang, 'nothing_undo') };
  if (last.batchId) {
    const bid = last.batchId;
    const undone = [];
    while (db.transactions.length && db.transactions[db.transactions.length - 1].batchId === bid) {
      const tx = db.transactions.pop();
      undone.unshift(describeTx(tx, db, lang));
      revertOneTx(tx, db);
    }
    save(db);
    return { ok: true, message: t(lang, 'undone_batch', { count: undone.length, what: undone.join(', ') }) };
  }
  const what = describeTx(last, db, lang);
  revertOneTx(last, db);
  db.transactions.pop();
  save(db);
  return { ok: true, message: t(lang, 'undone', { what }) };
}

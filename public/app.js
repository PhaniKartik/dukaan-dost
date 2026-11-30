import { LANGS, S, EXAMPLES, YES, NO } from './strings.js';
import { srSupported, ttsSupported, voiceFor, listen, stopListening, speak, stopSpeaking, startMeter, stopMeter } from './voice.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => Math.round(n).toLocaleString('en-IN');
const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

const UNIT_LABELS = {
  bag: { en: 'bags', hi: 'बोरी', te: 'బస్తాలు', ta: 'மூட்டை', kn: 'ಚೀಲ' },
  kg: { en: 'kg', hi: 'किलो', te: 'కిలోలు', ta: 'கிலோ', kn: 'ಕೆಜಿ' },
  litre: { en: 'litres', hi: 'लीटर', te: 'లీటర్లు', ta: 'லிட்டர்', kn: 'ಲೀಟರ್' },
  packet: { en: 'packets', hi: 'पैकेट', te: 'ప్యాకెట్లు', ta: 'பாக்கெட்', kn: 'ಪ್ಯಾಕೆಟ್' },
  box: { en: 'boxes', hi: 'डिब्बे', te: 'డబ్బాలు', ta: 'பெட்டி', kn: 'ಡಬ್ಬ' },
  piece: { en: 'pieces', hi: 'पीस', te: 'ముక్కలు', ta: 'துண்டு', kn: 'ಪೀಸ್' },
};
const GREETING = {
  en: 'Namaste! What would you like to do?', hi: 'नमस्ते! बोलिए, क्या करना है?', te: 'నమస్కారం! చెప్పండి, ఏం చేయాలి?',
  ta: 'வணக்கம்! சொல்லுங்கள், என்ன செய்ய வேண்டும்?', kn: 'ನಮಸ್ಕಾರ! ಹೇಳಿ, ಏನು ಮಾಡಬೇಕು?',
};

const store = {
  get: (k, d) => { try { const v = localStorage.getItem(`dd.${k}`); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => localStorage.setItem(`dd.${k}`, JSON.stringify(v)),
};

const state = {
  lang: store.get('lang', null),
  data: { products: [], customers: [], transactions: [], orders: [], ai: false },
  view: 'stock',
  pending: null, // follow-up question context
  proposal: null, // action awaiting confirmation
  lastText: '',
  greeted: false,
  settings: { quick: store.get('quick', false), autoListen: store.get('autoListen', true), speak: store.get('speak', true) },
  noVoiceWarned: false,
};

const L = () => state.lang || 'en';
const tr = (k, vars = {}) => ((S[L()] && S[L()][k]) || S.en[k] || k).replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '');
const speechLang = () => LANGS.find((l) => l.code === L())?.speech || 'en-IN';
const pname = (p) => (p ? (p.names?.[L()] || p.name) : '');
const unitL = (u) => UNIT_LABELS[u]?.[L()] || UNIT_LABELS[u]?.en || u;

async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

// ------------------------------------------------------------------ rendering
function applyI18n() {
  document.documentElement.lang = L();
  $$('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
  $$('[data-i18n-ph]').forEach((el) => { el.placeholder = tr(el.dataset.i18nPh); });
  $('#langChip').textContent = LANGS.find((l) => l.code === L())?.label || 'EN';
  $('#transcript').placeholder = tr('type_here');
}

function renderStock() {
  const { products, transactions, orders } = state.data;
  const today = new Date().toDateString();
  $('#statProducts').textContent = products.length;
  $('#statLow').textContent = products.filter((p) => p.low).length;
  $('#statToday').textContent = transactions.filter((t) => new Date(t.ts).toDateString() === today).length;

  const low = products.filter((p) => p.low);
  $('#lowCard').classList.toggle('hidden', !low.length && !orders.length);
  $('#lowList').innerHTML = low.map((p) => `
    <li><span><b>${esc(pname(p))}</b> · ${fmt(p.qty)} ${esc(unitL(p.unit))} ${esc(tr('left'))}</span>
    <button class="icon-btn" data-order="${esc(p.id)}" aria-label="Order">🛒 +${fmt(p.suggest)}</button></li>`).join('');
  $('#orderBox').classList.toggle('hidden', !orders.length);
  $('#orderList').innerHTML = orders.map((o) => {
    const p = products.find((x) => x.id === o.productId);
    return `<li><span>${esc(pname(p) || o.productId)}</span><b>${fmt(o.qty)} ${esc(unitL(p?.unit))}</b></li>`;
  }).join('');
  const msg = `${tr('order_msg')}\n${orders.map((o) => { const p = products.find((x) => x.id === o.productId); return `• ${p ? p.name : o.productId}: ${fmt(o.qty)} ${p?.unit || ''}`; }).join('\n')}`;
  $('#shareOrder').href = `https://wa.me/?text=${encodeURIComponent(msg)}`;

  const q = $('#search').value.trim().toLowerCase();
  const list = products.filter((p) => !q || [p.name, ...Object.values(p.names || {}), ...(p.aliases || [])].some((n) => String(n).toLowerCase().includes(q)));
  $('#productList').innerHTML = list.length ? list.map((p) => {
    const pct = Math.max(4, Math.min(100, (p.qty / Math.max(1, p.threshold * 3)) * 100));
    return `<li class="item ${p.low ? 'low' : ''}" id="p-${esc(p.id)}">
      <div class="item-main" data-check="${esc(p.id)}">
        <div class="item-name">${esc(pname(p))}${p.low ? `<span class="badge">${esc(tr('low'))}</span>` : ''}</div>
        <div class="item-sub">${L() !== 'en' ? esc(p.name) + ' · ' : ''}${esc(tr('threshold'))}: ${fmt(p.threshold)}</div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="item-qty"><b>${fmt(p.qty)}</b><small>${esc(unitL(p.unit))}</small></div>
      <button class="icon-btn" data-threshold="${esc(p.id)}" aria-label="Set low-stock alert">⚙</button>
    </li>`;
  }).join('') : `<li class="empty">${esc(tr('nothing_yet'))}</li>`;
}

function renderKhata() {
  const cs = [...state.data.customers].sort((a, b) => b.balance - a.balance);
  const owing = cs.filter((c) => c.balance > 0);
  $('#statDue').textContent = `₹${money(owing.reduce((s, c) => s + c.balance, 0))}`;
  $('#statDebtors').textContent = owing.length;
  $('#customerList').innerHTML = cs.length ? cs.map((c) => {
    const remind = `https://wa.me/?text=${encodeURIComponent(tr('remind_msg', { name: c.name, amount: money(c.balance) }))}`;
    return `<li class="item ${c.balance > 0 ? 'low' : ''}" id="c-${esc(c.id)}">
      <div class="tx-ic">${esc(c.name[0] || '?')}</div>
      <div class="item-main"><div class="item-name">${esc(c.name)}</div>
        <div class="item-sub">${c.balance > 0 ? esc(tr('owes')) : esc(tr('settled'))}</div></div>
      <div class="item-qty"><b>₹${money(c.balance)}</b></div>
      ${c.balance > 0 ? `<a class="icon-btn" href="${remind}" target="_blank" rel="noopener" aria-label="${esc(tr('remind'))}">💬</a>
      <button class="icon-btn" data-pay="${esc(c.id)}" aria-label="${esc(tr('take_payment'))}">₹✓</button>` : ''}
    </li>`;
  }).join('') : `<li class="empty">${esc(tr('nothing_yet'))}</li>`;
}

function txView(t) {
  const { products, customers } = state.data;
  const p = products.find((x) => x.id === t.productId);
  const c = customers.find((x) => x.id === t.customerId);
  const meta = {
    stock_add: ['+', '', `+${fmt(t.qty)}`], product_create: ['★', '', `+${fmt(t.qty)}`], stock_sell: ['−', 'out', `−${fmt(t.qty)}`],
    stock_set: ['=', '', `= ${fmt(t.after)}`], restock: ['🛒', '', `${fmt(t.qty)}`],
    credit_give: ['₹', 'out', `+₹${money(t.amount)}`], credit_pay: ['✓', '', `−₹${money(t.amount)}`],
  }[t.type] || ['•', '', ''];
  const who = c ? c.name : (p ? pname(p) : t.productId || t.customerId || '');
  const unit = p && !c ? ` ${unitL(p.unit)}` : '';
  const time = new Date(t.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = new Date(t.ts).toDateString() === new Date().toDateString() ? '' : new Date(t.ts).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `<li class="item"><div class="tx-ic ${meta[1]}">${meta[0]}</div>
    <div class="item-main"><div class="item-name">${esc(who)} <span style="font-weight:600">${esc(meta[2] + unit)}</span></div>
    ${t.text ? `<div class="tx-said">“${esc(t.text)}”${t.source === 'ai' ? ' · AI' : ''}</div>` : ''}</div>
    <div class="tx-time">${esc(day)} ${esc(time)}</div></li>`;
}
function renderHistory() {
  const tx = state.data.transactions;
  $('#txList').innerHTML = tx.length ? tx.map(txView).join('') : `<li class="empty">${esc(tr('nothing_yet'))}</li>`;
  $('#undoBtn').disabled = !tx.length;
}

function renderSettings() {
  const grid = (sel) => {
    $(sel).innerHTML = LANGS.map((l) => `<button data-lang="${l.code}" class="${l.code === state.lang ? 'on' : ''}">${l.label}<small>${l.en}</small></button>`).join('');
  };
  grid('#langGrid');
  grid('#onboardGrid');
  $('#optQuick').checked = state.settings.quick;
  $('#optAutoListen').checked = state.settings.autoListen;
  $('#optSpeak').checked = state.settings.speak;
  const yes = (ok, t) => `<span class="${ok ? 'ok' : 'bad'}">${esc(t)}</span>`;
  $('#stSR').innerHTML = yes(srSupported, srSupported ? `${tr('available')} (${speechLang()})` : tr('unavailable'));
  const v = voiceFor(speechLang());
  $('#stTTS').innerHTML = yes(Boolean(v), v ? v.name : (ttsSupported ? tr('no_voice') : tr('unavailable')));
  $('#stAI').innerHTML = yes(state.data.ai, state.data.ai ? tr('ai_on') : tr('ai_off'));
  $('#exampleList').innerHTML = (EXAMPLES[L()] || EXAMPLES.en).map((e) => `<li>“${esc(e)}”</li>`).join('');
  $('#examples').innerHTML = (EXAMPLES[L()] || EXAMPLES.en).slice(0, 4).map((e) => `<button data-example="${esc(e)}">${esc(e)}</button>`).join('');
}

function renderAll() {
  applyI18n();
  renderStock();
  renderKhata();
  renderHistory();
  renderSettings();
}

function setView(v) {
  state.view = v;
  $$('.view').forEach((el) => el.classList.toggle('active', el.id === `view-${v}`));
  $$('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  window.scrollTo({ top: 0 });
}

function flash(id) {
  if (!id) return;
  const el = document.getElementById(`p-${id}`) || document.getElementById(`c-${id}`);
  if (!el) return;
  el.classList.add('flash');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => el.classList.remove('flash'), 1800);
}

let toastTimer;
function toast(text, withUndo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${withUndo ? `<button id="toastUndo">${esc(tr('undo'))}</button>` : ''}`;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 6000);
}

// ------------------------------------------------------------- voice sheet
function bubble(text, who = 'bot', cls = '') {
  const b = document.createElement('div');
  b.className = `bubble ${who} ${cls}`;
  b.textContent = text;
  $('#convo').appendChild(b);
  $('#convo').scrollTop = $('#convo').scrollHeight;
  return b;
}
function setOrb(mode, statusKey, raw) {
  $('#orb').className = `orb ${mode}`;
  $('#voiceStatus').textContent = raw ?? (statusKey ? tr(statusKey) : '');
}
function resetPanels() {
  ['#transcriptBox', '#choices', '#confirmBox', '#confirmWarn'].forEach((s) => $(s).classList.add('hidden'));
}

async function say(text, b) {
  if (!state.settings.speak) return;
  setOrb('speaking', 'speaking');
  const ok = await speak(text, speechLang());
  if (!ok && b && !state.noVoiceWarned) {
    state.noVoiceWarned = true;
    const n = document.createElement('span');
    n.className = 'note';
    n.textContent = `🔇 ${tr('no_voice')}`;
    b.appendChild(n);
  }
  setOrb('idle', 'tap_to_speak');
}

function openSheet() {
  $('#voiceSheet').classList.remove('hidden');
  resetPanels();
  if (!state.greeted) {
    state.greeted = true;
    const b = bubble(GREETING[L()]);
    say(GREETING[L()], b).then(() => listenCommand());
  } else listenCommand();
}
function closeSheet() {
  stopListening();
  stopSpeaking();
  stopMeter();
  state.pending = null;
  state.proposal = null;
  $('#voiceSheet').classList.add('hidden');
}

function showTranscriptEditor(text) {
  $('#transcriptBox').classList.remove('hidden');
  $('#transcript').value = text || '';
  $('#transcript').focus();
}

async function doListen() {
  setOrb('listening', 'listening');
  startMeter((lvl) => { $('#orbRing').style.transform = `scale(${1 + lvl * 0.6})`; });
  const r = await listen(speechLang(), { onInterim: (t) => setOrb('listening', null, `“${t}”`) });
  stopMeter();
  if (r.error) {
    const key = { 'not-allowed': 'mic_blocked', 'service-not-allowed': 'mic_blocked', unsupported: 'no_sr', aborted: null }[r.error] ?? 'no_speech';
    setOrb('idle', key || 'tap_to_speak');
    if (key === 'mic_blocked' || key === 'no_sr') showTranscriptEditor('');
    return null;
  }
  return r;
}

async function listenCommand() {
  resetPanels();
  if (!srSupported) { setOrb('idle', 'no_sr'); showTranscriptEditor(''); return; }
  const r = await doListen();
  if (!r) return;
  // Low recogniser confidence: never act on it. Show the text so the user can fix or repeat.
  if (r.confidence > 0 && r.confidence < 0.4) {
    bubble(r.text, 'user');
    const b = bubble(tr('unclear'), 'bot', 'error');
    showTranscriptEditor(r.text);
    await say(tr('unclear'), b);
    return;
  }
  await submitText(r.text, r.alternatives);
}

async function submitText(text, alternatives = []) {
  resetPanels();
  state.lastText = text;
  bubble(text, 'user');
  setOrb('thinking', 'thinking');
  try {
    const res = await api('/api/command', { text, alternatives, lang: L(), context: state.pending });
    await handleResponse(res);
  } catch (e) {
    bubble(e.message, 'bot', 'error');
    setOrb('idle', 'tap_to_speak');
  }
}

async function submitStructured(structured) {
  resetPanels();
  setOrb('thinking', 'thinking');
  const res = await api('/api/command', { structured, lang: L() });
  await handleResponse(res);
}

async function handleResponse(res) {
  resetPanels();
  if (res.view === 'khata') setView('khata');
  else if (res.view === 'low' || res.highlight?.length && state.data.products.some((p) => p.id === res.highlight)) setView('stock');
  flash(res.highlight);

  if (res.kind === 'confirm') {
    state.proposal = res.action;
    state.pending = null;
    if (state.settings.quick && !res.risky) return applyProposal();
    const b = bubble(res.message);
    if (res.warning) { $('#confirmWarn').textContent = res.warning; $('#confirmWarn').classList.remove('hidden'); }
    $('#confirmBox').classList.remove('hidden');
    await say(res.message, b);
    if (state.settings.autoListen && state.proposal && !$('#voiceSheet').classList.contains('hidden')) listenConfirm();
    else setOrb('idle', 'say_yes_no');
    return;
  }
  if (res.kind === 'ask') {
    state.pending = res.context;
    const b = bubble(res.message);
    if (res.choices?.length) {
      $('#choices').innerHTML = res.choices.map((c) => `<button class="btn primary big" data-choice="${esc(c.intent)}">${esc(c.label[L()] || c.label.en)}</button>`).join('');
      $('#choices').classList.remove('hidden');
    }
    await say(res.message, b);
    if (state.settings.autoListen && state.pending && !$('#voiceSheet').classList.contains('hidden')) listenCommand();
    return;
  }
  state.pending = null;
  const b = bubble(res.message, 'bot', res.kind === 'error' ? 'error' : '');
  if (res.kind === 'error') showTranscriptEditor(state.lastText);
  await say(res.message, b);
}

function classifyYesNo(text) {
  const toks = text.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const no = toks.some((t) => NO.includes(t));
  const yes = toks.some((t) => YES.includes(t));
  if (no) return 'no';
  if (yes) return 'yes';
  return null;
}

async function listenConfirm() {
  setOrb('listening', 'say_yes_no');
  const r = await doListen();
  if (!state.proposal) return;
  if (!r) { setOrb('idle', 'say_yes_no'); return; }
  const ans = classifyYesNo(r.text);
  if (ans === 'yes') { bubble(r.text, 'user'); return applyProposal(); }
  if (ans === 'no') { bubble(r.text, 'user'); return cancelProposal(); }
  // Anything else is treated as a corrected command, replacing the proposal.
  state.proposal = null;
  return submitText(r.text, r.alternatives);
}

async function applyProposal() {
  const action = state.proposal;
  if (!action) return;
  state.proposal = null;
  resetPanels();
  try {
    const r = await api('/api/apply', { action, lang: L() });
    state.data = r.state;
    renderAll();
    flash(r.tx?.productId || r.tx?.customerId);
    const b = bubble(r.message, 'bot', r.ok ? 'done' : 'error');
    if (r.ok) toast(tr('saved'), true);
    await say(r.message, b);
  } catch (e) {
    bubble(e.message, 'bot', 'error');
    setOrb('idle', 'tap_to_speak');
  }
}

async function cancelProposal() {
  state.proposal = null;
  resetPanels();
  const r = await api('/api/cancel', { lang: L() });
  const b = bubble(r.message);
  await say(r.message, b);
}

async function undo() {
  const r = await api('/api/undo', { lang: L() });
  state.data = r.state;
  renderAll();
  toast(r.message);
  if (state.settings.speak) speak(r.message, speechLang());
}

// --------------------------------------------------------------- manual forms
function openForm(kind, preset = {}) {
  const { products, customers } = state.data;
  const titles = { add_stock: 'manual_add', sell_stock: 'manual_sell', check_stock: 'manual_check', credit_give: 'give_credit', credit_payment: 'take_payment' };
  $('#formTitle').textContent = tr(titles[kind]);
  const productSel = `<label for="fProduct">${esc(tr('product'))}</label><select id="fProduct" required>${products.map((p) => `<option value="${esc(p.id)}" ${p.id === preset.productId ? 'selected' : ''}>${esc(pname(p))} (${fmt(p.qty)} ${esc(unitL(p.unit))})</option>`).join('')}${kind === 'add_stock' ? `<option value="__new">${esc(tr('new_item'))}</option>` : ''}</select>
    <div id="fNewItemWrap" class="hidden"><label for="fItemName">${esc(tr('name'))}</label><input id="fItemName" autocomplete="off" />
    <label for="fUnit">${esc(tr('unit'))}</label><select id="fUnit">${Object.keys(UNIT_LABELS).map((u) => `<option value="${u}" ${u === 'piece' ? 'selected' : ''}>${esc(unitL(u))}</option>`).join('')}</select></div>`;
  const qty = `<label for="fQty">${esc(tr('quantity'))}</label><input id="fQty" type="number" inputmode="decimal" min="0.01" step="any" required />`;
  const customerSel = `<label for="fCustomer">${esc(tr('customer'))}</label><select id="fCustomer">${customers.filter((c) => kind === 'credit_give' || c.balance > 0).map((c) => `<option value="${esc(c.id)}" ${c.id === preset.customerId ? 'selected' : ''}>${esc(c.name)} — ₹${money(c.balance)}</option>`).join('')}${kind === 'credit_give' ? `<option value="__new">${esc(tr('new_customer'))}</option>` : ''}</select>
    <div id="fNewWrap" class="hidden"><label for="fNew">${esc(tr('name'))}</label><input id="fNew" autocomplete="off" /></div>`;
  const amount = `<label for="fAmount">${esc(tr('amount'))}</label><input id="fAmount" type="number" inputmode="numeric" min="1" step="any" required />`;
  $('#formFields').innerHTML = kind.startsWith('credit') ? customerSel + amount : productSel + (kind === 'check_stock' ? '' : qty);
  $('#manualForm').dataset.kind = kind;
  $('#formModal').classList.remove('hidden');
  const cs = $('#fCustomer');
  if (cs) {
    const sync = () => $('#fNewWrap').classList.toggle('hidden', cs.value !== '__new');
    cs.addEventListener('change', sync);
    sync();
  }
  const ps = $('#fProduct');
  if (ps) {
    const syncP = () => $('#fNewItemWrap').classList.toggle('hidden', ps.value !== '__new');
    ps.addEventListener('change', syncP);
    syncP();
  }
}

async function submitForm(e) {
  e.preventDefault();
  const kind = $('#manualForm').dataset.kind;
  let structured;
  if (kind.startsWith('credit')) {
    const cid = $('#fCustomer').value;
    const name = $('#fNew')?.value.trim();
    if (cid === '__new' && !name) return $('#fNew').focus();
    structured = { intent: kind, customerId: cid === '__new' ? null : cid, customerName: cid === '__new' ? name : null, amount: Number($('#fAmount').value) };
  } else if ($('#fProduct').value === '__new') {
    const name = $('#fItemName').value.trim();
    if (!name) return $('#fItemName').focus();
    structured = { intent: 'add_stock', productId: null, productName: name, unit: $('#fUnit').value, quantity: Number($('#fQty').value) };
  } else {
    structured = { intent: kind, productId: $('#fProduct').value, quantity: kind === 'check_stock' ? null : Number($('#fQty').value) };
  }
  $('#formModal').classList.add('hidden');
  $('#voiceSheet').classList.remove('hidden');
  resetPanels();
  state.greeted = true;
  await submitStructured(structured);
}

// ------------------------------------------------------------------- events
function chooseLang(code) {
  state.lang = code;
  store.set('lang', code);
  state.noVoiceWarned = false;
  $('#onboard').classList.add('hidden');
  renderAll();
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, [data-check]');
  if (!t) return;
  if (t.dataset.lang) return chooseLang(t.dataset.lang);
  if (t.dataset.view) return setView(t.dataset.view);
  if (t.dataset.manual) return openForm(t.dataset.manual);
  if (t.dataset.khata) return openForm(t.dataset.khata);
  if (t.dataset.pay) return openForm('credit_payment', { customerId: t.dataset.pay });
  if (t.dataset.check) { $('#voiceSheet').classList.remove('hidden'); state.greeted = true; return submitStructured({ intent: 'check_stock', productId: t.dataset.check }); }
  if (t.dataset.order) {
    const p = state.data.products.find((x) => x.id === t.dataset.order);
    $('#voiceSheet').classList.remove('hidden'); state.greeted = true;
    return submitStructured({ intent: 'restock', productId: p.id, quantity: p.suggest });
  }
  if (t.dataset.threshold) {
    const p = state.data.products.find((x) => x.id === t.dataset.threshold);
    const v = prompt(`${pname(p)} — ${tr('threshold')} (${unitL(p.unit)})`, p.threshold);
    if (v === null || !(Number(v) >= 0)) return;
    const r = await api('/api/products/threshold', { productId: p.id, threshold: Number(v) });
    state.data = r.state; renderAll(); return;
  }
  if (t.dataset.choice) { stopListening(); return submitStructured({ ...state.pending, intent: t.dataset.choice }); }
  if (t.dataset.example) { stopListening(); return submitText(t.dataset.example); }
  if (t.dataset.close !== undefined) { $('#formModal').classList.add('hidden'); }
});

$('#micFab').addEventListener('click', openSheet);
$('#sheetClose').addEventListener('click', closeSheet);
$('#voiceSheet').addEventListener('click', (e) => { if (e.target.id === 'voiceSheet') closeSheet(); });
$('#formModal').addEventListener('click', (e) => { if (e.target.id === 'formModal') $('#formModal').classList.add('hidden'); });
$('#micAgain').addEventListener('click', () => { stopSpeaking(); state.proposal ? listenConfirm() : listenCommand(); });
$('#orb').addEventListener('click', () => { stopSpeaking(); state.proposal ? listenConfirm() : listenCommand(); });
$('#retryBtn').addEventListener('click', () => { stopSpeaking(); listenCommand(); });
$('#useTranscript').addEventListener('click', () => { const v = $('#transcript').value.trim(); if (v) { stopListening(); submitText(v); } });
$('#transcript').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#useTranscript').click(); } });
$('#typeBtn').addEventListener('click', () => { stopListening(); setOrb('idle', ''); showTranscriptEditor(''); });
$('#yesBtn').addEventListener('click', () => { stopListening(); stopSpeaking(); applyProposal(); });
$('#noBtn').addEventListener('click', () => { stopListening(); stopSpeaking(); cancelProposal(); });
$('#editBtn').addEventListener('click', () => { stopListening(); stopSpeaking(); state.proposal = null; resetPanels(); showTranscriptEditor(state.lastText); });
$('#manualForm').addEventListener('submit', submitForm);
$('#search').addEventListener('input', renderStock);
$('#undoBtn').addEventListener('click', undo);
$('#toast').addEventListener('click', (e) => { if (e.target.id === 'toastUndo') { $('#toast').classList.add('hidden'); undo(); } });
$('#clearOrders').addEventListener('click', async () => { const r = await api('/api/orders/clear', {}); state.data = r.state; renderAll(); });
$('#resetBtn').addEventListener('click', async () => { if (!confirm(tr('reset_confirm'))) return; const r = await api('/api/reset', {}); state.data = r.state; renderAll(); });
$('#langChip').addEventListener('click', () => { renderSettings(); $('#onboard').classList.remove('hidden'); });
[['#optQuick', 'quick'], ['#optAutoListen', 'autoListen'], ['#optSpeak', 'speak']].forEach(([sel, key]) => {
  $(sel).addEventListener('change', (e) => { state.settings[key] = e.target.checked; store.set(key, e.target.checked); });
});
if (ttsSupported) speechSynthesis.addEventListener?.('voiceschanged', renderSettings);

(async function init() {
  try { state.data = await api('/api/state'); } catch (e) { toast(`Server error: ${e.message}`); }
  const urlLang = new URLSearchParams(location.search).get('lang');
  if (LANGS.some((l) => l.code === urlLang)) { state.lang = urlLang; store.set('lang', urlLang); }
  renderAll();
  const hashView = location.hash.slice(1);
  if (['stock', 'khata', 'history', 'settings'].includes(hashView)) setView(hashView);
  if (!state.lang) $('#onboard').classList.remove('hidden');
})();

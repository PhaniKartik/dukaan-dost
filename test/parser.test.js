import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-test-'));
const { parseCommand } = await import('../server/parser.js');
const { seed } = await import('../server/store.js');
const { handleCommand, applyAction, applyBatch, undoLast } = await import('../server/engine.js');
const { classifyYesNo } = await import('../src/utils.js');

const db = seed();
const cases = [
  // [sentence, intent, productId, quantity, customerId, amount]
  ['Aaj 20 rice bags aaye hain', 'add_stock', 'rice', 20],
  ['5 biscuit boxes sell ho gaye', 'sell_stock', 'biscuit', 5],
  ['5 biscuit packets bech diye', 'sell_stock', 'biscuit', 5],
  ['Sugar kitna bacha hai?', 'check_stock', 'sugar', null],
  ['How much stock of sugar is remaining?', 'check_stock', 'sugar', null],
  ['10 oil packets order karne hain', 'restock', 'oil', 10],
  ['Soap ka stock 30 hai', 'set_stock', 'soap', 30],
  ['आज 20 चावल की बोरी आई', 'add_stock', 'rice', 20],
  ['5 पैकेट बिस्कुट बेच दिए', 'sell_stock', 'biscuit', 5],
  ['चीनी कितनी बची है', 'check_stock', 'sugar', null],
  ['20 బియ్యం బస్తాలు వచ్చాయి', 'add_stock', 'rice', 20],
  ['5 బిస్కెట్ ప్యాకెట్లు అమ్మాను', 'sell_stock', 'biscuit', 5],
  ['చక్కెర ఎంత మిగిలి ఉంది', 'check_stock', 'sugar', null],
  ['20 biyyam bastalu vachayi', 'add_stock', 'rice', 20],
  ['kya khatam ho raha hai', 'low_stock', null, null],
  ['what is running low', 'low_stock', null, null],
  ['20 அரிசி மூட்டை வந்தது', 'add_stock', 'rice', 20],
  ['20 ಅಕ್ಕಿ ಚೀಲ ಬಂತು', 'add_stock', 'rice', 20],
  ['१० किलो दाल आई', 'add_stock', 'dal', 10],
];
for (const [s, intent, productId, quantity] of cases) {
  test(`stock: ${s}`, () => {
    const p = parseCommand(s, db);
    assert.equal(p.intent, intent, JSON.stringify(p));
    assert.equal(p.productId, productId);
    assert.equal(p.quantity, quantity);
  });
}

const credit = [
  // [sentence, intent, customerId, newName, amount]
  ['Ramesh ne 500 udhaar liya', 'credit_give', 'ramesh', null, 500],
  ['रमेश को 500 रुपये उधार दिए', 'credit_give', 'ramesh', null, 500],
  ['Lakshmi ne 200 jama kiye', 'credit_payment', 'lakshmi', null, 200],
  ['लक्ष्मी ने 200 रुपये दिए', 'credit_payment', 'lakshmi', null, 200],
  ['Ramesh ka kitna baaki hai', 'credit_check', 'ramesh', null, null],
  ['రమేష్ 300 అప్పు తీసుకున్నాడు', 'credit_give', 'ramesh', null, 300],
  ['లక్ష్మి 500 కట్టింది', 'credit_payment', 'lakshmi', null, 500],
  ['లక్ష్మి బాకీ ఎంత', 'credit_check', 'lakshmi', null, null],
  ['Raju ko 250 udhaar', 'credit_give', null, 'Raju', 250],
  ['total udhaar kitna hai', 'credit_check', null, null, null],
  ['Fatima paid 100 rupees', 'credit_payment', 'fatima', null, 100],
];
for (const [s, intent, customerId, newName, amount] of credit) {
  test(`khata: ${s}`, () => {
    const p = parseCommand(s, db);
    assert.equal(p.intent, intent, JSON.stringify(p));
    assert.equal(p.customerId, customerId);
    if (newName) assert.equal(p.customerName, newName);
    assert.equal(p.amount, amount);
  });
}

test('ambiguous product + number asks whether it came in or was sold', async () => {
  const r = await handleCommand({ text: '10 sugar', lang: 'en' }, db);
  assert.equal(r.kind, 'ask');
  const r2 = await handleCommand({ text: 'sold', lang: 'en', context: r.context }, db);
  assert.equal(r2.kind, 'confirm');
  assert.equal(r2.action.type, 'stock_sell');
  assert.equal(r2.action.qty, 10);
});

test('missing quantity then a bare number answer', async () => {
  const r = await handleCommand({ text: 'chawal aaya', lang: 'hi' }, db);
  assert.equal(r.kind, 'ask');
  const r2 = await handleCommand({ text: '15', lang: 'hi', context: r.context }, db);
  assert.equal(r2.action.type, 'stock_add');
  assert.equal(r2.action.qty, 15);
});

test('missing product then the product name answer', async () => {
  const r = await handleCommand({ text: '12 bech diye', lang: 'hi' }, db);
  assert.equal(r.kind, 'ask');
  const r2 = await handleCommand({ text: 'sabun', lang: 'hi', context: r.context }, db);
  assert.equal(r2.action?.type, 'stock_sell', JSON.stringify(r2));
  assert.equal(r2.action.productId, 'soap');
});

test('cannot sell more than in stock', async () => {
  const r = await handleCommand({ text: '500 soap beche', lang: 'en' }, db);
  assert.equal(r.kind, 'error');
});

test('apply + undo round-trip for stock and new customer credit', async () => {
  const local = seed();
  const before = local.products.find((p) => p.id === 'rice').qty;
  const r = await handleCommand({ text: '20 rice bags aaye', lang: 'en' }, local);
  applyAction(r.action, 'en', local);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, before + 20);
  undoLast('en', local);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, before);

  const c = await handleCommand({ text: 'Raju ko 250 udhaar', lang: 'en' }, local);
  applyAction(c.action, 'en', local);
  assert.equal(local.customers.find((x) => x.name === 'Raju').balance, 250);
  undoLast('en', local);
  assert.equal(local.customers.find((x) => x.name === 'Raju'), undefined);
});

test('new customer names are recorded by voice, even when they look like keywords', async () => {
  const names = [
    ['Kamala ne 300 udhaar liya', 'Kamala', 300], // starts like "kam" (low stock)
    ['Payal ne 200 udhaar liya', 'Payal', 200], // starts like "pay" - must stay credit, not payment
    ['Jamal ko 400 udhaar diya', 'Jamal', 400], // starts like "jama"
    ['Udhay ne 600 udhaar liya', 'Udhay', 600], // starts like "udh"
    ['Dalbir ne 300 udhaar liya', 'Dalbir', 300], // starts like the product "dal"
    ['Rameshwar ne 200 udhaar liya', 'Rameshwar', 200], // not the existing Ramesh
    ['Das ne 300 udhaar liya', 'Das', 300], // also the number ten
    ['Ravi Kumar ne 500 udhaar liya', 'Ravi Kumar', 500],
    ['Gupta uncle ne 300 udhaar liya', 'Gupta', 300],
    ['Owen took 500 on credit', 'Owen', 500],
    ['Give credit of 500 to Anil', 'Anil', 500],
    ['कमला ने 300 उधार लिया', 'कमला', 300],
    ['రాజుకి 300 అప్పు ఇచ్చాను', 'రాజు', 300],
    ['ರಾಜುಗೆ 500 ಸಾಲ ಕೊಟ್ಟೆ', 'ರಾಜು', 500],
  ];
  for (const [text, name, amount] of names) {
    const r = await handleCommand({ text, lang: 'en' }, seed());
    assert.equal(r.kind, 'confirm', text);
    assert.equal(r.action.type, 'credit_give', text);
    assert.equal(r.action.customerId, null, text);
    assert.equal(r.action.customerName, name, text);
    assert.equal(r.action.amount, amount, text);
  }
  const known = await handleCommand({ text: 'Rameshji ne 200 udhaar liya', lang: 'en' }, seed());
  assert.equal(known.action.customerId, 'ramesh');
});

test('a bare name answers "Which customer?"', async () => {
  const local = seed();
  const q = await handleCommand({ text: '300 udhaar likho', lang: 'en' }, local);
  assert.equal(q.kind, 'ask');
  const a = await handleCommand({ text: 'Kamala', lang: 'en', context: q.context }, local);
  assert.equal(a.action?.type, 'credit_give');
  assert.equal(a.action.customerName, 'Kamala');
  assert.equal(a.action.amount, 300);
  const no = await handleCommand({ text: 'nahi', lang: 'en', context: q.context }, local);
  assert.equal(no.kind, 'ask');
});

test('a voice-created customer is recognised afterwards', async () => {
  const local = seed();
  const c = await handleCommand({ text: 'Ravi Kumar ne 500 udhaar liya', lang: 'en' }, local);
  applyAction(c.action, 'en', local);
  const pay = await handleCommand({ text: 'Ravi ne 200 jama kiye', lang: 'en' }, local);
  assert.equal(pay.action?.type, 'credit_pay');
  assert.equal(pay.action.customerId, 'ravi-kumar');
  const due = await handleCommand({ text: 'Ravi Kumar ka kitna baaki hai', lang: 'en' }, local);
  assert.match(due.message, /500/);
});

test('unknown names are not mixed up with the whole shop', async () => {
  const due = await handleCommand({ text: 'Kiran ka kitna baaki hai', lang: 'en' }, seed());
  assert.match(due.message, /Kiran is not in your khata/);
  const pay = await handleCommand({ text: 'Payal ne 200 jama kiye', lang: 'en' }, seed());
  assert.equal(pay.kind, 'error');
});

test('new product is offered for creation', async () => {
  const r = await handleCommand({ text: '12 maggi packet aaye', lang: 'en' }, db);
  assert.equal(r.kind, 'confirm');
  assert.equal(r.action.type, 'product_create');
  assert.equal(r.action.name, 'Maggi');
  assert.equal(r.action.unit, 'packet');
});

test('alternatives rescue a misheard first transcript', async () => {
  const r = await handleCommand({ text: 'hello there', alternatives: ['5 soap beche'], lang: 'en' }, db);
  assert.equal(r.action?.type, 'stock_sell');
});

test('compound stock list parses multiple items and batch undo reverses all', async () => {
  const local = seed();
  const riceBefore = local.products.find((p) => p.id === 'rice').qty;
  const sugarBefore = local.products.find((p) => p.id === 'sugar').qty;
  const oilBefore = local.products.find((p) => p.id === 'oil').qty;

  const r = await handleCommand({ text: '20 rice bags, 10 kg sugar, and 5 oil packets came in', lang: 'en' }, local);
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 3);
  assert.deepEqual(r.actions.map((a) => [a.type, a.productId, a.qty]), [
    ['stock_add', 'rice', 20],
    ['stock_add', 'sugar', 10],
    ['stock_add', 'oil', 5],
  ]);

  const applied = applyBatch(r.actions, 'en', local);
  assert.equal(applied.ok, true);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, riceBefore + 20);
  assert.equal(local.products.find((p) => p.id === 'sugar').qty, sugarBefore + 10);
  assert.equal(local.products.find((p) => p.id === 'oil').qty, oilBefore + 5);

  const undone = undoLast('en', local);
  assert.equal(undone.ok, true);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, riceBefore);
  assert.equal(local.products.find((p) => p.id === 'sugar').qty, sugarBefore);
  assert.equal(local.products.find((p) => p.id === 'oil').qty, oilBefore);
});

test('compound sale + credit in one utterance', async () => {
  const local = seed();
  const r = await handleCommand({ text: 'Sold 2 oil packets and 5 biscuits, Lakshmi took 150 udhaar', lang: 'en' }, local);
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 3);
  assert.deepEqual(r.actions.map((a) => [a.type, a.productId || a.customerId, a.qty ?? a.amount]), [
    ['stock_sell', 'oil', 2],
    ['stock_sell', 'biscuit', 5],
    ['credit_give', 'lakshmi', 150],
  ]);
});

test('mid-sentence self-correction resolves offline with correction summary', async () => {
  const r1 = await handleCommand({ text: '10 sugar, nahi, 15 sugar aaya', lang: 'en' }, seed());
  assert.equal(r1.kind, 'confirm');
  assert.equal(r1.action.type, 'stock_add');
  assert.equal(r1.action.productId, 'sugar');
  assert.equal(r1.action.qty, 15);
  assert.ok(r1.corrections.length > 0);

  const r2 = await handleCommand({ text: 'Ramesh took 300 udhaar, wait no, Suresh', lang: 'en' }, seed());
  assert.equal(r2.kind, 'confirm');
  assert.equal(r2.action.type, 'credit_give');
  assert.equal(r2.action.customerId, 'suresh');
  assert.equal(r2.action.amount, 300);
  assert.ok(r2.corrections.some((c) => c.includes('Ramesh') && c.includes('Suresh')));
});

test('spoken undo intent returns undo kind', async () => {
  const r1 = await handleCommand({ text: 'undo', lang: 'en' }, db);
  assert.equal(r1.kind, 'undo');
  const r2 = await handleCommand({ text: 'pichla hatao', lang: 'hi' }, db);
  assert.equal(r2.kind, 'undo');
});

test('AI fallback handles complex self-corrected compound speech', async () => {
  const mockAi = async () => ({
    actions: [
      { intent: 'sell_stock', text: 'x', productId: 'sugar', productName: null, quantity: 3, unit: 'kg', customerId: null, customerName: null, amount: null, confidence: 0.8, source: 'ai' },
      { intent: 'credit_give', text: 'x', productId: null, productName: null, quantity: null, unit: null, customerId: 'suresh', customerName: null, amount: 200, confidence: 0.8, source: 'ai' },
    ],
    corrections: ['2kg -> 3kg', 'Ramesh -> Suresh'],
  });
  const r = await handleCommand(
    { text: 'Ramesh took 2kg sugar wait no 3kg sugar sorry Suresh add 200', lang: 'en' },
    seed(),
    { aiParse: mockAi }
  );
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 2);
  assert.deepEqual(r.corrections, ['2kg -> 3kg', 'Ramesh -> Suresh']);
  assert.equal(r.risky, true);
});

test('customer-took-items + owes compounds and links who took what', async () => {
  const local = seed();
  const biscuitBefore = local.products.find((p) => p.id === 'biscuit').qty;
  const r = await handleCommand({ text: 'Divya took 5 biscuit packets and owes 200 rupees', lang: 'en' }, local);
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 2);
  assert.deepEqual(r.actions[0], {
    type: 'stock_sell',
    productId: 'biscuit',
    qty: 5,
    customerId: null,
    customerName: 'Divya',
    text: 'Divya took 5 biscuit packets',
    source: 'rules',
  });
  assert.equal(r.actions[1].type, 'credit_give');
  assert.equal(r.actions[1].customerName, 'Divya');
  assert.equal(r.actions[1].amount, 200);

  const applied = applyBatch(r.actions, 'en', local);
  assert.equal(applied.ok, true);
  assert.equal(local.products.find((p) => p.id === 'biscuit').qty, biscuitBefore - 5);
  const divya = local.customers.find((c) => c.name === 'Divya');
  assert.equal(divya.balance, 200);
  // stock_sell tx should be linked to the newly created Divya customerId
  assert.equal(applied.txs[0].customerId, divya.id);

  // Undo should restore biscuit stock and remove Divya cleanly
  const undone = undoLast('en', local);
  assert.equal(undone.ok, true);
  assert.equal(local.products.find((p) => p.id === 'biscuit').qty, biscuitBefore);
  assert.equal(local.customers.find((c) => c.name === 'Divya'), undefined);
});

test('customer has bought + misheard owes/ohms Rs 200 compounds correctly', async () => {
  const local = seed();
  const r1 = await handleCommand({ text: 'Divya has bought 5 biscuit packets and ohms Rs 200', lang: 'en' }, local);
  assert.equal(r1.kind, 'confirm');
  assert.equal(r1.actions.length, 2);
  assert.equal(r1.actions[0].type, 'stock_sell');
  assert.equal(r1.actions[0].productId, 'biscuit');
  assert.equal(r1.actions[0].qty, 5);
  assert.equal(r1.actions[0].customerName, 'Divya');
  assert.equal(r1.actions[1].type, 'credit_give');
  assert.equal(r1.actions[1].customerName, 'Divya');
  assert.equal(r1.actions[1].amount, 200);

  const r2 = await handleCommand({ text: 'no I said Divya has bought 5 biscuit packets and she owes Rs 200 to me', lang: 'en' }, local);
  assert.equal(r2.kind, 'confirm');
  assert.equal(r2.actions.length, 2);
  assert.equal(r2.actions[0].type, 'stock_sell');
  assert.equal(r2.actions[0].customerName, 'Divya');
  assert.equal(r2.actions[1].type, 'credit_give');
  assert.equal(r2.actions[1].customerName, 'Divya');
  assert.equal(r2.actions[1].amount, 200);
});

test('aiFirst uses AI as primary NLU and falls back to offline rules on error', async () => {
  let calls = 0;
  const primaryAi = async () => {
    calls++;
    return {
      actions: [
        { intent: 'sell_stock', text: 'x', productId: 'biscuit', productName: null, quantity: 5, unit: 'packet', customerId: null, customerName: 'Divya', amount: null, confidence: 0.85, source: 'ai' },
      ],
      corrections: [],
    };
  };
  const r1 = await handleCommand({ text: '5 biscuit packets sold', lang: 'en' }, seed(), { aiParse: primaryAi, aiFirst: true });
  assert.equal(calls, 1);
  assert.equal(r1.kind, 'confirm');
  assert.equal(r1.action.type, 'stock_sell');
  assert.equal(r1.risky, false); // routine AI-parsed action stays fast in Counter/Quick mode

  const failingAi = async () => { throw new Error('network down'); };
  const r2 = await handleCommand({ text: '20 rice bags aaye', lang: 'en' }, seed(), { aiParse: failingAi, aiFirst: true });
  assert.equal(r2.kind, 'confirm');
  assert.equal(r2.action.type, 'stock_add');
  assert.equal(r2.action.productId, 'rice');
  assert.equal(r2.action.qty, 20);
});

test('confidence-gated hybrid skips AI on high-confidence commands and escalates on low-confidence/complex ones', async () => {
  let aiCalls = 0;
  const spyAi = async (text) => {
    aiCalls++;
    if (text.includes('why')) {
      return { actions: [{ intent: 'unknown' }], corrections: [], provider: 'gemini' };
    }
    return {
      actions: [
        { intent: 'sell_stock', text, productId: 'biscuit', productName: null, quantity: 5, unit: 'packet', customerId: null, customerName: 'Divya', amount: null, confidence: 0.85, source: 'ai' },
        { intent: 'credit_give', text, productId: null, productName: null, quantity: null, unit: null, customerId: null, customerName: 'Divya', amount: 200, confidence: 0.85, source: 'ai' },
      ],
      corrections: [],
      provider: 'gemini',
    };
  };

  // High-confidence simple commands stay local (0 AI calls)
  const simple1 = await handleCommand({ text: '20 rice bags came in', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 0);
  assert.equal(simple1.meta.engine, 'rules');
  assert.equal(simple1.action.type, 'stock_add');

  const simple2 = await handleCommand({ text: 'Ramesh ne 500 udhaar liya', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 0);
  assert.equal(simple2.meta.engine, 'rules');
  assert.equal(simple2.action.type, 'credit_give');

  // Exact "10 sugar" disambiguation also stays fast and local
  const ambig = await handleCommand({ text: '10 sugar', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 0);
  assert.equal(ambig.kind, 'ask');

  // Low-confidence leftover-word complaint escalates to Gemini and does NOT accidentally add stock
  const complaint = await handleCommand({ text: 'but why did you add 5 biscuits', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 1);
  assert.equal(complaint.kind, 'error');
  assert.equal(complaint.meta.engine, 'ai');
  assert.equal(complaint.meta.mode, 'fallback');

  // Compound / new-customer utterance escalates to Gemini
  const compound = await handleCommand({ text: 'Divya bought 5 biscuit packets and owes 200', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 2);
  assert.equal(compound.kind, 'confirm');
  assert.equal(compound.actions.length, 2);
  assert.equal(compound.meta.engine, 'ai');
  assert.equal(compound.meta.mode, 'fallback');
});

test('filler words like "Um" stay on the fast offline path', async () => {
  let aiCalls = 0;
  const spyAi = async () => { aiCalls++; return null; };
  const r = await handleCommand({ text: 'Um, 20 rice bags came in', lang: 'en' }, seed(), { aiParse: spyAi });
  assert.equal(aiCalls, 0);
  assert.equal(r.kind, 'confirm');
  assert.equal(r.meta.engine, 'rules');
  assert.equal(r.action.type, 'stock_add');
  assert.equal(r.action.qty, 20);
});

test('leading negation like "do not add 10 bags of rice" never triggers a stock write', async () => {
  const r1 = await handleCommand({ text: 'do not add 10 bags of rice', lang: 'en' }, seed());
  assert.equal(r1.kind, 'error');
  const r2 = await handleCommand({ text: 'do not at 10 bags of rice', lang: 'en' }, seed());
  assert.equal(r2.kind, 'error');
});

test('classifyYesNo handles repeated no/yes and explicit cancel phrases', () => {
  assert.equal(classifyYesNo('no no no no no'), 'no');
  assert.equal(classifyYesNo('haan haan haan haan'), 'yes');
  assert.equal(classifyYesNo('do not add 10 bags of rice'), 'no');
  assert.equal(classifyYesNo('do not at 10 bags of rice'), 'no');
  assert.equal(classifyYesNo('no I said Divya bought 5 biscuit packets and owes 200'), null);
});

test('filler + repair (", oh sorry 6 biscuit packets") resolves offline and with AI batch', async () => {
  const local = seed();
  const r = await handleCommand(
    { text: 'Divya has bought 5 biscuit packets, oh sorry 6 biscuit packets and owes 200 rupees', lang: 'en' },
    local
  );
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 2);
  assert.equal(r.actions[0].type, 'stock_sell');
  assert.equal(r.actions[0].productId, 'biscuit');
  assert.equal(r.actions[0].qty, 6);
  assert.equal(r.actions[0].customerName, 'Divya');
  assert.equal(r.actions[1].type, 'credit_give');
  assert.equal(r.actions[1].customerName, 'Divya');
  assert.equal(r.actions[1].amount, 200);
  assert.ok(r.corrections.some((c) => c.includes('5') && c.includes('6')));
});

test('"no no" self-correction + misheard "rise" -> rice resolves offline', async () => {
  const r = await handleCommand(
    { text: 'Divya has bought 10 biscuit packets no no 20 rise bags and she owes me Rs 1000', lang: 'en' },
    seed()
  );
  assert.equal(r.kind, 'confirm');
  assert.equal(r.actions.length, 2);
  assert.equal(r.actions[0].type, 'stock_sell');
  assert.equal(r.actions[0].productId, 'rice');
  assert.equal(r.actions[0].qty, 20);
  assert.equal(r.actions[0].customerName, 'Divya');
  assert.equal(r.actions[1].type, 'credit_give');
  assert.equal(r.actions[1].customerName, 'Divya');
  assert.equal(r.actions[1].amount, 1000);
  assert.ok(r.corrections.some((c) => c.includes('Biscuits') && c.includes('Rice')));
});

test('supplier purchase + payable compounds in English and Hinglish, applies, pays, and undoes cleanly', async () => {
  const local = seed();
  const riceBefore = local.products.find((p) => p.id === 'rice').qty;

  const r1 = await handleCommand(
    { text: 'I have taken 20 rice bags from SR agencies and I need to pay them 10,000.', lang: 'en' },
    local
  );
  assert.equal(r1.kind, 'confirm');
  assert.equal(r1.actions.length, 2);
  assert.equal(r1.actions[0].type, 'stock_add');
  assert.equal(r1.actions[0].productId, 'rice');
  assert.equal(r1.actions[0].qty, 20);
  assert.equal(r1.actions[0].supplierName, 'Sr Agencies');
  assert.equal(r1.actions[1].type, 'payable_give');
  assert.equal(r1.actions[1].supplierName, 'Sr Agencies');
  assert.equal(r1.actions[1].amount, 10000);

  const applied = applyBatch(r1.actions, 'en', local);
  assert.equal(applied.ok, true);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, riceBefore + 20);
  const supp = local.suppliers.find((s) => s.name === 'Sr Agencies');
  assert.ok(supp);
  assert.equal(supp.balance, 10000);
  assert.equal(applied.txs[0].supplierId, supp.id);

  // Pay supplier partially
  const pay = await handleCommand({ text: 'I paid SR Agencies 4000', lang: 'en' }, local);
  assert.equal(pay.kind, 'confirm');
  assert.equal(pay.action.type, 'payable_pay');
  assert.equal(pay.action.supplierId, supp.id);
  assert.equal(pay.action.amount, 4000);
  applyAction(pay.action, 'en', local);
  assert.equal(supp.balance, 6000);

  // Undo payment, then batch undo supplier purchase
  undoLast('en', local);
  assert.equal(supp.balance, 10000);
  undoLast('en', local);
  assert.equal(local.products.find((p) => p.id === 'rice').qty, riceBefore);
  assert.equal(local.suppliers.find((s) => s.name === 'Sr Agencies'), undefined);

  // Hinglish compound phrasing
  const r2 = await handleCommand(
    { text: 'Maine 20 kilo rice packets Udhar liye SR Regency se aur unko 10000 dena hai', lang: 'en' },
    seed()
  );
  assert.equal(r2.kind, 'confirm');
  assert.equal(r2.actions.length, 2);
  assert.equal(r2.actions[0].type, 'stock_add');
  assert.equal(r2.actions[0].productId, 'rice');
  assert.equal(r2.actions[0].qty, 20);
  assert.equal(r2.actions[1].type, 'payable_give');
  assert.equal(r2.actions[1].supplierName, 'Sr Regency');
  assert.equal(r2.actions[1].amount, 10000);
});

test('additive "another" / "more" commands sum existing customer and supplier balances', async () => {
  const local = seed();
  local.customers.push({ id: 'divya', name: 'Divya', balance: 200, aliases: ['divya'] });
  local.suppliers.push({ id: 'sr-agencies', name: 'SR Agencies', balance: 10000, aliases: ['sr agencies'] });

  const c = await handleCommand({ text: 'Divya owes another 200 rupees', lang: 'en' }, local);
  assert.equal(c.kind, 'confirm');
  assert.equal(c.action.type, 'credit_give');
  assert.equal(c.action.customerId, 'divya');
  assert.equal(c.action.amount, 200);
  assert.match(c.message, /200\s*→\s*₹400/);
  applyAction(c.action, 'en', local);
  assert.equal(local.customers.find((x) => x.id === 'divya').balance, 400);

  const s = await handleCommand({ text: 'another 10000 to SR Agencies', lang: 'en' }, local);
  assert.equal(s.kind, 'confirm');
  assert.equal(s.action.type, 'payable_give');
  assert.equal(s.action.supplierId, 'sr-agencies');
  assert.equal(s.action.amount, 10000);
  assert.match(s.message, /10,000\s*→\s*₹20,000/);
  applyAction(s.action, 'en', local);
  assert.equal(local.suppliers.find((x) => x.id === 'sr-agencies').balance, 20000);

  const bareAnother = await handleCommand({ text: 'another 200 rupees', lang: 'en' }, local);
  assert.equal(bareAnother.kind, 'ask');
  assert.equal(bareAnother.context.ask, 'customer');
});

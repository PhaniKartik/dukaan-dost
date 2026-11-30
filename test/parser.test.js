import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-test-'));
const { parseCommand } = await import('../server/parser.js');
const { seed } = await import('../server/store.js');
const { handleCommand, applyAction, undoLast } = await import('../server/engine.js');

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

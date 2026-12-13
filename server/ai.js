// Primary AI NLU engine using Google Gemini when GEMINI_API_KEY (or GOOGLE_API_KEY)
// is configured. The offline rule parser (parser.js) acts as the instant backup.
import { GoogleGenAI } from '@google/genai';

try { process.loadEnvFile?.(); } catch { /* .env is optional */ }

const GEMINI_KEY = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
export const geminiEnabled = Boolean(GEMINI_KEY) && !/^your|placeholder|xxx/i.test(GEMINI_KEY);
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export const aiEnabled = geminiEnabled;
export const aiProviderLabel = geminiEnabled ? 'Gemini' : 'Offline';

const geminiClient = geminiEnabled
  ? new GoogleGenAI({ apiKey: GEMINI_KEY, httpOptions: { timeout: 10_000 } })
  : null;

const INTENTS = [
  'add_stock',
  'sell_stock',
  'check_stock',
  'set_stock',
  'restock',
  'low_stock',
  'credit_give',
  'credit_payment',
  'credit_check',
  'payable_give',
  'payable_payment',
  'payable_check',
  'undo',
  'unknown',
];
const UNITS = ['', 'bag', 'kg', 'litre', 'packet', 'box', 'piece'];

const ACTION_SCHEMA = {
  type: 'object',
  required: ['intent', 'product_id', 'new_product_name', 'quantity', 'unit', 'customer_id', 'new_customer_name', 'supplier_id', 'new_supplier_name', 'amount'],
  properties: {
    intent: { type: 'string', enum: INTENTS },
    product_id: { type: 'string', description: 'id of an existing product, or "" if none' },
    new_product_name: { type: 'string', description: 'name of a product not in the list (only for add_stock), else ""' },
    quantity: { type: 'number', description: 'stock quantity, 0 if not said' },
    unit: { type: 'string', enum: UNITS },
    customer_id: { type: 'string', description: 'id of an existing customer, or "" if none' },
    new_customer_name: { type: 'string', description: 'customer name not in the list, in Latin letters, else ""' },
    supplier_id: { type: 'string', description: 'id of an existing supplier, or "" if none' },
    new_supplier_name: { type: 'string', description: 'supplier/wholesaler name not in the list, in Latin letters, else ""' },
    amount: { type: 'number', description: 'rupee amount for credit/payable entries, 0 if not said' },
  },
};

const SCHEMA = {
  type: 'object',
  required: ['actions', 'corrections'],
  properties: {
    actions: {
      type: 'array',
      description: '1 or more final resolved actions from the utterance (after resolving any mid-sentence self-corrections).',
      items: ACTION_SCHEMA,
    },
    corrections: {
      type: 'array',
      description: 'Short descriptions of any mid-sentence self-corrections made by the speaker (e.g. "2kg -> 3kg", "Ramesh -> Suresh"), or [] if none.',
      items: { type: 'string' },
    },
  },
};

const SYSTEM = `You convert one spoken utterance from an Indian shopkeeper into structured inventory or credit-ledger (khata/udhaar) actions.
Speech may be Hindi, Telugu, Tamil, Kannada or English, mixed freely, in native script or romanised, and may contain speech-recognition errors (like "ohms"/"os"/"o's" for "owes", "boat"/"but" for "bought", "eat" for "eight", "find" for "five", "detect" for "deduct", "at" for "add"), filler words, compound multi-item requests, or mid-sentence self-corrections.
Intents:
- Inventory: add_stock (shopkeeper restocked/received/bought goods for shop), sell_stock (customer bought/took goods or shopkeeper sold goods), check_stock (how much is left), set_stock (stock is exactly N), restock (add to order list), low_stock (what is running out).
- Customer Khata (money customers owe shopkeeper): credit_give (customer took goods/money on credit or owes shopkeeper), credit_payment (customer paid shopkeeper back), credit_check (how much a customer or all customers owe).
- Supplier Payables (money shopkeeper owes a wholesaler/agency/supplier): payable_give (shopkeeper took goods from a supplier or needs to pay/owes a supplier), payable_payment (shopkeeper paid money back to a supplier), payable_check (how much shopkeeper owes a supplier or all suppliers).
- Other: undo (revert/delete the last entry), unknown.
Rules:
1. Self-corrections: If the speaker corrects themselves mid-sentence (e.g. "2kg sugar wait no 3kg", "Ramesh sorry Suresh", "10 packets nahi 20 packets"), output ONLY the final corrected values in actions and briefly summarize each change in corrections (e.g. "2kg -> 3kg").
2. Compound customer sale on credit: If a customer takes/buys items AND owes money (e.g. "Divya has bought 5 biscuit packets and owes Rs 200", or "Sold 2 oil packets and 5 biscuits, put 150 on Lakshmi's khata"), output BOTH a sell_stock action for each item (with customer_id/new_customer_name set!) AND a credit_give action for the amount owed.
3. Compound supplier purchase on credit: If the shopkeeper took/bought/received goods FROM a supplier/agency AND owes/needs to pay them money (e.g. "I took 20 rice bags from SR Agencies and I need to pay them 10000", or "Maine 20 rice packets Udhar liye SR Regency se aur unko 10000 dena hai"), output BOTH an add_stock action for each item (with supplier_id/new_supplier_name set!) AND a payable_give action for the amount the shopkeeper owes that supplier. Do NOT put the supplier in customer_id/new_customer_name or credit_give.
4. Additive / incremental entries ("another", "more", "add", or bare amount with an existing party): All credit_give and payable_give amounts are ADDED to the existing balance. When a speaker says "Divya another 200", "Divya owes 200", "Divya 200", or "add 200 to Divya", return credit_give (NOT credit_check!). When a speaker says "SR Agencies another 10000", "another 10000 to SR Agencies", or "add 10000 to SR Agencies", return payable_give (only return payable_payment if they explicitly say they *paid*, *settled*, *returned*, or *gave* money back to the supplier).
5. Match products, customers, and suppliers to the given ids even when spoken in another language or misheard. Use "" and 0 for anything not said. If the sentence is not a shop command or is a negation/prohibition like "do not add 10 bags of rice", return a single action with intent "unknown".`;

function mapAction(r, text, db) {
  const product = db.products.find((p) => p.id === r.product_id);
  const customer = db.customers.find((c) => c.id === r.customer_id);
  const supplier = (db.suppliers || []).find((s) => s.id === r.supplier_id);
  return {
    intent: INTENTS.includes(r.intent) ? r.intent : 'unknown',
    text,
    productId: product?.id ?? null,
    productName: !product && r.new_product_name ? r.new_product_name : null,
    quantity: r.quantity > 0 ? r.quantity : null,
    unit: r.unit || null,
    customerId: customer?.id ?? null,
    customerName: !customer && r.new_customer_name ? r.new_customer_name : null,
    supplierId: supplier?.id ?? null,
    supplierName: !supplier && r.new_supplier_name ? r.new_supplier_name : null,
    amount: r.amount > 0 ? r.amount : null,
    confidence: 0.85,
    source: 'ai',
  };
}

function buildUserPrompt(text, db) {
  const catalog = db.products.map((p) => `${p.id}: ${[p.name, ...Object.values(p.names || {})].join(' / ')} (unit ${p.unit})`).join('\n');
  const people = db.customers.map((c) => `${c.id}: ${c.name} (owes ₹${c.balance})`).join('\n');
  const vendors = (db.suppliers || []).map((s) => `${s.id}: ${s.name} (you owe ₹${s.balance})`).join('\n');
  return `Products:\n${catalog}\n\nCustomers:\n${people}${vendors ? `\n\nSuppliers:\n${vendors}` : ''}\n\nSentence: ${text}`;
}

export async function aiParse(text, db) {
  if (!geminiClient) return null;
  const response = await geminiClient.models.generateContent({
    model: GEMINI_MODEL,
    contents: buildUserPrompt(text, db),
    config: {
      systemInstruction: SYSTEM,
      temperature: 0,
      maxOutputTokens: 1200,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: 'application/json',
      responseJsonSchema: SCHEMA,
    },
  });
  if (!response.text) return null;
  const r = JSON.parse(response.text);
  const actions = Array.isArray(r?.actions) ? r.actions.map((a) => mapAction(a, text, db)) : [];
  const corrections = Array.isArray(r?.corrections) ? r.corrections.filter(Boolean) : [];
  if (!actions.length) return null;
  // Carry customer/supplier across compound actions if Gemini set it on one action and omitted it on a sibling.
  let activeCust = null;
  let activeSupp = null;
  for (const a of actions) {
    if (a.customerId || a.customerName) {
      activeCust = { customerId: a.customerId || null, customerName: a.customerName || null };
    } else if (activeCust && ['credit_give', 'credit_payment', 'credit_check', 'sell_stock'].includes(a.intent)) {
      a.customerId = activeCust.customerId;
      a.customerName = activeCust.customerName;
    }
    if (a.supplierId || a.supplierName) {
      activeSupp = { supplierId: a.supplierId || null, supplierName: a.supplierName || null };
    } else if (activeSupp && ['payable_give', 'payable_payment', 'payable_check', 'add_stock'].includes(a.intent)) {
      a.supplierId = activeSupp.supplierId;
      a.supplierName = activeSupp.supplierName;
    }
  }
  return { actions, corrections, provider: 'gemini' };
}

export async function aiTranscribe(audioBuffer, mimeType = 'audio/webm', langCode = 'en-IN', db = null) {
  if (!geminiClient) throw new Error('Gemini API key not configured');
  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const products = (db?.products || []).map((p) => p.name).filter(Boolean).join(', ');
  const customers = (db?.customers || []).map((c) => c.name).filter(Boolean).join(', ');

  const prompt = [
    `Transcribe the Indian shopkeeper's spoken audio accurately in one clean line (preferred locale: ${langCode}).`,
    'The speaker may mix English with Hindi, Telugu, Tamil, or Kannada.',
    'Remove verbal fillers ("um", "uh"), keep numbers as digits, and preserve self-corrections naturally so downstream NLU can resolve them.',
    products ? `Known shop items: ${products}.` : '',
    customers ? `Known customers: ${customers}.` : '',
    'Return ONLY the exact transcript text with no quotes or commentary. If there is only silence or background noise, return an empty string.',
  ].filter(Boolean).join(' ');

  const response = await geminiClient.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        inlineData: {
          data: audioBuffer.toString('base64'),
          mimeType: cleanMime,
        },
      },
      prompt,
    ],
    config: {
      temperature: 0,
      maxOutputTokens: 300,
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  return {
    text: String(response.text || '').trim(),
    detectedLanguage: langCode,
  };
}

// Optional AI understanding with Google Gemini. Used when GEMINI_API_KEY
// (or GOOGLE_API_KEY) is set AND the offline rule parser cannot work out a
// command OR detects compound / self-corrected speech. The app works without it.
import { GoogleGenAI } from '@google/genai';

try { process.loadEnvFile?.(); } catch { /* .env is optional */ }

const KEY = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
export const aiEnabled = Boolean(KEY) && !/^your|placeholder|xxx/i.test(KEY);
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const client = aiEnabled ? new GoogleGenAI({ apiKey: KEY, httpOptions: { timeout: 10_000 } }) : null;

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
  'undo',
  'unknown',
];
const UNITS = ['', 'bag', 'kg', 'litre', 'packet', 'box', 'piece'];

const ACTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'product_id', 'new_product_name', 'quantity', 'unit', 'customer_id', 'new_customer_name', 'amount'],
  properties: {
    intent: { type: 'string', enum: INTENTS },
    product_id: { type: 'string', description: 'id of an existing product, or "" if none' },
    new_product_name: { type: 'string', description: 'name of a product not in the list (only for add_stock), else ""' },
    quantity: { type: 'number', description: 'stock quantity, 0 if not said' },
    unit: { type: 'string', enum: UNITS },
    customer_id: { type: 'string', description: 'id of an existing customer, or "" if none' },
    new_customer_name: { type: 'string', description: 'customer name not in the list, in Latin letters, else ""' },
    amount: { type: 'number', description: 'rupee amount for credit entries, 0 if not said' },
  },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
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
Speech may be Hindi, Telugu, Tamil, Kannada or English, mixed freely, in native script or romanised, and may contain speech-recognition errors, filler words, compound multi-item requests, or mid-sentence self-corrections.
Intents: add_stock (goods arrived/bought), sell_stock (goods sold), check_stock (how much is left), set_stock (stock is exactly N), restock (add to order list), low_stock (what is running out), credit_give (customer took goods/money on credit), credit_payment (customer paid back), credit_check (how much a customer or everyone owes), undo (revert/delete the last entry), unknown.
Rules:
1. Self-corrections: If the speaker corrects themselves mid-sentence (e.g. "2kg sugar wait no 3kg", "Ramesh sorry Suresh", "10 packets nahi 20 packets"), output ONLY the final corrected values in actions and briefly summarize each change in corrections (e.g. "2kg -> 3kg").
2. Compound utterances & who-took-what mapping: If the speaker mentions multiple items or combines stock + credit in one breath (e.g. "Divya took 5 biscuit packets and owes 200 rupees", or "Sold 2 oil packets and 5 biscuits, put 150 on Lakshmi's khata"), output one action object per item/credit entry in actions, AND set customer_id / new_customer_name on each sell_stock action too so we track who took which item.
3. Match products and customers to the given ids even when spoken in another language or misheard. Use "" and 0 for anything not said. If the sentence is not a shop command, return a single action with intent "unknown".`;

function mapAction(r, text, db) {
  const product = db.products.find((p) => p.id === r.product_id);
  const customer = db.customers.find((c) => c.id === r.customer_id);
  return {
    intent: INTENTS.includes(r.intent) ? r.intent : 'unknown',
    text,
    productId: product?.id ?? null,
    productName: !product && r.new_product_name ? r.new_product_name : null,
    quantity: r.quantity > 0 ? r.quantity : null,
    unit: r.unit || null,
    customerId: customer?.id ?? null,
    customerName: !customer && r.new_customer_name ? r.new_customer_name : null,
    amount: r.amount > 0 ? r.amount : null,
    confidence: 0.8,
    source: 'ai',
  };
}

export async function aiParse(text, db) {
  if (!client) return null;
  const catalog = db.products.map((p) => `${p.id}: ${[p.name, ...Object.values(p.names || {})].join(' / ')} (unit ${p.unit})`).join('\n');
  const people = db.customers.map((c) => `${c.id}: ${c.name}`).join('\n');
  const response = await client.models.generateContent({
    model: MODEL,
    contents: `Products:\n${catalog}\n\nCustomers:\n${people}\n\nSentence: ${text}`,
    config: {
      systemInstruction: SYSTEM,
      temperature: 0,
      maxOutputTokens: 1200,
      responseMimeType: 'application/json',
      responseJsonSchema: SCHEMA,
    },
  });
  const raw = response.text;
  if (!raw) return null;
  const r = JSON.parse(raw);
  const actions = Array.isArray(r.actions) ? r.actions.map((a) => mapAction(a, text, db)) : [];
  const corrections = Array.isArray(r.corrections) ? r.corrections.filter(Boolean) : [];
  if (!actions.length) return null;
  return { actions, corrections };
}

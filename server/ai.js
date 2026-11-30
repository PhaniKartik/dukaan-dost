// Optional AI understanding with Claude. Used only when ANTHROPIC_API_KEY is
// set AND the offline rule parser could not work out a command. The app works
// fully without it.
import Anthropic from '@anthropic-ai/sdk';

const KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
export const aiEnabled = Boolean(KEY) && !/^your|placeholder|xxx/i.test(KEY);
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

const client = aiEnabled ? new Anthropic({ apiKey: KEY, timeout: 10_000, maxRetries: 1 }) : null;

const INTENTS = ['add_stock', 'sell_stock', 'check_stock', 'set_stock', 'restock', 'low_stock', 'credit_give', 'credit_payment', 'credit_check', 'unknown'];
const UNITS = ['', 'bag', 'kg', 'litre', 'packet', 'box', 'piece'];

const SCHEMA = {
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

const SYSTEM = `You convert one spoken sentence from an Indian shopkeeper into a structured inventory or credit-ledger (khata/udhaar) command.
Speech may be Hindi, Telugu, Tamil, Kannada or English, mixed freely, in native script or romanised, and may contain speech-recognition errors.
Intents: add_stock (goods arrived/bought), sell_stock (goods sold), check_stock (how much is left), set_stock (stock is exactly N), restock (add to order list), low_stock (what is running out), credit_give (customer took goods on credit), credit_payment (customer paid back), credit_check (how much a customer or everyone owes), unknown.
Match products and customers to the given ids even when spoken in another language or misheard. Use "" and 0 for anything not said. If the sentence is not a shop command, use unknown.`;

export async function aiParse(text, db) {
  if (!client) return null;
  const catalog = db.products.map((p) => `${p.id}: ${[p.name, ...Object.values(p.names || {})].join(' / ')} (unit ${p.unit})`).join('\n');
  const people = db.customers.map((c) => `${c.id}: ${c.name}`).join('\n');
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Products:\n${catalog}\n\nCustomers:\n${people}\n\nSentence: ${text}` }],
  });
  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
  const block = response.content.find((b) => b.type === 'text');
  if (!block) return null;
  const r = JSON.parse(block.text);
  const product = db.products.find((p) => p.id === r.product_id);
  const customer = db.customers.find((c) => c.id === r.customer_id);
  return {
    intent: INTENTS.includes(r.intent) ? r.intent : 'unknown',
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

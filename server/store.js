// Tiny JSON-file store. One shop per deployment (prototype scope).
// Kept behind load()/save() so it can be swapped for Postgres/Supabase later.
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const P = (id, unit, qty, threshold, names, aliases) => ({ id, name: names.en, names, aliases, unit, qty, threshold });

export function seed() {
  const now = Date.now();
  const products = [
    P('rice', 'bag', 24, 10, { en: 'Rice', hi: 'चावल', te: 'బియ్యం', ta: 'அரிசி', kn: 'ಅಕ್ಕಿ' }, ['rice', 'rise', 'chawal', 'chaawal', 'chaval', 'biyyam', 'biyam', 'arisi', 'akki']),
    P('sugar', 'kg', 40, 15, { en: 'Sugar', hi: 'चीनी', te: 'చక్కెర', ta: 'சர்க்கரை', kn: 'ಸಕ್ಕರೆ' }, ['sugar', 'cheeni', 'chini', 'shakkar', 'शक्कर', 'chakkera', 'panchadara', 'పంచదార', 'sakkarai', 'sakkare']),
    P('oil', 'packet', 30, 10, { en: 'Cooking Oil', hi: 'तेल', te: 'నూనె', ta: 'எண்ணெய்', kn: 'ಎಣ್ಣೆ' }, ['oil', 'tel', 'tael', 'nune', 'noone', 'ennai', 'enne', 'ऑयल', 'ఆయిల్']),
    P('biscuit', 'packet', 60, 20, { en: 'Biscuits', hi: 'बिस्कुट', te: 'బిస్కెట్లు', ta: 'பிஸ்கட்', kn: 'ಬಿಸ್ಕತ್' }, ['biscuit', 'biskut', 'biscut', 'बिस्किट', 'బిస్కెట్', 'బిస్కట్', 'ಬಿಸ್ಕೆಟ್']),
    P('soap', 'piece', 18, 20, { en: 'Soap', hi: 'साबुन', te: 'సబ్బు', ta: 'சோப்பு', kn: 'ಸೋಪು' }, ['soap', 'sabun', 'saabun', 'sabbu', 'soppu', 'सोप', 'సోప్', 'ಸೋಪ್']),
    P('milk', 'packet', 12, 15, { en: 'Milk', hi: 'दूध', te: 'పాలు', ta: 'பால்', kn: 'ಹಾಲು' }, ['milk', 'doodh', 'dudh', 'paalu', 'palu', 'paal', 'haalu', 'मिल्क']),
    P('detergent', 'packet', 25, 10, { en: 'Detergent', hi: 'सर्फ़', te: 'డిటర్జెంట్', ta: 'சலவைத் தூள்', kn: 'ಡಿಟರ್ಜೆಂಟ್' }, ['detergent', 'surf', 'sarf', 'washing powder', 'डिटर्जेंट', 'సర్ఫ్', 'ಸರ್ಫ್']),
    P('dal', 'kg', 20, 8, { en: 'Toor Dal', hi: 'अरहर दाल', te: 'కంది పప్పు', ta: 'துவரம் பருப்பு', kn: 'ತೊಗರಿ ಬೇಳೆ' }, ['dal', 'daal', 'toor', 'arhar', 'दाल', 'pappu', 'పప్పు', 'paruppu', 'பருப்பு', 'bele', 'ಬೇಳೆ']),
    P('atta', 'kg', 35, 10, { en: 'Wheat Flour (Atta)', hi: 'आटा', te: 'గోధుమ పిండి', ta: 'கோதுமை மாவு', kn: 'ಗೋಧಿ ಹಿಟ್ಟು' }, ['atta', 'aata', 'flour', 'godhuma', 'pindi', 'పిండి', 'maavu', 'மாவு', 'hittu', 'ಹಿಟ್ಟು']),
    P('salt', 'packet', 40, 10, { en: 'Salt', hi: 'नमक', te: 'ఉప్పు', ta: 'உப்பு', kn: 'ಉಪ್ಪು' }, ['salt', 'namak', 'uppu']),
    P('tea', 'packet', 8, 6, { en: 'Tea Powder', hi: 'चाय पत्ती', te: 'టీ పొడి', ta: 'டீ தூள்', kn: 'ಟೀ ಪುಡಿ' }, ['tea', 'chai', 'chaay', 'चाय', 'టీ', 'டீ', 'ಟೀ']),
  ];
  const C = (id, name, balance, aliases) => ({ id, name, balance, aliases });
  const customers = [
    C('ramesh', 'Ramesh', 450, ['ramesh', 'रमेश', 'రమేష్', 'ரமேஷ்', 'ರಮೇಶ್']),
    C('lakshmi', 'Lakshmi', 1200, ['lakshmi', 'laxmi', 'लक्ष्मी', 'లక్ష్మి', 'லட்சுமி', 'ಲಕ್ಷ್ಮಿ']),
    C('fatima', 'Fatima', 300, ['fatima', 'फातिमा', 'ఫాతిమా', 'பாத்திமா', 'ಫಾತಿಮಾ']),
    C('suresh', 'Suresh', 0, ['suresh', 'सुरेश', 'సురేష్', 'சுரேஷ்', 'ಸುರೇಶ್']),
  ];
  const hr = 3600e3;
  const transactions = [
    { id: 't1', ts: now - 5 * hr, type: 'stock_add', productId: 'rice', qty: 10, before: 14, after: 24, text: '10 rice bags aaye' },
    { id: 't2', ts: now - 3 * hr, type: 'stock_sell', productId: 'biscuit', qty: 6, before: 66, after: 60, text: '6 biscuit packet beche' },
    { id: 't3', ts: now - 2 * hr, type: 'credit_give', customerId: 'lakshmi', amount: 200, before: 1000, after: 1200, text: 'Lakshmi ko 200 udhaar' },
  ];
  return { products, customers, suppliers: [], transactions, orders: [], version: 1 };
}

let cache = null;

export function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!Array.isArray(cache.suppliers)) cache.suppliers = [];
  } catch {
    cache = seed();
    save(cache);
  }
  return cache;
}

export function save(db = cache) {
  cache = db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export function reset() {
  cache = seed();
  save(cache);
  return cache;
}

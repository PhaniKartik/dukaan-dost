// Dukaan Dost HTTP server: JSON API + built React web app.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, reset, save } from './store.js';
import { handleCommand, applyAction, applyBatch, undoLast, isLow, suggestQty } from './engine.js';
import { aiEnabled, aiParse, aiProviderLabel, geminiEnabled } from './ai.js';
import { sarvamEnabled, sarvamStt, sarvamTts } from './sarvam.js';
import { t } from './i18n.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(here, '..', 'dist');
const PORT = Number(process.env.PORT || 3000);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) { reject(new Error('Body too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

function readRawBody(req, maxBytes = 5_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Audio too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function state(db) {
  return {
    products: db.products.map((p) => ({ ...p, low: isLow(p), suggest: suggestQty(p) })),
    customers: db.customers,
    transactions: db.transactions.slice(-200).reverse(),
    orders: db.orders,
    ai: aiEnabled,
    sarvam: sarvamEnabled,
    gemini: geminiEnabled,
    aiProvider: aiProviderLabel,
  };
}

const routes = {
  'GET /api/health': () => ({ ok: true }),
  'GET /api/state': () => state(load()),
  'POST /api/command': async (body) => {
    const db = load();
    return handleCommand(body, db, { aiParse: aiEnabled ? aiParse : null, aiFirst: aiEnabled });
  },
  'POST /api/tts': async (body) => {
    return sarvamTts(body.text, body.lang);
  },
  'POST /api/apply': (body) => {
    const db = load();
    const lang = body.lang || 'en';
    const r = Array.isArray(body.actions) && body.actions.length
      ? applyBatch(body.actions, lang, db)
      : applyAction(body.action || {}, lang, db);
    return { ...r, state: state(db) };
  },
  'POST /api/undo': (body) => {
    const db = load();
    return { ...undoLast(body.lang || 'en', db), state: state(db) };
  },
  'POST /api/orders/clear': () => {
    const db = load();
    db.orders = [];
    return { ok: true, state: state(db) };
  },
  'POST /api/products/threshold': (body) => {
    const db = load();
    const p = db.products.find((x) => x.id === body.productId);
    if (!p || !(body.threshold >= 0)) throw new Error('Invalid product or threshold');
    p.threshold = Number(body.threshold);
    return { ok: true, state: state(db) };
  },
  'POST /api/reset': () => ({ ok: true, state: state(reset()) }),
  'POST /api/cancel': (body) => ({ message: t(body.lang || 'en', 'cancelled') }),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const key = `${req.method} ${url.pathname}`;
  try {
    if (key === 'POST /api/stt') {
      const buf = await readRawBody(req);
      const out = await sarvamStt(buf, req.headers['content-type'], url.searchParams.get('lang') || 'en-IN');
      return send(res, 200, { text: out.transcript, languageCode: out.languageCode });
    }
    if (routes[key]) {
      const body = req.method === 'POST' ? await readBody(req) : {};
      const out = await routes[key](body);
      if (key === 'POST /api/orders/clear' || key === 'POST /api/products/threshold') save();
      return send(res, 200, out);
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' });
    // static files from Vite build output
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST)) return send(res, 403, { error: 'Forbidden' });
    fs.readFile(file, (e, buf) => {
      if (e) {
        if (!path.extname(rel)) {
          return fs.readFile(path.join(DIST, 'index.html'), (e2, html) => {
            if (e2) {
              res.writeHead(404, { 'Content-Type': 'text/plain' });
              return res.end('Not found (run "npm run build" first)');
            }
            res.writeHead(200, { 'Content-Type': MIME['.html'] });
            res.end(html);
          });
        }
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('Not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
  } catch (e) {
    console.error(e);
    send(res, 400, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Dukaan Dost running on http://localhost:${PORT}  (AI: ${aiEnabled ? `${aiProviderLabel} primary + offline backup` : 'off - key not set, using offline parser'} | Sarvam STT/TTS: ${sarvamEnabled ? 'on' : 'off'})`);
});

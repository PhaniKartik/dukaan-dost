import { useEffect, useState } from 'react';
import { fmt } from '../utils.js';

export default function StockView({
  data,
  i18n,
  flashId,
  onOpenForm,
  onOrder,
  onClearOrders,
  onCheckProduct,
  onSetThreshold,
}) {
  const { tr, pname, unitL, code } = i18n;
  const [query, setQuery] = useState('');
  const { products, transactions, orders } = data;

  const today = new Date().toDateString();
  const lowProducts = products.filter((p) => p.low);
  const todayCount = transactions.filter((t) => new Date(t.ts).toDateString() === today).length;

  const q = query.trim().toLowerCase();
  const filtered = products.filter(
    (p) =>
      !q ||
      [p.name, ...Object.values(p.names || {}), ...(p.aliases || [])].some((n) =>
        String(n).toLowerCase().includes(q)
      )
  );

  const orderMsg = `${tr('order_msg')}\n${orders
    .map((o) => {
      const p = products.find((x) => x.id === o.productId);
      return `• ${p ? p.name : o.productId}: ${fmt(o.qty)} ${p?.unit || ''}`;
    })
    .join('\n')}`;
  const shareUrl = `https://wa.me/?text=${encodeURIComponent(orderMsg)}`;

  useEffect(() => {
    if (!flashId) return;
    const el = document.getElementById(`p-${flashId}`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [flashId]);

  return (
    <section className="view" aria-label={tr('stock')}>
      <div className="stats">
        <div className="stat">
          <span className="stat-num">{products.length}</span>
          <span className="stat-label">{tr('products')}</span>
        </div>
        <div className="stat warn">
          <span className="stat-num">{lowProducts.length}</span>
          <span className="stat-label">{tr('low')}</span>
        </div>
        <div className="stat">
          <span className="stat-num">{todayCount}</span>
          <span className="stat-label">{tr('today')}</span>
        </div>
      </div>

      <div className="quick">
        <button type="button" className="qa" onClick={() => onOpenForm('add_stock')}>
          <span className="qa-ic">＋</span>
          <span>{tr('add_stock')}</span>
        </button>
        <button type="button" className="qa" onClick={() => onOpenForm('sell_stock')}>
          <span className="qa-ic">−</span>
          <span>{tr('record_sale')}</span>
        </button>
        <button type="button" className="qa" onClick={() => onOpenForm('check_stock')}>
          <span className="qa-ic">?</span>
          <span>{tr('check_stock')}</span>
        </button>
      </div>

      {(lowProducts.length > 0 || orders.length > 0) && (
        <div className="card low-card">
          <div className="card-head">
            <h2>{tr('low_card')}</h2>
          </div>
          <ul className="mini-list">
            {lowProducts.map((p) => (
              <li key={p.id}>
                <span>
                  <b>{pname(p)}</b> · {fmt(p.qty)} {unitL(p.unit)} {tr('left')}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Order"
                  onClick={() => onOrder(p)}
                >
                  🛒 +{fmt(p.suggest)}
                </button>
              </li>
            ))}
          </ul>
          {orders.length > 0 && (
            <div>
              <h3>{tr('order_list')}</h3>
              <ul className="mini-list">
                {orders.map((o, idx) => {
                  const p = products.find((x) => x.id === o.productId);
                  return (
                    <li key={`${o.productId}-${idx}`}>
                      <span>{pname(p) || o.productId}</span>
                      <b>
                        {fmt(o.qty)} {unitL(p?.unit)}
                      </b>
                    </li>
                  );
                })}
              </ul>
              <div className="row-btns">
                <a className="btn wa" href={shareUrl} target="_blank" rel="noopener noreferrer">
                  {tr('share_wa')}
                </a>
                <button type="button" className="btn ghost" onClick={onClearOrders}>
                  {tr('clear')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <label className="search">
        <span aria-hidden="true">🔍</span>
        <input
          type="search"
          placeholder={tr('search')}
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      <ul className="list">
        {filtered.length > 0 ? (
          filtered.map((p) => {
            const pct = Math.max(4, Math.min(100, (p.qty / Math.max(1, p.threshold * 3)) * 100));
            return (
              <li
                key={p.id}
                id={`p-${p.id}`}
                className={`item ${p.low ? 'low' : ''} ${flashId === p.id ? 'flash' : ''}`}
              >
                <div
                  className="item-main clickable"
                  onClick={() => onCheckProduct(p.id)}
                >
                  <div className="item-name">
                    {pname(p)}
                    {p.low && <span className="badge">{tr('low')}</span>}
                  </div>
                  <div className="item-sub">
                    {code !== 'en' ? `${p.name} · ` : ''}
                    {tr('threshold')}: {fmt(p.threshold)}
                  </div>
                  <div className="bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="item-qty">
                  <b>{fmt(p.qty)}</b>
                  <small>{unitL(p.unit)}</small>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Set low-stock alert"
                  onClick={() => onSetThreshold(p)}
                >
                  ⚙
                </button>
              </li>
            );
          })
        ) : (
          <li className="empty">{tr('nothing_yet')}</li>
        )}
      </ul>
    </section>
  );
}

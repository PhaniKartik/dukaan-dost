import { fmt, money } from '../utils.js';

const TX_META = {
  stock_add: (t) => ['+', '', `+${fmt(t.qty)}`],
  product_create: (t) => ['★', '', `+${fmt(t.qty)}`],
  stock_sell: (t) => ['−', 'out', `−${fmt(t.qty)}`],
  stock_set: (t) => ['=', '', `= ${fmt(t.after)}`],
  restock: (t) => ['🛒', '', `${fmt(t.qty)}`],
  credit_give: (t) => ['₹', 'out', `+₹${money(t.amount)}`],
  credit_pay: (t) => ['✓', '', `−₹${money(t.amount)}`],
};

export default function HistoryView({ data, i18n, onUndo }) {
  const { tr, pname, unitL } = i18n;
  const { transactions, products, customers } = data;
  const todayStr = new Date().toDateString();

  return (
    <section className="view" aria-label={tr('history')}>
      <div className="row-btns spread">
        <h2>{tr('history')}</h2>
        <button
          type="button"
          className="btn ghost"
          disabled={transactions.length === 0}
          onClick={onUndo}
        >
          {tr('undo_last')}
        </button>
      </div>

      <ul className="list tx">
        {transactions.length > 0 ? (
          transactions.map((t, idx) => {
            const p = products.find((x) => x.id === t.productId);
            const c = customers.find((x) => x.id === t.customerId);
            const isCredit = t.type.startsWith('credit_');
            const [icon, cls, delta] = TX_META[t.type] ? TX_META[t.type](t) : ['•', '', ''];
            const who = isCredit
              ? c
                ? c.name
                : t.customerName || t.customerId || ''
              : p
                ? pname(p)
                : t.productId || '';
            const takenBy = !isCredit ? c?.name || t.customerName || '' : '';
            const unit = p && !isCredit ? ` ${unitL(p.unit)}` : '';
            const date = new Date(t.ts);
            const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const day =
              date.toDateString() === todayStr
                ? ''
                : date.toLocaleDateString([], { day: 'numeric', month: 'short' });

            return (
              <li key={t.id || `${t.ts}-${idx}`} className="item">
                <div className={`tx-ic ${cls}`}>{icon}</div>
                <div className="item-main">
                  <div className="item-name">
                    {who} <span style={{ fontWeight: 600 }}>{delta + unit}</span>
                    {takenBy && <span className="tx-person"> · 👤 {takenBy}</span>}
                  </div>
                  {t.text && (
                    <div className="tx-said">
                      “{t.text}”{t.source === 'ai' ? ' · AI' : ''}
                    </div>
                  )}
                </div>
                <div className="tx-time">
                  {day} {time}
                </div>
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

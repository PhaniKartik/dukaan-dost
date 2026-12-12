import { useEffect } from 'react';
import { fmt, money } from '../utils.js';

export default function KhataView({ customers, transactions = [], products = [], i18n, flashId, onOpenForm }) {
  const { tr, pname, unitL } = i18n;
  const sorted = [...customers].sort((a, b) => b.balance - a.balance);
  const owing = sorted.filter((c) => c.balance > 0);
  const totalDue = owing.reduce((s, c) => s + c.balance, 0);

  useEffect(() => {
    if (!flashId) return;
    const el = document.getElementById(`c-${flashId}`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [flashId]);

  const itemsForCustomer = (c) => {
    const cName = c.name.toLowerCase();
    return transactions
      .filter(
        (t) =>
          t.type === 'stock_sell' &&
          (t.customerId === c.id || (!t.customerId && t.customerName?.toLowerCase() === cName))
      )
      .slice(0, 3)
      .map((t) => {
        const p = products.find((x) => x.id === t.productId);
        return `${fmt(t.qty)} ${unitL(p?.unit || 'piece')} ${p ? pname(p) : t.productId}`;
      });
  };

  return (
    <section className="view" aria-label={tr('khata')}>
      <div className="stats two">
        <div className="stat warn">
          <span className="stat-num">₹{money(totalDue)}</span>
          <span className="stat-label">{tr('total_due')}</span>
        </div>
        <div className="stat">
          <span className="stat-num">{owing.length}</span>
          <span className="stat-label">{tr('customers_owing')}</span>
        </div>
      </div>

      <div className="quick two">
        <button type="button" className="qa" onClick={() => onOpenForm('credit_give')}>
          <span className="qa-ic">₹+</span>
          <span>{tr('give_credit')}</span>
        </button>
        <button type="button" className="qa" onClick={() => onOpenForm('credit_payment')}>
          <span className="qa-ic">₹✓</span>
          <span>{tr('take_payment')}</span>
        </button>
      </div>

      <p className="hint">{tr('khata_hint')}</p>

      <ul className="list">
        {sorted.length > 0 ? (
          sorted.map((c) => {
            const remind = `https://wa.me/?text=${encodeURIComponent(
              tr('remind_msg', { name: c.name, amount: money(c.balance) })
            )}`;
            const taken = itemsForCustomer(c);
            return (
              <li
                key={c.id}
                id={`c-${c.id}`}
                className={`item ${c.balance > 0 ? 'low' : ''} ${flashId === c.id ? 'flash' : ''}`}
              >
                <div className="tx-ic">{c.name[0] || '?'}</div>
                <div className="item-main">
                  <div className="item-name">{c.name}</div>
                  <div className="item-sub">{c.balance > 0 ? tr('owes') : tr('settled')}</div>
                  {taken.length > 0 && (
                    <div className="khata-items">🧺 {taken.join(' · ')}</div>
                  )}
                </div>
                <div className="item-qty">
                  <b>₹{money(c.balance)}</b>
                </div>
                {c.balance > 0 && (
                  <>
                    <a
                      className="icon-btn"
                      href={remind}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={tr('remind')}
                    >
                      💬
                    </a>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={tr('take_payment')}
                      onClick={() => onOpenForm('credit_payment', { customerId: c.id })}
                    >
                      ₹✓
                    </button>
                  </>
                )}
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

import { useEffect, useState } from 'react';
import { fmt, money } from '../utils.js';

export default function KhataView({ customers, suppliers = [], transactions = [], products = [], i18n, flashId, onOpenForm }) {
  const { tr, pname, unitL } = i18n;
  const [showSettled, setShowSettled] = useState(false);

  const sorted = [...customers].sort((a, b) => b.balance - a.balance);
  const owing = sorted.filter((c) => c.balance > 0);
  const visible = showSettled ? sorted : sorted.filter((c) => c.balance > 0 || c.id === flashId);
  const totalDue = owing.reduce((s, c) => s + c.balance, 0);

  const sortedSupp = [...suppliers].sort((a, b) => b.balance - a.balance);
  const owingSupp = sortedSupp.filter((s) => s.balance > 0);
  const visibleSupp = showSettled ? sortedSupp : sortedSupp.filter((s) => s.balance > 0 || s.id === flashId);
  const totalPayable = owingSupp.reduce((s, x) => s + x.balance, 0);

  const settledCount = (sorted.length - owing.length) + (sortedSupp.length - owingSupp.length);

  useEffect(() => {
    if (!flashId) return;
    const el = document.getElementById(`c-${flashId}`) || document.getElementById(`s-${flashId}`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [flashId]);

  const itemsForParty = (party, { idKey, nameKey, giveType, payType, stockType }) => {
    if (party.balance <= 0) return [];
    const pName = party.name.toLowerCase();
    const matches = (t) =>
      t[idKey] === party.id || (!t[idKey] && t[nameKey]?.toLowerCase() === pName);

    const items = [];
    let cycleStartBatch = null;
    let reachedCycleStart = false;

    // transactions are newest-first: stop at last settlement (after === 0) or start of current credit cycle (before === 0).
    for (const t of transactions) {
      if (!matches(t)) continue;
      if (t.type === payType && t.after === 0) break;

      if (reachedCycleStart) {
        if (t.type === stockType && cycleStartBatch && t.batchId === cycleStartBatch) {
          items.push(t);
          continue;
        }
        break;
      }

      if (t.type === giveType && t.before === 0) {
        reachedCycleStart = true;
        cycleStartBatch = t.batchId || null;
        if (!cycleStartBatch) break;
        continue;
      }

      if (t.type === stockType) {
        items.push(t);
      }
    }

    return items.slice(0, 3).map((t) => {
      const p = products.find((x) => x.id === t.productId);
      return `${fmt(t.qty)} ${unitL(p?.unit || 'piece')} ${p ? pname(p) : t.productId}`;
    });
  };

  return (
    <section className="view" aria-label={tr('khata')}>
      <div className={`stats ${owingSupp.length > 0 || sortedSupp.length > 0 ? '' : 'two'}`}>
        <div className="stat warn">
          <span className="stat-num">₹{money(totalDue)}</span>
          <span className="stat-label">{tr('total_due')}</span>
        </div>
        <div className="stat">
          <span className="stat-num">{owing.length}</span>
          <span className="stat-label">{tr('customers_owing')}</span>
        </div>
        {(owingSupp.length > 0 || sortedSupp.length > 0) && (
          <div className="stat warn">
            <span className="stat-num">₹{money(totalPayable)}</span>
            <span className="stat-label">{tr('total_payable')}</span>
          </div>
        )}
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
        {visible.length > 0 ? (
          visible.map((c) => {
            const remind = `https://wa.me/?text=${encodeURIComponent(
              tr('remind_msg', { name: c.name, amount: money(c.balance) })
            )}`;
            const taken = itemsForParty(c, {
              idKey: 'customerId',
              nameKey: 'customerName',
              giveType: 'credit_give',
              payType: 'credit_pay',
              stockType: 'stock_sell',
            });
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
        ) : visibleSupp.length === 0 ? (
          <li className="empty">{tr('nothing_yet')}</li>
        ) : null}
      </ul>

      {visibleSupp.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row-btns spread" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>{tr('to_pay_suppliers')}</h2>
            <button
              type="button"
              className="btn ghost"
              onClick={() => onOpenForm('payable_give')}
            >
              + {tr('add_payable')}
            </button>
          </div>
          <ul className="list">
            {visibleSupp.map((s) => {
              const taken = itemsForParty(s, {
                idKey: 'supplierId',
                nameKey: 'supplierName',
                giveType: 'payable_give',
                payType: 'payable_pay',
                stockType: 'stock_add',
              });
              return (
                <li
                  key={s.id}
                  id={`s-${s.id}`}
                  className={`item ${s.balance > 0 ? 'low' : ''} ${flashId === s.id ? 'flash' : ''}`}
                >
                  <div className="tx-ic out">{s.name[0] || '?'}</div>
                  <div className="item-main">
                    <div className="item-name">{s.name}</div>
                    <div className="item-sub">{s.balance > 0 ? tr('you_owe') : tr('settled')}</div>
                    {taken.length > 0 && (
                      <div className="khata-items">🧺 {taken.join(' · ')}</div>
                    )}
                  </div>
                  <div className="item-qty">
                    <b>₹{money(s.balance)}</b>
                  </div>
                  {s.balance > 0 && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={tr('pay_supplier')}
                      onClick={() => onOpenForm('payable_payment', { supplierId: s.id })}
                    >
                      ₹✓
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {settledCount > 0 && (
        <div className="row-btns center" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="link"
            onClick={() => setShowSettled((v) => !v)}
          >
            {showSettled ? tr('hide_settled') : tr('show_settled', { count: settledCount })}
          </button>
        </div>
      )}
    </section>
  );
}

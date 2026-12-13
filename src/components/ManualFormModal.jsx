import { useRef, useState } from 'react';
import { UNIT_LABELS } from '../strings.js';
import { fmt, money } from '../utils.js';

const TITLES = {
  add_stock: 'manual_add',
  sell_stock: 'manual_sell',
  check_stock: 'manual_check',
  credit_give: 'give_credit',
  credit_payment: 'take_payment',
  payable_give: 'add_payable',
  payable_payment: 'pay_supplier',
};

function ManualFormContent({ kind, preset, products, customers, suppliers = [], i18n, onClose, onSubmit, onSaveThreshold }) {
  const { tr, pname, unitL } = i18n;
  const isThreshold = kind === 'threshold';
  const thresholdProduct = isThreshold ? products.find((p) => p.id === preset?.productId) : null;
  const isCredit = kind.startsWith('credit');
  const isPayable = kind.startsWith('payable');
  const isPartyLedger = isCredit || isPayable;
  const partyList = isPayable ? suppliers : customers;
  const allowNewParty = kind === 'credit_give' || kind === 'payable_give';
  const filteredParties = partyList.filter((c) => allowNewParty || c.balance > 0);
  const presetPartyId = isPayable ? preset?.supplierId : preset?.customerId;

  const defaultCustomerId =
    presetPartyId && filteredParties.some((c) => c.id === presetPartyId)
      ? presetPartyId
      : filteredParties[0]?.id || (allowNewParty ? '__new' : '');

  const defaultProductId =
    preset?.productId && products.some((p) => p.id === preset.productId)
      ? preset.productId
      : products[0]?.id || (kind === 'add_stock' ? '__new' : '');

  const [customerId, setCustomerId] = useState(defaultCustomerId);
  const [customerName, setCustomerName] = useState('');
  const [amount, setAmount] = useState('');

  const [productId, setProductId] = useState(defaultProductId);
  const [itemName, setItemName] = useState('');
  const [unit, setUnit] = useState('piece');
  const [qty, setQty] = useState('');
  const [thresholdVal, setThresholdVal] = useState(
    thresholdProduct ? String(thresholdProduct.threshold) : '0'
  );

  const newCustomerRef = useRef(null);
  const newItemRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isThreshold && thresholdProduct) {
      onSaveThreshold(thresholdProduct.id, Number(thresholdVal));
      return;
    }
    let structured;
    if (isPartyLedger) {
      const trimmed = customerName.trim();
      if (customerId === '__new' && !trimmed) {
        newCustomerRef.current?.focus();
        return;
      }
      structured = isPayable
        ? {
            intent: kind,
            supplierId: customerId === '__new' ? null : customerId,
            supplierName: customerId === '__new' ? trimmed : null,
            amount: Number(amount),
          }
        : {
            intent: kind,
            customerId: customerId === '__new' ? null : customerId,
            customerName: customerId === '__new' ? trimmed : null,
            amount: Number(amount),
          };
    } else if (productId === '__new') {
      const trimmed = itemName.trim();
      if (!trimmed) {
        newItemRef.current?.focus();
        return;
      }
      structured = {
        intent: 'add_stock',
        productId: null,
        productName: trimmed,
        unit,
        quantity: Number(qty),
      };
    } else {
      structured = {
        intent: kind,
        productId,
        quantity: kind === 'check_stock' ? null : Number(qty),
      };
    }
    onSubmit(structured);
  };

  return (
    <form className="sheet-panel form" onSubmit={handleSubmit}>
      <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
        ✕
      </button>
      <h2>
        {isThreshold && thresholdProduct
          ? `${pname(thresholdProduct)} — ${tr('threshold')}`
          : tr(TITLES[kind])}
      </h2>
      <div>
        {isThreshold && thresholdProduct ? (
          <>
            <label htmlFor="fThreshold">
              {tr('threshold')} ({unitL(thresholdProduct.unit)})
            </label>
            <input
              id="fThreshold"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              autoFocus
              value={thresholdVal}
              onChange={(e) => setThresholdVal(e.target.value)}
            />
          </>
        ) : isPartyLedger ? (
          <>
            <label htmlFor="fCustomer">{tr(isPayable ? 'supplier' : 'customer')}</label>
            <select
              id="fCustomer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              {filteredParties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — ₹{money(c.balance)}
                </option>
              ))}
              {allowNewParty && <option value="__new">{tr(isPayable ? 'new_supplier' : 'new_customer')}</option>}
            </select>
            {customerId === '__new' && (
              <div>
                <label htmlFor="fNew">{tr('name')}</label>
                <input
                  id="fNew"
                  ref={newCustomerRef}
                  autoComplete="off"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
            )}
            <label htmlFor="fAmount">{tr('amount')}</label>
            <input
              id="fAmount"
              type="number"
              inputMode="numeric"
              min="1"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </>
        ) : (
          <>
            <label htmlFor="fProduct">{tr('product')}</label>
            <select
              id="fProduct"
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {pname(p)} ({fmt(p.qty)} {unitL(p.unit)})
                </option>
              ))}
              {kind === 'add_stock' && <option value="__new">{tr('new_item')}</option>}
            </select>
            {productId === '__new' && (
              <div>
                <label htmlFor="fItemName">{tr('name')}</label>
                <input
                  id="fItemName"
                  ref={newItemRef}
                  autoComplete="off"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                />
                <label htmlFor="fUnit">{tr('unit')}</label>
                <select id="fUnit" value={unit} onChange={(e) => setUnit(e.target.value)}>
                  {Object.keys(UNIT_LABELS).map((u) => (
                    <option key={u} value={u}>
                      {unitL(u)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {kind !== 'check_stock' && (
              <>
                <label htmlFor="fQty">{tr('quantity')}</label>
                <input
                  id="fQty"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="any"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </>
            )}
          </>
        )}
      </div>
      <button className="btn primary wide big" type="submit">
        {tr('continue')}
      </button>
    </form>
  );
}

export default function ManualFormModal({
  modal,
  products,
  customers,
  suppliers = [],
  i18n,
  onClose,
  onSubmit,
  onSaveThreshold,
}) {
  if (!modal) return null;

  return (
    <div
      className="sheet"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ManualFormContent
        key={`${modal.kind}-${modal.preset?.productId || modal.preset?.customerId || modal.preset?.supplierId || ''}`}
        kind={modal.kind}
        preset={modal.preset}
        products={products}
        customers={customers}
        suppliers={suppliers}
        i18n={i18n}
        onClose={onClose}
        onSubmit={onSubmit}
        onSaveThreshold={onSaveThreshold}
      />
    </div>
  );
}

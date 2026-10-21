// Match when the ledger creates a party balance. Fully paid purchases/sales
// permit an unnamed counterparty; receiving stock alone never implies payment.
export function transactionPartyError(p) {
  if (String(p?.party || '').trim()) return '';
  const value = Number(p?.kind === 'stock' ? p.cost : p?.amount);
  const payments = p?.payments || [];
  if (!Array.isArray(payments) || !Number.isFinite(value)) return '';
  if (payments.some(x => !Number.isFinite(Number(x.amount)))) return '';
  const unpaid = Math.round(value * 100) - payments.reduce((n,x) => n + Math.round(Number(x.amount) * 100),0);
  if (['stock','item_purchase'].includes(p.kind) && p.on_credit === true && unpaid > 0)
    return 'Enter the supplier / seller name for the unpaid purchase. If already paid, add the actual payment below. Entry not saved.';
  if (p.kind === 'sale' && unpaid > 0)
    return 'Enter the customer name for the unpaid sale, or add the payment received. Entry not saved.';
  if (p.kind === 'expense' && unpaid > 0)
    return 'Enter who is owed this unpaid expense, or add the actual payment. Entry not saved.';
  if (p.kind === 'balance' && value > 0)
    return 'Enter the person / party name for this balance. Entry not saved.';
  return '';
}

// Only this demonstrably invalid, uncommittable purchase may be recovered for
// editing. Lost responses for valid requests must keep their original retry ID.
export function canReviewUnpaidStock(request) {
  return request?.type === 'pending' && request.payload?.kind === 'stock' && !!transactionPartyError(request.payload);
}

export function pendingStockDraft(request) {
  const p = request.payload;
  return {
    type:'form', module:p.stock_type === 'USED' ? 'used' : 'stock',
    ledger_epoch:p.ledger_epoch || null,
    form:{...p,party:p.party || '',title:p.title || '',notes:p.notes || '',
      color:p.color || '',phone:p.phone || '',due_date:p.due_date || '',
      purchase_ref:p.purchase_ref || '',condition:p.condition || 'Good',mode:'new'}
  };
}

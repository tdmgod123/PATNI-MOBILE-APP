export const EDIT_FIELDS = [
 ['brand','Brand'],['model','Model'],['storage','Storage'],['color','Color'],
 ['cost','Purchase cost · PKR'],['asking_price','Expected selling price · PKR'],
 ['supplier','Supplier / seller'],['condition','Condition'],['purchase_ref','Purchase reference'],['notes','Notes']
];
export const editValues = h => Object.fromEntries(EDIT_FIELDS.map(([k])=>[k,h[k] ?? null]));
export const editTarget = h => ({imei:h.imei,expected:{acquired_event:h.acquired_event,last_edit_event:h.last_edit_event || null,status:h.status,cost:Number(h.cost)}});
export const sameRevision = (a,b) => !!b && a.acquired_event===b.acquired_event && (a.last_edit_event||null)===(b.last_edit_event||null) && a.status===b.status && Number(a.cost)===Number(b.cost);

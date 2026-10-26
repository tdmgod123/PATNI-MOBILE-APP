import {ACCOUNTS,sum} from './engine.js';
export const hasPendingPayment = amount => String(amount ?? '').trim() !== '';
export function assertPaymentAdded(amount){
 if(hasPendingPayment(amount))throw Error('Payment amount is not added yet. Click Add to include it, or clear the input for a credit sale. Nothing was saved.');
}
// Use integer cents; merging a method replaces its one saved line, never duplicates it.
export function addActualPayment(payments,account,input,total){
 const amount=Number(input),cents=Math.round(amount*100),limit=Math.round(Number(total)*100);
 if(!ACCOUNTS.includes(account))throw Error('Select a valid payment account.');
 if(!hasPendingPayment(input)||!Number.isFinite(amount)||cents<=0||Math.abs(cents-amount*100)>0.00001)throw Error('Enter a positive actual payment with at most two decimals.');
 if(!Number.isFinite(limit)||limit<=0)throw Error('Enter the sale or purchase amount before adding a payment.');
 if(Math.round(sum(payments,p=>p.amount)*100)+cents>limit)throw Error('Actual payments cannot exceed the amount.');
 const existing=payments.find(p=>p.account===account);
 return existing?payments.map(p=>p.account===account?{...p,amount:(Math.round(Number(p.amount)*100)+cents)/100}:p):[...payments,{account,amount:cents/100}];
}

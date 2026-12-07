import type { Prop, PropLease, PropLoan, PropStatus, PropTx } from './types';
import { addMonths, daysUntil, parseISO, todayISO } from './format';

export const PROP_STATUS: Record<PropStatus, { label: string; color: string; bg: string }> = {
  booked: { label: 'จองแล้ว', color: '#7E4D06', bg: '#FDEFD9' },
  down: { label: 'ผ่อนดาวน์', color: '#7E4D06', bg: '#FDEFD9' },
  transfer: { label: 'รอโอน', color: '#1F4FA8', bg: '#E3ECFB' },
  owned: { label: 'โอนแล้ว', color: '#4F4C46', bg: '#EEEDE8' },
  rented: { label: 'มีผู้เช่า', color: '#1F6B3D', bg: '#DDF3E5' },
  vacant: { label: 'ห้องว่าง', color: '#A62E25', bg: '#FDE3E1' },
  sold: { label: 'ขายแล้ว', color: '#55524C', bg: '#EEEDE8' },
};
export const DOC_CATS = ['ใบเสนอราคา', 'ใบจอง', 'สัญญาจะซื้อจะขาย', 'เอกสารกู้ธนาคาร', 'หนังสือกรรมสิทธิ์ / โฉนด', 'สัญญาเช่า', 'เอกสารผู้เช่า', 'ใบเสร็จ / ภาษี', 'รูปห้อง', 'อื่นๆ'];
export const TX_IN = ['ค่าเช่า', 'เงินประกัน (รับ)', 'ขายห้อง', 'อื่นๆ (รับ)'];
export const TX_OUT = ['ค่างวดธนาคาร', 'ค่าส่วนกลาง', 'ซ่อมแซม', 'เฟอร์นิเจอร์ / เครื่องใช้ไฟฟ้า', 'ค่านายหน้า', 'ภาษีที่ดิน', 'ประกันห้อง', 'คืนเงินประกัน', 'ค่าโอน / ค่าธรรมเนียม', 'อื่นๆ (จ่าย)'];

/** Standard monthly mortgage payment. */
export function pmt(principal: number, ratePct: number, years: number) {
  const n = years * 12; const r = ratePct / 100 / 12;
  if (!n) return 0; if (!r) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}
export const loanPayment = (l: PropLoan) => Number(l.monthly_payment ?? 0) || (l.rate != null && l.term_years ? pmt(Number(l.amount), Number(l.rate), l.term_years) : 0);
const monthsBetween = (a: string, b: string) => { const x = parseISO(a), y = parseISO(b); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()); };
/** Outstanding balance: the number typed from the bank statement, rolled forward with an estimate; else estimated from the start date. */
export function loanBalance(l: PropLoan): { value: number; estimated: boolean } {
  const pay = loanPayment(l); const r = Number(l.rate ?? 0) / 100 / 12;
  const roll = (b: number, months: number) => { for (let i = 0; i < months && b > 0; i++) b = b * (1 + r) - pay; return Math.max(0, b); };
  if (l.balance != null) { const m = l.balance_as_of ? Math.max(0, monthsBetween(l.balance_as_of, todayISO())) : 0; return { value: m ? roll(Number(l.balance), m) : Number(l.balance), estimated: m > 0 }; }
  if (!l.start_date || !pay) return { value: Number(l.amount), estimated: true };
  return { value: roll(Number(l.amount), Math.max(0, monthsBetween(l.start_date, todayISO()))), estimated: true };
}
/** When the loan is paid off if the payment stays the same. */
export function payoffDate(l: PropLoan) {
  const pay = loanPayment(l); const r = Number(l.rate ?? 0) / 100 / 12; let b = loanBalance(l).value;
  if (!pay || b <= 0) return null; let m = 0;
  while (b > 0 && m < 600) { const nb = b * (1 + r) - pay; if (nb >= b) return null; b = nb; m++; }
  return addMonths(todayISO(), m);
}
export const activeLease = (leases: PropLease[], propId: string) => leases.find((x) => x.prop_id === propId && x.active);
export const activeLoans = (loans: PropLoan[], propId: string) => loans.filter((x) => x.prop_id === propId && x.active);
/** Monthly figures for one unit: rent in, loan + common fee out. */
export function unitMonthly(p: Prop, leases: PropLease[], loans: PropLoan[]) {
  const lease = activeLease(leases, p.id);
  const rent = lease ? Number(lease.rent) : 0;
  const loan = activeLoans(loans, p.id).reduce((t, l) => t + loanPayment(l), 0);
  const fee = Number(p.common_fee_year ?? 0) / 12;
  const price = Number(p.purchase_price ?? 0);
  return { rent, loan, fee, net: rent - loan - fee, grossYield: price && rent ? (rent * 12) / price * 100 : null, netYield: price && rent ? ((rent - fee) * 12) / price * 100 : null };
}
export const monthKey = (d = todayISO()) => d.slice(0, 7) + '-01';
/** Has this month's rent been recorded? */
export const rentPaidFor = (tx: PropTx[], leaseId: string, month = monthKey()) => tx.some((t) => t.lease_id === leaseId && t.category === 'ค่าเช่า' && t.for_month === month);
/** Rent is "due" once this month's pay day has passed (or there's no pay day). */
export function rentDue(l: PropLease) {
  if (!l.active) return false; const t = todayISO();
  if (l.start_date > t || (l.end_date && l.end_date < monthKey())) return false;
  return !l.pay_day || Number(t.slice(8, 10)) >= l.pay_day;
}
export const leaseEndingSoon = (l: PropLease, days = 60) => l.active && !!l.end_date && daysUntil(l.end_date) <= days;
export const refinanceSoon = (l: PropLoan, days = 90) => l.active && !!l.fixed_until && daysUntil(l.fixed_until) <= days;
export const unitLabel = (p: Prop) => [p.name, p.unit_no ? `ห้อง ${p.unit_no}` : null].filter(Boolean).join(' · ');

export type Priority = 'P1' | 'P2' | 'P3' | 'P4';

export const PRIORITY: Record<Priority, { label: string; short: string; desc: string; cls: string; o: number }> = {
  P1: { label: 'ด่วนและสำคัญ', short: 'ด่วนมาก', desc: 'ต้องทำก่อน ห้ามลืม', cls: 'p1', o: 1 },
  P2: { label: 'สำคัญ แต่ยังไม่รีบ', short: 'สำคัญ', desc: 'วางแผนไว้ ทำให้ทันเวลา', cls: 'p2', o: 0.6 },
  P3: { label: 'รีบ แต่ไม่สำคัญมาก', short: 'รีบ', desc: 'ทำเร็วๆ หรือฝากคนอื่นได้', cls: 'p3', o: 0.32 },
  P4: { label: 'ไว้ทีหลังได้', short: 'ไว้ทีหลัง', desc: 'ไม่รีบ ไม่สำคัญมาก', cls: 'p4', o: 0.14 },
};
export const PRIORITY_OPTIONS = (Object.keys(PRIORITY) as Priority[]).map((k) => ({ value: k, label: PRIORITY[k].label }));

export type CatKey = 'exp' | 'mnt' | 'cln' | 'pln' | 'pet' | 'inv';
export const CATS: Record<CatKey, { name: string; color: string }> = {
  exp: { name: 'ค่าใช้จ่าย', color: '#2F6FDE' },
  mnt: { name: 'ซ่อมบำรุง', color: '#E07A1F' },
  cln: { name: 'ทำความสะอาด', color: '#14998B' },
  pln: { name: 'แผนในอนาคต', color: '#7A4FD6' },
  pet: { name: 'สัตว์เลี้ยง', color: '#D9487A' },
  inv: { name: 'พอร์ตคอนโด', color: '#B7791F' },
};

function rgb(h: string) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function shade(hex: string, o: number) { return `rgb(${rgb(hex).map((v) => Math.round(v * o + 255 * (1 - o))).join(',')})`; }
export function darker(hex: string, f = 0.62) { return `rgb(${rgb(hex).map((v) => Math.round(v * f)).join(',')})`; }
export function chipColors(cat: CatKey, p: Priority) {
  const c = CATS[cat].color; const o = PRIORITY[p].o;
  return { background: shade(c, o), color: o >= 0.6 ? '#fff' : darker(c) };
}

export const money = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  return (v < 0 ? '-' : '') + '฿' + Math.abs(Math.round(v)).toLocaleString('en-US');
};
export const kmoney = (n: number) => (n < 0 ? '-' : '') + '฿' + (Math.abs(n) / 1000).toFixed(1) + 'k';

export const todayISO = () => toISO(new Date());
export function toISO(d: Date) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
export function parseISO(s: string) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(s: string, n: number) { const d = parseISO(s); d.setDate(d.getDate() + n); return toISO(d); }
export function addMonths(s: string, n: number) { const d = parseISO(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return toISO(d); }
export function daysUntil(s: string) { return Math.round((parseISO(s).getTime() - parseISO(todayISO()).getTime()) / 86400000); }

export const thDate = (s?: string | null) => (s ? parseISO(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '—');
export const thShort = (s?: string | null) => (s ? parseISO(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }) : '—');
export const thMonth = (d: Date) => d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
export const thMonthShort = (d: Date) => d.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });

export function dueLabel(s?: string | null): { text: string; color: string; bg: string } {
  if (!s) return { text: 'ยังไม่กำหนด', color: '#5F5D58', bg: '#EEEDE8' };
  const d = daysUntil(s);
  if (d < 0) return { text: `เลยกำหนด ${-d} วัน`, color: '#B4302A', bg: '#FDE3E1' };
  if (d === 0) return { text: 'ถึงกำหนดวันนี้', color: '#B4302A', bg: '#FDE3E1' };
  if (d <= 21) return { text: `อีก ${d} วัน`, color: '#8A520A', bg: '#FDEFD9' };
  return { text: `ปกติ · ${thShort(s)}`, color: '#1F7A44', bg: '#DDF3E5' };
}

const AV = [['#F2C9A0', '#5A3511'], ['#CFE0FB', '#1E4C9A'], ['#DCEFD9', '#2B6A2B'], ['#EBDDF9', '#5B33A8'], ['#FBE3CC', '#8A4A10'], ['#FBE3EC', '#A8305B']];
export function avatarColors(id: string) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const [bg, fg] = AV[h % AV.length]; return { background: bg, color: fg }; }
export const initial = (name: string) => (name || '?').trim().charAt(0) || '?';

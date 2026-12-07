// บ้านเรา calendar feed: GET /functions/v1/hm-calendar/<token>.ics  →  text/calendar (.ics)
// Subscribed from iPhone Calendar / Google Calendar. Token = private link per member per house.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const APP = 'https://kanesuan.github.io/baan-rao/#';
const PRI: Record<string, string> = { P1: 'ด่วนมาก', P2: 'สำคัญ', P3: 'รีบ', P4: 'ไว้ทีหลัง' };

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const ymd = (d: string) => d.replaceAll('-', '');
const nextDay = (d: string) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
// fold long lines at 74 octets (RFC 5545) without splitting UTF-8 characters
function fold(line: string) {
  const enc = new TextEncoder(); const out: string[] = []; let cur = ''; let n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n');
}
type Ev = { uid: string; date: string; title: string; desc: string; url: string; rrule?: string; alarm?: boolean };
function vevent(e: Ev, st: string) {
  const l = ['BEGIN:VEVENT', `UID:${e.uid}@baan-rao`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`,
    `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.desc)}`, `URL:${e.url}`, 'TRANSP:TRANSPARENT'];
  if (e.rrule) l.push(`RRULE:${e.rrule}`);
  // remind at 09:00 on the day (all-day events count from midnight)
  if (e.alarm !== false) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT9H', 'END:VALARM');
  l.push('END:VEVENT'); return l.map(fold).join('\r\n');
}

Deno.serve(async (req) => {
  // token from /hm-calendar/<token>.ics (preferred by calendar apps) or ?t=<token>
  const u = new URL(req.url);
  const t = u.searchParams.get('t') ?? (u.pathname.match(/([0-9a-f]{48})(?:\.ics)?$/)?.[1] ?? '');
  if (!/^[0-9a-f]{48}$/.test(t)) return new Response('not found', { status: 404 });
  const { data: tok, error } = await db.from('hm_cal_tokens').select('house_id,user_id').eq('token', t).maybeSingle();
  if (error) { console.error('token lookup', error.message); return new Response('error', { status: 500 }); }
  if (!tok) return new Response('not found', { status: 404 });
  const { data: mem } = await db.from('hm_members').select('status').eq('house_id', tok.house_id).eq('user_id', tok.user_id).maybeSingle();
  if (mem?.status !== 'active') return new Response('not found', { status: 404 });

  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  const [house, ex, items, recs, pets, loans] = await Promise.all([
    db.from('hm_houses').select('name').eq('id', tok.house_id).single(),
    db.from('hm_expenses').select('*').eq('house_id', tok.house_id).or(`scope.eq.house,created_by.eq.${tok.user_id}`).gte('due_date', since),
    db.from('hm_items').select('*').eq('house_id', tok.house_id).not('next_due', 'is', null),
    db.from('hm_pet_records').select('*').eq('house_id', tok.house_id).not('follow_up_date', 'is', null).gte('follow_up_date', since),
    db.from('hm_pets').select('id,name').eq('house_id', tok.house_id),
    db.from('hm_loans').select('*').eq('house_id', tok.house_id).eq('closed', false).not('due_on', 'is', null)
      .or(`created_by.eq.${tok.user_id},lender_id.eq.${tok.user_id},borrower_id.eq.${tok.user_id}`),
  ]);
  const evs: Ev[] = [];
  // expenses: one-off rows as-is; monthly/installment = latest round, repeated monthly into the future
  const rows = (ex.data ?? []).filter((e) => e.scope === 'house' || e.created_by === tok.user_id);
  const latest = new Map<string, any>();
  for (const e of rows) if (e.kind !== 'general') { const c = latest.get(e.series_id); if (!c || e.due_date > c.due_date) latest.set(e.series_id, e); }
  for (const e of rows) {
    const money = `฿${Number(e.amount).toLocaleString('en-US')}`;
    const mine = e.scope === 'personal' ? ' (ส่วนตัว)' : '';
    if (e.kind === 'general' || latest.get(e.series_id)?.id !== e.id) {
      const title = e.kind === 'installment' ? `ผ่อน ${e.title} งวด ${e.round_no}/${e.months}` : e.title;
      evs.push({ uid: `ex-${e.id}`, date: e.due_date, title: `💸 ${title} ${money}${mine}`, desc: `ค่าใช้จ่าย · ${PRI[e.priority] ?? ''}`, url: `${APP}/expenses`, alarm: e.due_date >= today });
      continue;
    }
    const left = e.kind === 'installment' ? Math.max(1, (e.months ?? 1) - (e.round_no ?? 1) + 1) : 12;
    const title = e.kind === 'installment' ? `ผ่อน ${e.title}` : e.title;
    evs.push({ uid: `series-${e.series_id}`, date: e.due_date, title: `💸 ${title} ${money}${mine}`, rrule: `FREQ=MONTHLY;COUNT=${left}`,
      desc: e.kind === 'installment' ? `ผ่อนเป็นงวด · เริ่มนับจากงวดที่ ${e.round_no} จากทั้งหมด ${e.months} งวด` : 'จ่ายทุกเดือน', url: `${APP}/expenses` });
  }
  const ICON: Record<string, string> = { maint: '🔧', clean: '🧹', plan: '🚩' };
  const LINK: Record<string, string> = { maint: '/assets', clean: '/clean', plan: '/plans' };
  for (const it of items.data ?? []) {
    evs.push({ uid: `it-${it.id}-${it.next_due}`, date: it.next_due, title: `${ICON[it.module] ?? '•'} ${it.task ? `${it.task} · ${it.title}` : it.title}`,
      desc: [PRI[it.priority], it.contact_name, it.contact_phone].filter(Boolean).join(' · '), url: `${APP}${LINK[it.module] ?? ''}`, alarm: it.module !== 'plan' });
  }
  const petName = Object.fromEntries((pets.data ?? []).map((p) => [p.id, p.name]));
  for (const r of recs.data ?? []) {
    evs.push({ uid: `pet-${r.id}`, date: r.follow_up_date, title: `🐾 ${petName[r.pet_id] ?? ''}: ${r.follow_up || `ติดตามผล ${r.symptom}`}`, desc: [r.place, r.doctor].filter(Boolean).join(' · '), url: `${APP}/pets` });
  }
  // loans with a pay-back date (only for the people in that loan)
  const { data: mems } = await db.from('hm_members').select('user_id,display_name').eq('house_id', tok.house_id);
  const nm = (id: string | null, name: string | null) => (id ? (id === tok.user_id ? 'คุณ' : mems?.find((m) => m.user_id === id)?.display_name ?? 'สมาชิก') : name ?? '');
  for (const l of loans.data ?? []) {
    evs.push({ uid: `loan-${l.id}`, date: l.due_on, title: `🤝 ${nm(l.borrower_id, l.borrower_name)} คืนเงิน${nm(l.lender_id, l.lender_name)} ฿${Number(l.amount).toLocaleString('en-US')}`, desc: l.title, url: `${APP}/loans` });
  }
  // personal condo portfolio: monthly rent & bank payments, lease end, end of promo rate
  const [props, pleases, ploans] = await Promise.all([
    db.from('hm_props').select('id,name,unit_no,status').eq('user_id', tok.user_id).neq('status', 'sold'),
    db.from('hm_prop_leases').select('*').eq('user_id', tok.user_id).eq('active', true),
    db.from('hm_prop_loans').select('*').eq('user_id', tok.user_id).eq('active', true),
  ]);
  const unit = new Map((props.data ?? []).map((p) => [p.id, [p.name, p.unit_no].filter(Boolean).join(' ')]));
  // first date on/after today-ish for a monthly event on a given day
  const firstOn = (day: number, notBefore: string) => { const d = new Date(notBefore + 'T00:00:00Z'); d.setUTCDate(1); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); if (d.toISOString().slice(0, 10) < notBefore) d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); };
  for (const l of pleases.data ?? []) {
    if (!unit.has(l.prop_id)) continue;
    if (l.pay_day) {
      const start = firstOn(l.pay_day, l.start_date > since ? l.start_date : since);
      evs.push({ uid: `prop-rent-${l.id}`, date: start, title: `🏢 รับค่าเช่า ${unit.get(l.prop_id)} ฿${Number(l.rent).toLocaleString('en-US')}`, desc: l.tenant_name,
        rrule: `FREQ=MONTHLY;BYMONTHDAY=${l.pay_day > 28 ? -1 : l.pay_day}${l.end_date ? `;UNTIL=${ymd(l.end_date)}` : ';COUNT=24'}`, url: `${APP}/props/${l.prop_id}` });
    }
    if (l.end_date && l.end_date >= since) evs.push({ uid: `prop-end-${l.id}`, date: l.end_date, title: `🏢 สัญญาเช่าหมด ${unit.get(l.prop_id)}`, desc: l.tenant_name, url: `${APP}/props/${l.prop_id}` });
  }
  for (const l of ploans.data ?? []) {
    if (!unit.has(l.prop_id)) continue;
    if (l.pay_day) evs.push({ uid: `prop-loan-${l.id}`, date: firstOn(l.pay_day, since), title: `🏦 ผ่อนธนาคาร ${unit.get(l.prop_id)}`, desc: l.bank, rrule: `FREQ=MONTHLY;BYMONTHDAY=${l.pay_day > 28 ? -1 : l.pay_day};COUNT=24`, url: `${APP}/props/${l.prop_id}` });
    if (l.fixed_until && l.fixed_until >= since) evs.push({ uid: `prop-refi-${l.id}`, date: l.fixed_until, title: `🏦 ดอกเบี้ยพิเศษหมด ดูรีไฟแนนซ์ ${unit.get(l.prop_id)}`, desc: l.bank, url: `${APP}/props/${l.prop_id}` });
  }
  const st = stamp();
  const name = `บ้านเรา · ${house.data?.name ?? ''}`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//baan-rao//TH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', fold(`X-WR-CALNAME:${esc(name)}`),
    'X-WR-TIMEZONE:Asia/Bangkok', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...evs.map((e) => vevent(e, st)), 'END:VCALENDAR'].join('\r\n') + '\r\n';
  return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'inline; filename="baan-rao.ics"' } });
});

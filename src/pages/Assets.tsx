import { useMemo, useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY_OPTIONS, addDays, daysUntil, dueLabel, money, thDate, todayISO } from '../lib/format';
import type { Asset, Item, ItemLog } from '../lib/types';
import { Empty, EntityForm, Icon, Page, PriBadge, Tag, must, type Field } from '../components/ui';

const CATS = ['เครื่องใช้ไฟฟ้า', 'ระบบในบ้าน', 'เฟอร์นิเจอร์', 'อิเล็กทรอนิกส์', 'ยานพาหนะ', 'อื่นๆ'];
const ASSET_FIELDS: Field[] = [{ key: 'name', label: 'ชื่อสิ่งของ', full: true, required: true, placeholder: 'เช่น แอร์ห้องนอนใหญ่, ปั๊มน้ำ, ท่อซิงค์ครัว' }, { key: 'category', label: 'ประเภท', type: 'select', options: CATS.map((c) => ({ value: c, label: c })) }, { key: 'room', label: 'ตำแหน่ง / ห้อง' }, { key: 'brand', label: 'ยี่ห้อ' }, { key: 'model', label: 'รุ่น' }, { key: 'price', label: 'ราคา', type: 'number' }, { key: 'bought_on', label: 'วันที่ซื้อ', type: 'date' }, { key: 'warranty_until', label: 'ประกันถึง', type: 'date' }, { key: 'notes', label: 'รายละเอียดอื่นๆ', type: 'textarea' }];
const TASK_FIELDS: Field[] = [{ key: 'task', label: 'งานที่ต้องทำ', full: true, required: true, placeholder: 'เช่น ล้างแอร์, เปลี่ยนไส้กรอง' }, { key: 'frequency_days', label: 'ทำทุกกี่วัน', type: 'number', placeholder: '180' }, { key: 'last_done', label: 'ทำล่าสุด', type: 'date' }, { key: 'next_due', label: 'ครั้งถัดไป (เว้นว่าง = คำนวณให้)', type: 'date' }, { key: 'cost', label: 'ค่าใช้จ่ายต่อครั้ง', type: 'number' }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'contact_name', label: 'ติดต่อใคร (ช่าง/ร้าน)' }, { key: 'contact_phone', label: 'เบอร์โทร' }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' }];

function warranty(d: string | null) {
  if (!d) return null;
  const n = daysUntil(d);
  if (n < 0) return <Tag text="หมดประกัน" color="#5F5D58" bg="#EEEDE8" />;
  if (n <= 60) return <Tag text={`ประกันเหลือ ${n} วัน`} color="#8A520A" bg="#FDEFD9" />;
  return <Tag text={n > 365 ? `ประกันอีก ${Math.floor(n / 365)} ปี` : `ประกันอีก ${Math.floor(n / 30)} เดือน`} color="#1F7A44" bg="#DDF3E5" />;
}

export function AssetsPage() {
  const { house, toast } = useHouse();
  const [assets, reloadA] = useRows<Asset>('hm_assets', { order: 'created_at' });
  const [tasks, reloadT] = useRows<Item>('hm_items', { order: 'next_due', filter: (q) => q.eq('module', 'maint') });
  const [logs, reloadL] = useRows<ItemLog>('hm_item_logs', { order: 'done_on', asc: false });
  const [tab, setTab] = useState('all');
  const [selId, setSelId] = useState<string | null>(null);
  const [assetForm, setAssetForm] = useState<{ a?: Asset } | null>(null);
  const [taskForm, setTaskForm] = useState<{ t?: Item; assetId: string } | null>(null);

  const tasksOf = useMemo(() => { const m: Record<string, Item[]> = {}; tasks.forEach((t) => { if (t.asset_id) (m[t.asset_id] ||= []).push(t); }); return m; }, [tasks]);
  const nextTask = (a: Asset) => (tasksOf[a.id] ?? []).filter((t) => t.next_due).sort((x, y) => x.next_due!.localeCompare(y.next_due!))[0];
  const soon = (a: Asset) => { const t = nextTask(a); return !!t && daysUntil(t.next_due!) <= 21; };
  const list = assets.filter((a) => tab === 'all' || (tab === 'soon' ? soon(a) : a.category === tab))
    .sort((a, b) => (nextTask(a)?.next_due ?? '9999').localeCompare(nextTask(b)?.next_due ?? '9999'));
  const sel = assets.find((a) => a.id === selId) ?? null;
  const total = assets.reduce((t, a) => t + Number(a.price ?? 0), 0);
  const overdue = tasks.filter((t) => t.next_due && daysUntil(t.next_due) < 0).length;
  const dueSoon = tasks.filter((t) => t.next_due && daysUntil(t.next_due) >= 0 && daysUntil(t.next_due) <= 21).length;
  const warrantySoon = assets.filter((a) => a.warranty_until && daysUntil(a.warranty_until) >= 0 && daysUntil(a.warranty_until) <= 60).length;

  async function done(t: Item) {
    const today = todayISO();
    try {
      must(await supabase.from('hm_item_logs').insert({ item_id: t.id, house_id: house.id, done_on: today, cost: t.cost, note: t.task }));
      must(await supabase.from('hm_items').update({ last_done: today, next_due: t.frequency_days ? addDays(today, t.frequency_days) : null }).eq('id', t.id));
      toast('บันทึกว่าทำแล้ว'); await Promise.all([reloadT(), reloadL()]);
    } catch (x) { toast(errMsg(x)); }
  }
  async function saveTask(v: Record<string, any>) {
    if (!v.next_due && v.last_done && v.frequency_days) v.next_due = addDays(v.last_done, v.frequency_days);
    const a = assets.find((x) => x.id === taskForm!.assetId)!;
    if (taskForm!.t) must(await supabase.from('hm_items').update(v).eq('id', taskForm!.t.id));
    else must(await supabase.from('hm_items').insert({ ...v, title: a.name, location: a.room, module: 'maint', asset_id: a.id, house_id: house.id }));
    await reloadT();
  }

  return (
    <Page title="ทรัพย์สิน & บำรุงรักษา" sub="ของแต่ละชิ้นในบ้าน · ยี่ห้อ รุ่น ราคา ประกัน และรอบดูแลรักษา อยู่ในที่เดียว" action={<button className="btn pr" onClick={() => setAssetForm({})}><Icon name="plus" size={18} color="#fff" sw={2} />ลงทะเบียนของ</button>}>
      <section className="grid-auto">
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ของในบ้าน</p><b style={{ fontSize: 24 }}>{assets.length} รายการ</b><p className="sub">มูลค่ารวม {money(total)}</p></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ต้องดูแล (3 สัปดาห์)</p><b style={{ fontSize: 24, color: overdue ? '#B4302A' : '#8A520A' }}>{overdue + dueSoon} งาน</b><p className="sub">เลยกำหนด {overdue} · ใกล้ถึง {dueSoon}</p></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ประกันใกล้หมด (60 วัน)</p><b style={{ fontSize: 24 }}>{warrantySoon} รายการ</b></div>
      </section>
      <div className="tabs" role="tablist">
        {[['all', 'ทั้งหมด'], ['soon', 'ต้องดูแลเร็วๆ นี้'], ...CATS.map((c) => [c, c])].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({assets.filter((a) => k === 'all' || (k === 'soon' ? soon(a) : a.category === k)).length})</button>)}
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: '999 1 520px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', gap: 16 }}>
          {list.length === 0 && <Empty>ยังไม่มีรายการ กด "ลงทะเบียนของ"</Empty>}
          {list.map((a) => { const t = nextTask(a); const d = t ? dueLabel(t.next_due) : null; return (
            <button key={a.id} onClick={() => setSelId(a.id)} aria-pressed={selId === a.id} className="card stack" style={{ gap: 8, textAlign: 'left', cursor: 'pointer', border: selId === a.id ? '2px solid var(--primary)' : undefined }}>
              <span className="row wrap" style={{ gap: 6 }}>{d && <Tag text={`${t!.task ?? 'ดูแล'} · ${d.text}`} color={d.color} bg={d.bg} />}{warranty(a.warranty_until)}</span>
              <span><b style={{ display: 'block', fontSize: 16 }}>{a.name}</b><span className="sub">{[a.category, a.room].filter(Boolean).join(' · ')}</span></span>
              <span className="sub" style={{ color: '#45433F', fontSize: 13 }}>{[a.brand, a.model].filter(Boolean).join(' ') || '—'}{a.price != null ? ` · ${money(a.price)}` : ''}</span>
              <span className="sub">{(tasksOf[a.id] ?? []).length ? `งานบำรุงรักษา ${(tasksOf[a.id] ?? []).length} รายการ` : 'ยังไม่มีรอบบำรุงรักษา'}</span>
            </button>); })}
        </div>
        <aside className="stack" style={{ flex: '1 1 340px' }}>
          {!sel ? <Empty>เลือกของเพื่อดูรายละเอียด รอบบำรุงรักษา และประวัติ</Empty> : (
            <section className="card stack" style={{ gap: 12 }}>
              <div className="row"><h2 className="grow" style={{ fontSize: 20 }}>{sel.name}</h2><button className="btn sm ghost" aria-label="แก้ไขข้อมูล" onClick={() => setAssetForm({ a: sel })}><Icon name="edit" size={16} /></button></div>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '110px 1fr', gap: 6, fontSize: 13 }}>
                <dt className="m">ประเภท</dt><dd style={{ margin: 0 }}>{sel.category ?? '—'}</dd>
                <dt className="m">ตำแหน่ง</dt><dd style={{ margin: 0 }}>{sel.room ?? '—'}</dd>
                <dt className="m">ยี่ห้อ / รุ่น</dt><dd style={{ margin: 0 }}>{[sel.brand, sel.model].filter(Boolean).join(' ') || '—'}</dd>
                <dt className="m">ราคา</dt><dd style={{ margin: 0 }}>{sel.price != null ? money(sel.price) : '—'}</dd>
                <dt className="m">วันที่ซื้อ</dt><dd style={{ margin: 0 }}>{thDate(sel.bought_on)}</dd>
                <dt className="m">ประกันถึง</dt><dd style={{ margin: 0 }} className="row">{thDate(sel.warranty_until)} {warranty(sel.warranty_until)}</dd>
              </dl>
              {sel.notes && <p style={{ fontSize: 13, whiteSpace: 'pre-line' }}>{sel.notes}</p>}
              <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}><h3 className="grow" style={{ fontSize: 15 }}>รอบบำรุงรักษา</h3><button className="btn sm" onClick={() => setTaskForm({ assetId: sel.id })}>+ เพิ่มงาน</button></div>
              {(tasksOf[sel.id] ?? []).length === 0 && <p className="sub">ยังไม่มี เช่น "ล้างแอร์ ทุก 180 วัน"</p>}
              {(tasksOf[sel.id] ?? []).map((t) => { const d = dueLabel(t.next_due); return (
                <div key={t.id} className="stack" style={{ gap: 6, padding: 12, borderRadius: 12, background: 'var(--bg)' }}>
                  <div className="row"><b className="grow" style={{ fontSize: 14 }}>{t.task}</b><PriBadge p={t.priority} /><button className="btn sm ghost" aria-label="แก้ไขงาน" onClick={() => setTaskForm({ t, assetId: sel.id })}><Icon name="edit" size={14} /></button></div>
                  <div className="row wrap" style={{ gap: 8, fontSize: 12 }}><Tag text={d.text} color={d.color} bg={d.bg} /><span className="m">{t.frequency_days ? `ทุก ${t.frequency_days} วัน` : 'ไม่มีรอบ'} · ล่าสุด {thDate(t.last_done)}{t.cost != null ? ` · ครั้งละ ${money(t.cost)}` : ''}</span></div>
                  {(t.contact_name || t.contact_phone) && <div className="row" style={{ fontSize: 13 }}><span className="grow">{t.contact_name} {t.contact_phone}</span>{t.contact_phone && <a className="btn sm" href={`tel:${t.contact_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={14} />โทร</a>}</div>}
                  {t.notes && <p className="sub">{t.notes}</p>}
                  <button className="btn sm pr" onClick={() => done(t)}>ทำแล้ววันนี้</button>
                </div>); })}
              <div className="stack" style={{ gap: 6, borderTop: '1px solid var(--border)', paddingTop: 12 }}><h3 style={{ fontSize: 15 }}>ประวัติ</h3>
                {logs.filter((l) => (tasksOf[sel.id] ?? []).some((t) => t.id === l.item_id)).length === 0 && <p className="sub">ยังไม่มีประวัติ</p>}
                {logs.filter((l) => (tasksOf[sel.id] ?? []).some((t) => t.id === l.item_id)).map((l) => <div key={l.id} className="row" style={{ fontSize: 13 }}><span className="m" style={{ width: 90 }}>{thDate(l.done_on)}</span><span className="grow">{l.note ?? 'ทำแล้ว'}</span><b>{l.cost != null ? money(l.cost) : ''}</b></div>)}
              </div>
            </section>
          )}
        </aside>
      </div>
      {assetForm && <EntityForm title={assetForm.a ? 'แก้ไขข้อมูลของ' : 'ลงทะเบียนของ'} fields={ASSET_FIELDS} initial={assetForm.a ?? { category: CATS[0] }} onClose={() => setAssetForm(null)}
        onSubmit={async (v) => { if (assetForm.a) { must(await supabase.from('hm_assets').update(v).eq('id', assetForm.a.id)); must(await supabase.from('hm_items').update({ title: v.name, location: v.room }).eq('asset_id', assetForm.a.id)); } else { const a = must(await supabase.from('hm_assets').insert({ ...v, house_id: house.id }).select().single()) as Asset; setSelId(a.id); } await Promise.all([reloadA(), reloadT()]); }}
        onDelete={assetForm.a ? async () => { must(await supabase.from('hm_assets').delete().eq('id', assetForm.a!.id)); setSelId(null); await Promise.all([reloadA(), reloadT()]); } : undefined} />}
      {taskForm && <EntityForm title={taskForm.t ? 'แก้ไขงานบำรุงรักษา' : 'เพิ่มงานบำรุงรักษา'} fields={TASK_FIELDS} initial={taskForm.t ?? { priority: 'P2' }} onClose={() => setTaskForm(null)} onSubmit={saveTask}
        onDelete={taskForm.t ? async () => { must(await supabase.from('hm_items').delete().eq('id', taskForm.t!.id)); await reloadT(); } : undefined} />}
    </Page>
  );
}

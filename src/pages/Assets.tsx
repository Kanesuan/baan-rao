import { useMemo, useState } from 'react';
import { celebrate } from '../lib/celebrate';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { addDays, daysUntil, dueLabel, money, thDate, todayISO } from '../lib/format';
import type { Asset, Item, ItemLog } from '../lib/types';
import { DetailPanel, Empty, EntityForm, Icon, IconBox, Page, PriBadge, Tag, must, type Field } from '../components/ui';
import { useDialog } from '../components/dialog';

const CATS = ['เครื่องใช้ไฟฟ้า', 'ระบบในบ้าน', 'เฟอร์นิเจอร์', 'อิเล็กทรอนิกส์', 'ยานพาหนะ', 'อื่นๆ'];
const CAT_ICON: Record<string, string> = { 'เครื่องใช้ไฟฟ้า': 'bolt', 'ระบบในบ้าน': 'drop', 'เฟอร์นิเจอร์': 'home', 'อิเล็กทรอนิกส์': 'wifi', 'ยานพาหนะ': 'send', 'อื่นๆ': 'box' };
const ASSET_FIELDS: Field[] = [
  { key: 'name', label: 'ชื่อของ', full: true, required: true, placeholder: 'เช่น แอร์ห้องนอนใหญ่, ปั๊มน้ำ, รถเก๋ง' },
  { key: 'category', label: 'เป็นของประเภทไหน', type: 'select', options: CATS.map((c) => ({ value: c, label: c })) },
  { key: 'room', label: 'อยู่ห้องไหน', placeholder: 'เช่น ห้องนอนชั้น 2' },
  { key: 'brand', label: 'ยี่ห้อ', more: true, placeholder: 'เช่น Daikin' }, { key: 'model', label: 'รุ่น', more: true },
  { key: 'price', label: 'ราคาที่ซื้อ (บาท)', type: 'number', more: true }, { key: 'bought_on', label: 'วันที่ซื้อ', type: 'date', more: true },
  { key: 'warranty_until', label: 'ประกันหมดวันที่', type: 'date', more: true, hint: 'ดูได้จากใบรับประกัน ระบบจะเตือนก่อนหมด' },
  { key: 'notes', label: 'บันทึกอื่นๆ', type: 'textarea', more: true },
];
const TASK_FIELDS: Field[] = [
  { key: 'task', label: 'ต้องทำอะไร', full: true, required: true, placeholder: 'เช่น ล้างแอร์, เปลี่ยนไส้กรองน้ำ, เปลี่ยนน้ำมันเครื่อง' },
  { key: 'frequency_days', label: 'ทำทุกกี่วัน', type: 'number', placeholder: '180', hint: '30 = ทุกเดือน · 90 = ทุก 3 เดือน · 180 = ทุก 6 เดือน · 365 = ทุกปี' },
  { key: 'last_done', label: 'ทำครั้งล่าสุดเมื่อ', type: 'date', hint: 'ระบบจะคำนวณวันนัดครั้งหน้าให้' },
  { key: 'cost', label: 'ค่าใช้จ่ายต่อครั้ง (บาท)', type: 'number' },
  { key: 'contact_name', label: 'ช่าง / ร้านที่ติดต่อ', placeholder: 'เช่น ช่างสมชาย' }, { key: 'contact_phone', label: 'เบอร์โทร', type: 'tel', placeholder: '08x-xxx-xxxx' },
  { key: 'next_due', label: 'กำหนดวันนัดครั้งหน้าเอง', type: 'date', more: true, hint: 'เว้นว่างไว้ ระบบคำนวณให้' },
  { key: 'priority', label: 'สำคัญแค่ไหน', type: 'priority', more: true },
  { key: 'notes', label: 'บันทึกเพิ่มเติม', type: 'textarea', more: true },
];

function warranty(d: string | null) {
  if (!d) return null;
  const n = daysUntil(d);
  if (n < 0) return <Tag text="หมดประกันแล้ว" color="#5F5D58" bg="#EEEDE8" />;
  if (n <= 60) return <Tag text={`ประกันเหลือ ${n} วัน`} color="#8A520A" bg="#FDEFD9" />;
  return <Tag text={n > 365 ? `ยังมีประกันอีก ${Math.floor(n / 365)} ปี` : `ยังมีประกันอีก ${Math.floor(n / 30)} เดือน`} color="#1F7A44" bg="#DDF3E5" />;
}

export function AssetsPage() {
  const { house, toast } = useHouse();
  const dialog = useDialog();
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
    if (!(await dialog.confirm({ title: `${t.task} เสร็จแล้ววันนี้?`, message: t.frequency_days ? `ระบบจะนัดครั้งหน้าให้ วันที่ ${thDate(addDays(todayISO(), t.frequency_days))}` : 'บันทึกลงประวัติ', ok: 'ใช่ ทำเสร็จแล้ว', mood: 'cheer' }))) return;
    const today = todayISO();
    try {
      must(await supabase.from('hm_item_logs').insert({ item_id: t.id, house_id: house.id, done_on: today, cost: t.cost, note: t.task }));
      must(await supabase.from('hm_items').update({ last_done: today, next_due: t.frequency_days ? addDays(today, t.frequency_days) : null }).eq('id', t.id));
      celebrate(); toast('เก่งมาก! บันทึกแล้ว'); await Promise.all([reloadT(), reloadL()]);
    } catch (x) { toast(errMsg(x)); }
  }
  async function saveTask(v: Record<string, any>) {
    if (!v.next_due && v.last_done && v.frequency_days) v.next_due = addDays(v.last_done, v.frequency_days);
    const a = assets.find((x) => x.id === taskForm!.assetId)!;
    if (taskForm!.t) must(await supabase.from('hm_items').update(v).eq('id', taskForm!.t.id));
    else must(await supabase.from('hm_items').insert({ ...v, title: a.name, location: a.room, module: 'maint', asset_id: a.id, house_id: house.id }));
    await reloadT();
  }
  const selLogs = sel ? logs.filter((l) => (tasksOf[sel.id] ?? []).some((t) => t.id === l.item_id)) : [];

  return (
    <Page title="ของในบ้าน & ซ่อม" sub="แอร์ ทีวี ปั๊มน้ำ รถ — จดไว้ แล้วให้ระบบเตือนเวลาต้องล้าง/ซ่อม"
      help={<>1) กด <b>"เพิ่มของในบ้าน"</b> เช่น แอร์ห้องนอน<br />2) แตะที่ของชิ้นนั้น แล้วกด <b>"เพิ่มงานดูแล"</b> เช่น ล้างแอร์ทุก 180 วัน<br />3) ทำเสร็จแล้วกด <b>"ทำเสร็จแล้ววันนี้"</b> ระบบจะนัดครั้งหน้าให้เอง</>}
      action={<button className="btn warm lg" onClick={() => setAssetForm({})}><Icon name="plus" size={22} color="#fff" sw={2.4} />เพิ่มของในบ้าน</button>}>
      <section className="grid-auto">
        <div className="card"><p className="m">ต้องดูแลเร็วๆ นี้</p><b style={{ fontSize: 28, color: overdue ? 'var(--danger)' : dueSoon ? 'var(--warn)' : 'var(--ok)' }}>{overdue + dueSoon ? `${overdue + dueSoon} งาน` : 'ไม่มี'}</b>{overdue > 0 && <p style={{ color: 'var(--danger)', fontWeight: 600, fontSize: 14 }}>เลยกำหนดแล้ว {overdue} งาน</p>}</div>
        <div className="card"><p className="m">ของในบ้านที่จดไว้</p><b style={{ fontSize: 28 }}>{assets.length} ชิ้น</b><p className="sub">มูลค่ารวม {money(total)}</p></div>
        <div className="card"><p className="m">ประกันใกล้หมด (ใน 60 วัน)</p><b style={{ fontSize: 28 }}>{warrantySoon ? `${warrantySoon} ชิ้น` : 'ไม่มี'}</b></div>
      </section>
      <div className="tabs" role="tablist">
        {[['all', 'ทั้งหมด'], ['soon', 'ต้องดูแลเร็วๆ นี้'], ...CATS.map((c) => [c, c])].map(([k, l]) => { const n = assets.filter((a) => k === 'all' || (k === 'soon' ? soon(a) : a.category === k)).length; return (k === 'all' || n > 0) && <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({n})</button>; })}
      </div>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: '999 1 480px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 14 }}>
          {list.length === 0 && <div style={{ gridColumn: '1/-1' }}><Empty action={<button className="btn pr" onClick={() => setAssetForm({})}><Icon name="plus" size={20} />เพิ่มของในบ้าน</button>}>ยังไม่มีของในหมวดนี้</Empty></div>}
          {list.map((a) => { const t = nextTask(a); const d = t ? dueLabel(t.next_due) : null; return (
            <button key={a.id} onClick={() => setSelId(a.id)} aria-pressed={selId === a.id} className="card stack" style={{ gap: 10, textAlign: 'left', cursor: 'pointer', font: 'inherit', borderWidth: 2, borderColor: selId === a.id ? 'var(--primary)' : 'var(--border)' }}>
              <span className="row" style={{ gap: 12 }}><IconBox name={CAT_ICON[a.category ?? ''] ?? 'box'} color="#E07A1F" size={46} /><span className="grow" style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 17 }}>{a.name}</b><span className="sub">{[a.room, [a.brand, a.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || a.category}</span></span></span>
              {d ? <span style={{ padding: '8px 12px', borderRadius: 10, background: d.bg, color: d.color, fontWeight: 600, fontSize: 15 }}>{t!.task}: {d.text}</span> : <span className="sub">ยังไม่ได้ตั้งงานดูแล</span>}
              {warranty(a.warranty_until)}
            </button>); })}
        </div>
        <aside className="stack" style={{ flex: '1 1 340px', position: 'sticky', top: 16 }}>
          <DetailPanel title={sel?.name} onClose={() => setSelId(null)} empty={<Empty mood="happy">แตะที่ของชิ้นไหนก็ได้ เพื่อดูรายละเอียดและนัดดูแล</Empty>}>
            {sel && (<>
              <div className="row wrap" style={{ gap: 8 }}>{warranty(sel.warranty_until)}<span className="grow" /><button className="btn sm" onClick={() => setAssetForm({ a: sel })}><Icon name="edit" size={18} />แก้ไขข้อมูล</button></div>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '110px 1fr', gap: 8, fontSize: 15 }}>
                <dt className="m">ประเภท</dt><dd style={{ margin: 0 }}>{sel.category ?? '—'}</dd>
                <dt className="m">อยู่ที่</dt><dd style={{ margin: 0 }}>{sel.room ?? '—'}</dd>
                <dt className="m">ยี่ห้อ / รุ่น</dt><dd style={{ margin: 0 }}>{[sel.brand, sel.model].filter(Boolean).join(' ') || '—'}</dd>
                <dt className="m">ราคา</dt><dd style={{ margin: 0 }}>{sel.price != null ? money(sel.price) : '—'}</dd>
                <dt className="m">ซื้อเมื่อ</dt><dd style={{ margin: 0 }}>{thDate(sel.bought_on)}</dd>
                <dt className="m">ประกันถึง</dt><dd style={{ margin: 0 }}>{thDate(sel.warranty_until)}</dd>
              </dl>
              {sel.notes && <p style={{ fontSize: 15, whiteSpace: 'pre-line' }}>{sel.notes}</p>}
              <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}><h3 className="grow" style={{ fontSize: 18 }}>งานดูแล / ซ่อม</h3><button className="btn sm pr" onClick={() => setTaskForm({ assetId: sel.id })}><Icon name="plus" size={18} />เพิ่มงานดูแล</button></div>
              {(tasksOf[sel.id] ?? []).length === 0 && <p className="m">ยังไม่มี ลองเพิ่ม เช่น "ล้างแอร์ ทุก 180 วัน"</p>}
              {(tasksOf[sel.id] ?? []).map((t) => { const d = dueLabel(t.next_due); return (
                <div key={t.id} className="stack" style={{ gap: 8, padding: 14, borderRadius: 14, background: 'var(--bg)' }}>
                  <div className="row"><b className="grow" style={{ fontSize: 17 }}>{t.task}</b>{t.priority !== 'P2' && <PriBadge p={t.priority} />}</div>
                  <span style={{ padding: '6px 12px', borderRadius: 10, background: d.bg, color: d.color, fontWeight: 600, alignSelf: 'flex-start' }}>{d.text}</span>
                  <span className="m" style={{ fontSize: 14 }}>{t.frequency_days ? `ทำทุก ${t.frequency_days} วัน` : 'ไม่มีรอบประจำ'} · ครั้งล่าสุด {thDate(t.last_done)}{t.cost != null ? ` · ครั้งละ ${money(t.cost)}` : ''}</span>
                  {(t.contact_name || t.contact_phone) && <div className="row" style={{ fontSize: 15 }}><span className="grow">{t.contact_name} {t.contact_phone}</span>{t.contact_phone && <a className="btn sm" href={`tel:${t.contact_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={18} />โทรหา</a>}</div>}
                  {t.notes && <p className="sub">{t.notes}</p>}
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn sm" onClick={() => setTaskForm({ t, assetId: sel.id })}><Icon name="edit" size={18} />แก้ไข</button>
                    <button className="btn pr grow" onClick={() => done(t)}><Icon name="check" size={20} sw={2.6} />ทำเสร็จแล้ววันนี้</button>
                  </div>
                </div>); })}
              <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 14 }}><h3 style={{ fontSize: 18 }}>เคยทำอะไรไปแล้วบ้าง</h3>
                {selLogs.length === 0 && <p className="m">ยังไม่มีประวัติ</p>}
                {selLogs.map((l) => <div key={l.id} className="row" style={{ fontSize: 15 }}><span className="m" style={{ width: 100 }}>{thDate(l.done_on)}</span><span className="grow">{l.note ?? 'ทำแล้ว'}</span><b>{l.cost != null ? money(l.cost) : ''}</b></div>)}
              </div>
            </>)}
          </DetailPanel>
        </aside>
      </div>
      {assetForm && <EntityForm title={assetForm.a ? 'แก้ไขข้อมูลของ' : 'เพิ่มของในบ้าน'} fields={ASSET_FIELDS} initial={assetForm.a ?? { category: CATS[0] }} onClose={() => setAssetForm(null)} deleteLabel="ลบของชิ้นนี้"
        onSubmit={async (v) => { if (assetForm.a) { must(await supabase.from('hm_assets').update(v).eq('id', assetForm.a.id)); must(await supabase.from('hm_items').update({ title: v.name, location: v.room }).eq('asset_id', assetForm.a.id)); } else { const a = must(await supabase.from('hm_assets').insert({ ...v, house_id: house.id }).select().single()) as Asset; setSelId(a.id); } await Promise.all([reloadA(), reloadT()]); }}
        onDelete={assetForm.a ? async () => { must(await supabase.from('hm_assets').delete().eq('id', assetForm.a!.id)); setSelId(null); await Promise.all([reloadA(), reloadT()]); } : undefined} />}
      {taskForm && <EntityForm title={taskForm.t ? 'แก้ไขงานดูแล' : 'เพิ่มงานดูแล'} fields={TASK_FIELDS} initial={taskForm.t ?? { priority: 'P2' }} onClose={() => setTaskForm(null)} onSubmit={saveTask} deleteLabel="ลบงานนี้"
        onDelete={taskForm.t ? async () => { must(await supabase.from('hm_items').delete().eq('id', taskForm.t!.id)); await reloadT(); } : undefined} />}
    </Page>
  );
}

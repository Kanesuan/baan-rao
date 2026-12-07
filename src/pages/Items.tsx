import { useState } from 'react';
import { celebrate } from '../lib/celebrate';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY, addDays, darker, dueLabel, money, shade, thDate, todayISO, type Priority } from '../lib/format';
import type { Item, ItemLog, ItemModule, Shopping } from '../lib/types';
import { Avatar, DetailPanel, Empty, EntityForm, Icon, IconBox, Page, PriBadge, must, type Field } from '../components/ui';
import { useDialog } from '../components/dialog';

const META: Record<ItemModule, { title: string; sub: string; add: string; color: string; icon: string; help: React.ReactNode }> = {
  maint: { title: 'ซ่อมบำรุง', sub: '', add: 'เพิ่มรายการ', color: '#E07A1F', icon: 'wrench', help: null },
  clean: { title: 'ทำความสะอาด', sub: 'แต่ละที่ในบ้าน ทำล่าสุดเมื่อไร ใครรับผิดชอบ', add: 'เพิ่มงานบ้าน', color: '#14998B', icon: 'sparkles',
    help: <>1) กด <b>"เพิ่มงานบ้าน"</b> เช่น ขัดห้องน้ำชั้น 2 ทุก 7 วัน<br />2) ทำเสร็จแล้วแตะการ์ด แล้วกด <b>"ทำเสร็จแล้ววันนี้"</b><br />ด้านล่างมี <b>รายการของที่ต้องซื้อ</b> จดไว้ไปซื้อทีเดียว</> },
  plan: { title: 'แผนในอนาคต', sub: 'สิ่งที่อยากทำ ของที่อยากซื้อ เรียงตามความสำคัญ', add: 'เพิ่มแผนใหม่', color: '#7A4FD6', icon: 'flag',
    help: <>จดสิ่งที่อยากทำ เช่น ทาสีบ้าน เปลี่ยนหลังคา ซื้อรถ<br />ระบบจะแบ่งเป็น 4 ช่องตามความสำคัญ ให้เห็นว่าควรทำอะไรก่อน<br />ใส่งบประมาณและเงินที่เก็บแล้ว เพื่อดูว่าใกล้ถึงเป้าแค่ไหน</> },
};

export function ItemsPage({ module }: { module: ItemModule }) {
  const { house, active, nameOf, toast } = useHouse();
  const dialog = useDialog();
  const [items, reload] = useRows<Item>('hm_items', { order: 'next_due', filter: (q) => q.eq('module', module) });
  const [logs, reloadLogs] = useRows<ItemLog>('hm_item_logs', { order: 'done_on', asc: false });
  const [form, setForm] = useState<{ item?: Item } | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const meta = META[module];
  const sel = items.find((i) => i.id === selId) ?? null;
  const people = [{ value: '', label: '— ยังไม่ระบุ —' }, ...active.map((m) => ({ value: m.user_id, label: m.display_name }))];

  const fields: Field[] = module === 'plan'
    ? [
      { key: 'title', label: 'อยากทำอะไร', full: true, required: true, placeholder: 'เช่น ทาสีบ้านใหม่, ซื้อตู้เย็น' },
      { key: 'priority', label: 'สำคัญแค่ไหน', type: 'priority' },
      { key: 'budget', label: 'งบประมาณ (บาท)', type: 'number' }, { key: 'saved', label: 'เก็บเงินไว้แล้ว (บาท)', type: 'number' },
      { key: 'next_due', label: 'อยากเริ่มเมื่อไร', type: 'date' },
      { key: 'stage', label: 'ตอนนี้ถึงไหนแล้ว', type: 'select', options: ['ไอเดีย', 'กำลังหาข้อมูล', 'ได้ใบเสนอราคา', 'นัดช่างแล้ว', 'กำลังทำ', 'เสร็จแล้ว'].map((s) => ({ value: s, label: s })) },
      { key: 'assignee', label: 'ใครดูแลเรื่องนี้', type: 'select', options: people, more: true },
      { key: 'contact_name', label: 'ช่าง / ร้าน', more: true }, { key: 'contact_phone', label: 'เบอร์โทร', type: 'tel', more: true },
      { key: 'notes', label: 'รายละเอียดอื่นๆ', type: 'textarea', more: true },
    ]
    : [
      { key: 'title', label: 'ที่ไหน', full: true, required: true, placeholder: 'เช่น ห้องน้ำชั้น 2, ครัว, สนามหน้าบ้าน' },
      { key: 'task', label: 'ทำอะไร', placeholder: 'เช่น ขัดห้องน้ำ, ถูพื้น, ตัดหญ้า' },
      { key: 'frequency_days', label: 'ทำทุกกี่วัน', type: 'number', placeholder: '7', hint: '1 = ทุกวัน · 7 = ทุกสัปดาห์ · 30 = ทุกเดือน' },
      { key: 'assignee', label: 'ใครรับผิดชอบ', type: 'select', options: people },
      { key: 'last_done', label: 'ทำครั้งล่าสุดเมื่อ', type: 'date' },
      { key: 'location', label: 'ชั้น / โซน', more: true },
      { key: 'next_due', label: 'กำหนดครั้งหน้าเอง', type: 'date', more: true, hint: 'เว้นว่างไว้ ระบบคำนวณให้' },
      { key: 'cost', label: 'ค่าใช้จ่ายต่อครั้ง (บาท)', type: 'number', more: true, hint: 'เช่น จ้างแม่บ้าน' },
      { key: 'priority', label: 'สำคัญแค่ไหน', type: 'priority', more: true },
      { key: 'contact_name', label: 'ติดต่อใคร', more: true }, { key: 'contact_phone', label: 'เบอร์โทร', type: 'tel', more: true },
      { key: 'notes', label: 'ต้องใช้อะไร / รายละเอียด', type: 'textarea', more: true },
    ];

  async function submit(v: Record<string, any>) {
    if (!v.next_due && v.last_done && v.frequency_days) v.next_due = addDays(v.last_done, v.frequency_days);
    if (form?.item) must(await supabase.from('hm_items').update(v).eq('id', form.item.id));
    else must(await supabase.from('hm_items').insert({ ...v, module, house_id: house.id }));
    await reload();
  }
  async function done(i: Item) {
    if (!(await dialog.confirm({ title: `${i.task ?? i.title} เสร็จแล้ว?`, message: i.frequency_days ? `ครั้งหน้า: ${thDate(addDays(todayISO(), i.frequency_days))}` : undefined, ok: 'ใช่ ทำเสร็จแล้ว', mood: 'cheer' }))) return;
    const today = todayISO();
    try {
      must(await supabase.from('hm_item_logs').insert({ item_id: i.id, house_id: house.id, done_on: today, cost: i.cost, note: i.task }));
      must(await supabase.from('hm_items').update({ last_done: today, next_due: i.frequency_days ? addDays(today, i.frequency_days) : null }).eq('id', i.id));
      celebrate(); toast('เก่งมาก! บันทึกแล้ว'); await Promise.all([reload(), reloadLogs()]);
    } catch (x) { toast(errMsg(x)); }
  }

  const action = <button className="btn warm lg" onClick={() => setForm({})}><Icon name="plus" size={22} color="#fff" sw={2.4} />{meta.add}</button>;
  const formEl = form && <EntityForm title={form.item ? 'แก้ไข' : meta.add} fields={fields} initial={form.item ?? (module === 'plan' ? { priority: 'P2', stage: 'ไอเดีย' } : { priority: 'P2' })} onClose={() => setForm(null)} onSubmit={submit}
    onDelete={form.item ? async () => { must(await supabase.from('hm_items').delete().eq('id', form.item!.id)); setSelId(null); await reload(); } : undefined} />;

  if (module === 'plan') {
    const Q: [Priority, string][] = [['P1', 'ทำก่อนเลย'], ['P2', 'วางแผนไว้ ทำให้ทัน'], ['P3', 'ทำเร็วๆ หรือฝากคนอื่น'], ['P4', 'ไว้ทีหลังได้']];
    const budget = items.reduce((t, i) => t + Number(i.budget ?? 0), 0); const saved = items.reduce((t, i) => t + Number(i.saved ?? 0), 0);
    return (
      <Page title={meta.title} sub={meta.sub} help={meta.help} action={action}>
        <section className="grid-auto">
          <div className="card"><p className="m">แผนทั้งหมด</p><b style={{ fontSize: 28 }}>{items.length} แผน</b></div>
          <div className="card"><p className="m">ต้องใช้เงินรวม</p><b style={{ fontSize: 28 }}>{money(budget)}</b></div>
          <div className="card"><p className="m">เก็บเงินได้แล้ว</p><b style={{ fontSize: 28, color: 'var(--ok)' }}>{money(saved)}</b><div className="bar" style={{ marginTop: 8 }}><span style={{ width: `${budget ? Math.min(100, (saved / budget) * 100) : 0}%`, background: 'var(--ok)' }} /></div><p className="sub">{budget ? Math.round((saved / budget) * 100) : 0}% ของงบ</p></div>
        </section>
        {items.length === 0 && <Empty action={<button className="btn pr" onClick={() => setForm({})}><Icon name="plus" size={20} />{meta.add}</button>}>ยังไม่มีแผน ลองจดสิ่งที่อยากทำไว้สักอย่าง</Empty>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
          {Q.map(([p, t]) => { const o = PRIORITY[p].o; const list = items.filter((i) => i.priority === p); return (
            <section key={p} className="stack" style={{ gap: 12, borderRadius: 20, padding: 14, background: shade(meta.color, 0.05 + o * 0.08) }}>
              <div className="row" style={{ borderRadius: 14, padding: '12px 16px', background: shade(meta.color, Math.max(0.2, o)), color: o >= 0.6 ? '#fff' : darker(meta.color, 0.55) }}>
                <div className="grow"><h2 style={{ fontSize: 18 }}>{t}</h2><p style={{ fontSize: 14 }}>{PRIORITY[p].label}</p></div><b style={{ fontSize: 15 }}>{list.length} แผน</b>
              </div>
              {list.length === 0 && <p className="sub" style={{ padding: '4px 6px 8px', fontSize: 14 }}>ยังไม่มีแผนในช่องนี้</p>}
              {list.map((i) => (
                <button key={i.id} onClick={() => setForm({ item: i })} className="card stack" style={{ padding: 16, gap: 8, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
                  <div className="row"><b className="grow" style={{ fontSize: 17 }}>{i.title}</b>{i.assignee && <Avatar id={i.assignee} name={nameOf(i.assignee)} size={30} />}</div>
                  <div className="row wrap" style={{ gap: '4px 14px', fontSize: 15, color: '#45433F' }}>{i.next_due && <span>เริ่ม {thDate(i.next_due)}</span>}{i.budget != null && <span>งบ {money(i.budget)}</span>}{i.stage && <span className="st" style={{ background: '#fff', border: '1px solid var(--border)' }}>{i.stage}</span>}</div>
                  {Number(i.budget) > 0 && <div className="stack" style={{ gap: 4 }}><b style={{ fontSize: 14, color: '#5B33A8' }}>เก็บแล้ว {money(i.saved)} ({Math.round((Number(i.saved ?? 0) / Number(i.budget)) * 100)}%)</b><div className="bar"><span style={{ width: `${Math.min(100, (Number(i.saved ?? 0) / Number(i.budget)) * 100)}%`, background: meta.color }} /></div></div>}
                  {i.notes && <p className="sub">{i.notes}</p>}
                  <span className="sub" style={{ color: 'var(--primary)', fontWeight: 600 }}>แตะเพื่อแก้ไข</span>
                </button>
              ))}
            </section>); })}
        </div>
        {formEl}
      </Page>
    );
  }

  return (
    <Page title={meta.title} sub={meta.sub} help={meta.help} action={action}>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div className="stack" style={{ flex: '999 1 480px', gap: 12 }}>
          {items.length === 0 && <Empty action={<button className="btn pr" onClick={() => setForm({})}><Icon name="plus" size={20} />{meta.add}</button>}>ยังไม่มีงานบ้าน ลองเพิ่ม เช่น "ขัดห้องน้ำ ทุก 7 วัน"</Empty>}
          {items.map((i) => { const d = dueLabel(i.next_due); return (
            <div key={i.id} className="task" style={{ flexWrap: 'wrap', borderWidth: 2, borderColor: selId === i.id ? 'var(--primary)' : 'var(--border)' }}>
              <button onClick={() => setSelId(i.id)} className="row grow" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit', gap: 14, minWidth: 220 }}>
                <IconBox name={meta.icon} color={meta.color} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 17 }}>{i.task ? `${i.task} · ${i.title}` : i.title}</b>
                  <span style={{ fontSize: 14, fontWeight: 600, color: d.color }}>{d.text}</span>
                  <span className="sub" style={{ display: 'block' }}>{i.frequency_days ? `ทุก ${i.frequency_days} วัน · ` : ''}ล่าสุด {thDate(i.last_done)}{i.assignee ? ` · ${nameOf(i.assignee)}รับผิดชอบ` : ''}</span>
                </span>
              </button>
              <button className="btn pr" style={{ marginLeft: 'auto' }} onClick={() => done(i)}><Icon name="check" size={20} sw={2.6} />ทำเสร็จแล้ว</button>
            </div>); })}
          {module === 'clean' && <ShoppingList />}
        </div>
        <aside className="stack" style={{ flex: '1 1 320px', position: 'sticky', top: 16 }}>
          <DetailPanel title={sel ? (sel.task ? `${sel.task} · ${sel.title}` : sel.title) : undefined} onClose={() => setSelId(null)} empty={<Empty mood="happy">แตะที่งานไหนก็ได้ เพื่อดูรายละเอียดและประวัติ</Empty>}>
            {sel && (<>
              <div className="row wrap" style={{ gap: 8 }}>{sel.priority !== 'P2' && <PriBadge p={sel.priority} />}<span className="grow" /><button className="btn sm" onClick={() => setForm({ item: sel })}><Icon name="edit" size={18} />แก้ไข</button></div>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, fontSize: 15 }}>
                <dt className="m">ที่ไหน</dt><dd style={{ margin: 0 }}>{[sel.title, sel.location].filter(Boolean).join(' · ')}</dd>
                <dt className="m">ทำล่าสุด</dt><dd style={{ margin: 0 }}>{thDate(sel.last_done)}</dd>
                <dt className="m">ครั้งหน้า</dt><dd style={{ margin: 0 }}>{thDate(sel.next_due)}</dd>
                <dt className="m">รับผิดชอบ</dt><dd style={{ margin: 0 }}>{sel.assignee ? nameOf(sel.assignee) : '—'}</dd>
                {sel.cost != null && <><dt className="m">ค่าใช้จ่าย</dt><dd style={{ margin: 0 }}>{money(sel.cost)}</dd></>}
              </dl>
              {(sel.contact_name || sel.contact_phone) && <div className="row" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)' }}><div className="grow"><b>{sel.contact_name}</b><p className="sub">{sel.contact_phone}</p></div>{sel.contact_phone && <a className="btn sm pr" href={`tel:${sel.contact_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={18} color="#fff" />โทรหา</a>}</div>}
              {sel.notes && <p style={{ fontSize: 15, whiteSpace: 'pre-line' }}>{sel.notes}</p>}
              <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12 }}><h3 style={{ fontSize: 17 }}>เคยทำเมื่อไรบ้าง</h3>
                {logs.filter((l) => l.item_id === sel.id).length === 0 && <p className="m">ยังไม่มีประวัติ</p>}
                {logs.filter((l) => l.item_id === sel.id).slice(0, 10).map((l) => <div key={l.id} className="row" style={{ fontSize: 15 }}><span className="m" style={{ width: 100 }}>{thDate(l.done_on)}</span><span className="grow">{l.note ?? 'ทำแล้ว'}</span><b>{l.cost != null ? money(l.cost) : ''}</b></div>)}
              </div>
              <button className="btn pr lg" onClick={() => done(sel)}><Icon name="check" size={22} sw={2.6} />ทำเสร็จแล้ววันนี้</button>
            </>)}
          </DetailPanel>
        </aside>
      </div>
      {formEl}
    </Page>
  );
}

function ShoppingList() {
  const { house, toast } = useHouse();
  const [rows, reload] = useRows<Shopping>('hm_shopping', { order: 'created_at' });
  const [name, setName] = useState(''); const [price, setPrice] = useState('');
  const left = rows.filter((r) => !r.done);
  async function add(e: React.FormEvent) { e.preventDefault(); if (!name.trim()) return; const { error } = await supabase.from('hm_shopping').insert({ house_id: house.id, name: name.trim(), price: price ? Number(price) : null }); if (error) toast(errMsg(error)); setName(''); setPrice(''); await reload(); }
  async function toggle(r: Shopping) { await supabase.from('hm_shopping').update({ done: !r.done }).eq('id', r.id); await reload(); }
  async function clear() { await supabase.from('hm_shopping').delete().eq('house_id', house.id).eq('done', true); await reload(); }
  return (
    <section className="card stack" style={{ gap: 12, marginTop: 8 }}>
      <div className="row"><IconBox name="cart" color="#237A47" size={44} /><h2 className="ttl grow">ของที่ต้องซื้อ</h2><span className="m">เหลือ {left.length} อย่าง</span></div>
      {rows.length === 0 && <p className="m">ยังไม่มี พิมพ์ชื่อของแล้วกด "เพิ่ม"</p>}
      {rows.map((r) => (
        <label key={r.id} className="row" style={{ cursor: 'pointer', gap: 12, padding: '10px 12px', borderRadius: 12, background: r.done ? '#F4F1EA' : 'var(--bg)', minHeight: 52 }}>
          <input type="checkbox" checked={r.done} onChange={() => toggle(r)} style={{ width: 26, height: 26, minHeight: 26, accentColor: '#1E5B4F', flex: 'none' }} />
          <span className="grow" style={{ fontSize: 17, textDecoration: r.done ? 'line-through' : 'none', color: r.done ? '#8C8A84' : undefined }}>{r.name}</span>
          {r.price != null && <b>{money(r.price)}</b>}
        </label>))}
      <form onSubmit={add} className="row wrap" style={{ gap: 8 }}>
        <input aria-label="ชื่อของ" placeholder="เช่น น้ำยาล้างจาน" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: '3 1 180px', width: 'auto' }} />
        <input aria-label="ราคาโดยประมาณ" placeholder="ราคา ฿ (ถ้ารู้)" type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} style={{ flex: '1 1 110px', width: 'auto' }} />
        <button className="btn pr"><Icon name="plus" size={20} />เพิ่ม</button>
      </form>
      <div className="row wrap"><span className="m grow">ประมาณ {money(left.reduce((t, r) => t + Number(r.price ?? 0), 0))}</span>{rows.some((r) => r.done) && <button className="btn sm" onClick={clear}><Icon name="trash" size={18} />เอาที่ซื้อแล้วออก</button>}</div>
    </section>
  );
}

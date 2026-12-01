import { useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { PRIORITY, PRIORITY_OPTIONS, addDays, darker, dueLabel, money, shade, thDate, todayISO, type Priority } from '../lib/format';
import type { Item, ItemLog, ItemModule, Shopping } from '../lib/types';
import { Avatar, Empty, EntityForm, Icon, Page, PriBadge, Tag, must, type Field } from '../components/ui';

const META: Record<ItemModule, { title: string; sub: string; add: string; color: string }> = {
  maint: { title: 'บำรุงรักษา', sub: 'ทำล่าสุดเมื่อไหร่ ใช้เงินเท่าไหร่ ติดต่อใคร เบอร์อะไร', add: 'เพิ่มรายการ', color: '#E07A1F' },
  clean: { title: 'ทำความสะอาด', sub: 'แต่ละพื้นที่ทำล่าสุดเมื่อไหร่ ใครรับผิดชอบ ต้องซื้ออะไร', add: 'เพิ่มพื้นที่', color: '#14998B' },
  plan: { title: 'แผนอนาคต', sub: 'จัดลำดับตามความเร่งด่วนและความสำคัญ · งบประมาณ · เริ่มเมื่อไหร่', add: 'เพิ่มแผน', color: '#7A4FD6' },
};

export function ItemsPage({ module }: { module: ItemModule }) {
  const { house, active, nameOf, toast } = useHouse();
  const [items, reload] = useRows<Item>('hm_items', { order: 'next_due', filter: (q) => q.eq('module', module) });
  const [logs, reloadLogs] = useRows<ItemLog>('hm_item_logs', { order: 'done_on', asc: false });
  const [form, setForm] = useState<{ item?: Item } | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const meta = META[module];
  const sel = items.find((i) => i.id === selId) ?? null;
  const people = [{ value: '', label: '— ไม่ระบุ —' }, ...active.map((m) => ({ value: m.user_id, label: m.display_name }))];

  const fields: Field[] = module === 'plan'
    ? [{ key: 'title', label: 'ชื่อแผน', full: true, required: true }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'next_due', label: 'จะเริ่มเมื่อไหร่', type: 'date' }, { key: 'budget', label: 'งบประมาณ (บาท)', type: 'number' }, { key: 'saved', label: 'เก็บเงินแล้ว (บาท)', type: 'number' }, { key: 'stage', label: 'สถานะ', type: 'select', options: ['ไอเดีย', 'กำลังหาข้อมูล', 'ได้ใบเสนอราคา', 'นัดช่างแล้ว', 'กำลังทำ', 'เสร็จแล้ว'].map((s) => ({ value: s, label: s })) }, { key: 'assignee', label: 'ผู้รับผิดชอบ', type: 'select', options: people }, { key: 'contact_name', label: 'ติดต่อ (ช่าง/ร้าน)' }, { key: 'contact_phone', label: 'เบอร์โทร' }, { key: 'notes', label: 'รายละเอียดอื่นๆ', type: 'textarea' }]
    : [{ key: 'title', label: module === 'maint' ? 'ชื่อสิ่งของ' : 'พื้นที่', full: true, required: true, placeholder: module === 'maint' ? 'เช่น แอร์ห้องนอนใหญ่' : 'เช่น ห้องน้ำชั้น 3' }, { key: 'location', label: module === 'maint' ? 'ตำแหน่ง / รุ่น' : 'ชั้น', placeholder: module === 'clean' ? 'ชั้น 3' : '' }, { key: 'task', label: 'งานที่ทำ', placeholder: module === 'maint' ? 'ล้างแอร์' : 'ขัดห้องน้ำ' }, { key: 'frequency_days', label: 'ทำทุกกี่วัน', type: 'number', placeholder: '180' }, { key: 'last_done', label: 'ทำล่าสุด', type: 'date' }, { key: 'next_due', label: 'ครั้งถัดไป (เว้นว่าง = คำนวณให้)', type: 'date' }, { key: 'cost', label: 'ค่าใช้จ่ายต่อครั้ง', type: 'number' }, { key: 'priority', label: 'ความสำคัญ', type: 'select', options: PRIORITY_OPTIONS }, { key: 'assignee', label: 'ผู้รับผิดชอบ', type: 'select', options: people }, { key: 'contact_name', label: 'ติดต่อใคร' }, { key: 'contact_phone', label: 'เบอร์โทร' }, { key: 'notes', label: module === 'clean' ? 'ต้องซื้ออะไร / รายละเอียด' : 'รายละเอียดอื่นๆ', type: 'textarea' }];

  async function submit(v: Record<string, any>) {
    if (!v.next_due && v.last_done && v.frequency_days) v.next_due = addDays(v.last_done, v.frequency_days);
    if (form?.item) must(await supabase.from('hm_items').update(v).eq('id', form.item.id));
    else must(await supabase.from('hm_items').insert({ ...v, module, house_id: house.id }));
    await reload();
  }
  async function done(i: Item) {
    const today = todayISO();
    try {
      must(await supabase.from('hm_item_logs').insert({ item_id: i.id, house_id: house.id, done_on: today, cost: i.cost }));
      must(await supabase.from('hm_items').update({ last_done: today, next_due: i.frequency_days ? addDays(today, i.frequency_days) : null }).eq('id', i.id));
      toast('บันทึกว่าทำแล้ว'); await Promise.all([reload(), reloadLogs()]);
    } catch (x) { toast(errMsg(x)); }
  }

  const action = <button className="btn pr" onClick={() => setForm({})}><Icon name="plus" size={18} color="#fff" sw={2} />{meta.add}</button>;

  if (module === 'plan') {
    const Q: [Priority, string, string][] = [['P1', 'ทำเลย', 'เร่งด่วน · สำคัญ'], ['P2', 'วางแผน', 'สำคัญ · ไม่เร่งด่วน'], ['P3', 'มอบหมาย / ทำเร็วๆ', 'เร่งด่วน · ไม่สำคัญ'], ['P4', 'ไว้ทีหลัง', 'ไม่เร่งด่วน · ไม่สำคัญ']];
    const budget = items.reduce((t, i) => t + Number(i.budget ?? 0), 0); const saved = items.reduce((t, i) => t + Number(i.saved ?? 0), 0);
    return (
      <Page title={meta.title} sub={meta.sub} action={action}>
        <section className="grid-auto">
          <div className="card"><p className="m" style={{ fontSize: 13 }}>แผนทั้งหมด</p><b style={{ fontSize: 24 }}>{items.length} แผน</b></div>
          <div className="card"><p className="m" style={{ fontSize: 13 }}>งบประมาณรวม</p><b style={{ fontSize: 24 }}>{money(budget)}</b></div>
          <div className="card"><p className="m" style={{ fontSize: 13 }}>เก็บเงินแล้ว</p><b style={{ fontSize: 24 }}>{money(saved)}</b><p className="sub">{budget ? Math.round((saved / budget) * 100) : 0}% ของงบ</p></div>
        </section>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 16 }}>
          {Q.map(([p, t, d]) => { const o = PRIORITY[p].o; const list = items.filter((i) => i.priority === p); return (
            <section key={p} className="stack" style={{ gap: 12, borderRadius: 18, padding: 14, background: shade(meta.color, 0.05 + o * 0.1) }}>
              <div className="row" style={{ borderRadius: 12, padding: '10px 14px', background: shade(meta.color, o), color: o >= 0.6 ? '#fff' : darker(meta.color, 0.5) }}><div className="grow"><h2 style={{ fontSize: 16 }}>{t}</h2><p style={{ fontSize: 12 }}>{d}</p></div><b style={{ fontSize: 12 }}>{list.length} แผน</b></div>
              {list.length === 0 && <p className="sub" style={{ padding: '4px 4px 8px' }}>ยังไม่มีแผนในช่องนี้</p>}
              {list.map((i) => (
                <button key={i.id} onClick={() => setForm({ item: i })} className="card stack" style={{ padding: '14px 16px', gap: 8, textAlign: 'left', cursor: 'pointer' }}>
                  <div className="row"><b className="grow" style={{ fontSize: 15 }}>{i.title}</b>{i.assignee && <Avatar id={i.assignee} name={nameOf(i.assignee)} size={24} />}</div>
                  <div className="row wrap sub" style={{ gap: '4px 14px', color: '#45433F', fontSize: 13 }}><span>เริ่ม {thDate(i.next_due)}</span><span>งบ {money(i.budget)}</span>{i.stage && <span>สถานะ: {i.stage}</span>}</div>
                  {Number(i.budget) > 0 && <div className="stack" style={{ gap: 4 }}><b style={{ fontSize: 12, color: '#5B33A8' }}>เก็บแล้ว {money(i.saved)} ({Math.round((Number(i.saved ?? 0) / Number(i.budget)) * 100)}%)</b><div className="bar"><span style={{ width: `${Math.min(100, (Number(i.saved ?? 0) / Number(i.budget)) * 100)}%`, background: meta.color }} /></div></div>}
                  {i.notes && <p className="sub">{i.notes}</p>}
                </button>
              ))}
            </section>); })}
        </div>
        {form && <EntityForm title={form.item ? 'แก้ไขแผน' : 'เพิ่มแผน'} fields={fields} initial={form.item ?? { priority: 'P2', stage: 'ไอเดีย' }} onClose={() => setForm(null)} onSubmit={submit} onDelete={form.item ? async () => { must(await supabase.from('hm_items').delete().eq('id', form.item!.id)); await reload(); } : undefined} />}
      </Page>
    );
  }

  return (
    <Page title={meta.title} sub={meta.sub} action={action}>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: '999 1 520px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
          {items.length === 0 && <Empty>ยังไม่มีรายการ กด "{meta.add}"</Empty>}
          {items.map((i) => { const d = dueLabel(i.next_due); return (
            <button key={i.id} onClick={() => setSelId(i.id)} aria-pressed={selId === i.id} className="card stack" style={{ gap: 10, textAlign: 'left', cursor: 'pointer', border: selId === i.id ? '2px solid var(--primary)' : undefined }}>
              <span className="row" style={{ width: '100%' }}><Tag text={d.text} color={d.color} bg={d.bg} /><span className="grow" /><PriBadge p={i.priority} /></span>
              <span><b style={{ display: 'block', fontSize: 16 }}>{i.title}</b><span className="sub">{i.location}</span></span>
              <span className="stack" style={{ gap: 4, fontSize: 13, color: '#45433F' }}>
                {i.task && <span>งาน: {i.task}{i.frequency_days ? ` · ทุก ${i.frequency_days} วัน` : ''}</span>}
                <span>ทำล่าสุด {thDate(i.last_done)}</span>
                {i.cost != null && <span>ครั้งละ {money(i.cost)}</span>}
                {(i.contact_name || i.contact_phone) && <span>ติดต่อ {i.contact_name} {i.contact_phone}</span>}
                {i.assignee && <span>ผู้รับผิดชอบ: {nameOf(i.assignee)}</span>}
              </span>
            </button>); })}
        </div>
        <aside className="stack" style={{ flex: '1 1 320px' }}>
          {sel ? (
            <section className="card stack" style={{ gap: 12 }}>
              <div className="row"><h2 className="grow" style={{ fontSize: 20 }}>{sel.title}</h2><button className="btn sm ghost" aria-label="แก้ไข" onClick={() => setForm({ item: sel })}><Icon name="edit" size={16} /></button></div>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, fontSize: 13 }}>
                <dt className="m">ตำแหน่ง</dt><dd style={{ margin: 0 }}>{sel.location ?? '—'}</dd>
                <dt className="m">ทำล่าสุด</dt><dd style={{ margin: 0 }}>{thDate(sel.last_done)}</dd>
                <dt className="m">ครั้งถัดไป</dt><dd style={{ margin: 0 }}>{thDate(sel.next_due)}</dd>
                <dt className="m">ค่าใช้จ่าย</dt><dd style={{ margin: 0 }}>{sel.cost != null ? money(sel.cost) : '—'}</dd>
              </dl>
              {(sel.contact_name || sel.contact_phone) && <div className="row" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)' }}><div className="grow"><b style={{ fontSize: 14 }}>{sel.contact_name}</b><p className="sub">{sel.contact_phone}</p></div>{sel.contact_phone && <a className="btn sm pr" href={`tel:${sel.contact_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={16} color="#fff" />โทร</a>}</div>}
              {sel.notes && <p style={{ fontSize: 13, whiteSpace: 'pre-line' }}>{sel.notes}</p>}
              <div className="stack" style={{ gap: 6, borderTop: '1px solid var(--border)', paddingTop: 12 }}><h3 style={{ fontSize: 14 }}>ประวัติ</h3>
                {logs.filter((l) => l.item_id === sel.id).length === 0 && <p className="sub">ยังไม่มีประวัติ</p>}
                {logs.filter((l) => l.item_id === sel.id).map((l) => <div key={l.id} className="row" style={{ fontSize: 13 }}><span className="m" style={{ width: 90 }}>{thDate(l.done_on)}</span><span className="grow">{l.note ?? 'ทำแล้ว'}</span><b>{l.cost != null ? money(l.cost) : ''}</b></div>)}
              </div>
              <button className="btn pr" onClick={() => done(sel)}>บันทึกว่าทำแล้ววันนี้</button>
            </section>
          ) : <Empty>เลือกการ์ดเพื่อดูรายละเอียดและประวัติ</Empty>}
          {module === 'clean' && <ShoppingList />}
        </aside>
      </div>
      {form && <EntityForm title={form.item ? 'แก้ไข' : meta.add} fields={fields} initial={form.item ?? { priority: 'P2' }} onClose={() => setForm(null)} onSubmit={submit} onDelete={form.item ? async () => { must(await supabase.from('hm_items').delete().eq('id', form.item!.id)); setSelId(null); await reload(); } : undefined} />}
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
    <section className="card stack" style={{ gap: 10 }}>
      <div className="row"><h2 className="ttl grow">ของที่ต้องซื้อ</h2><span className="sub">เหลือ {left.length}</span></div>
      {rows.map((r) => <label key={r.id} className="row" style={{ cursor: 'pointer', gap: 10 }}><input type="checkbox" checked={r.done} onChange={() => toggle(r)} style={{ width: 20, minHeight: 20, accentColor: '#1E5B4F' }} /><span className="grow" style={{ textDecoration: r.done ? 'line-through' : 'none', color: r.done ? '#8C8A84' : undefined }}>{r.name}</span>{r.price != null && <b style={{ fontSize: 13 }}>{money(r.price)}</b>}</label>)}
      <form onSubmit={add} className="row"><input aria-label="ชื่อของ" placeholder="เพิ่มของ…" value={name} onChange={(e) => setName(e.target.value)} /><input aria-label="ราคา" placeholder="฿" type="number" value={price} onChange={(e) => setPrice(e.target.value)} style={{ width: 90 }} /><button className="btn" aria-label="เพิ่ม"><Icon name="plus" size={18} /></button></form>
      <div className="row"><span className="m grow" style={{ fontSize: 13 }}>ประมาณการ {money(left.reduce((t, r) => t + Number(r.price ?? 0), 0))}</span>{rows.some((r) => r.done) && <button className="btn sm" onClick={clear}>ล้างที่ซื้อแล้ว</button>}</div>
    </section>
  );
}

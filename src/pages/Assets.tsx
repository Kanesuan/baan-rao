import { useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase } from '../lib/supabase';
import { daysUntil, money, thDate } from '../lib/format';
import type { Asset } from '../lib/types';
import { Empty, EntityForm, Icon, Page, Tag, must, type Field } from '../components/ui';

const CATS = ['เครื่องใช้ไฟฟ้า', 'เฟอร์นิเจอร์', 'อิเล็กทรอนิกส์', 'ยานพาหนะ', 'อื่นๆ'];
const FIELDS: Field[] = [{ key: 'name', label: 'ชื่อสิ่งของ', full: true, required: true }, { key: 'category', label: 'ประเภท', type: 'select', options: CATS.map((c) => ({ value: c, label: c })) }, { key: 'brand', label: 'ยี่ห้อ' }, { key: 'model', label: 'รุ่น' }, { key: 'price', label: 'ราคา', type: 'number' }, { key: 'bought_on', label: 'วันที่ซื้อ', type: 'date' }, { key: 'warranty_until', label: 'ประกันถึง', type: 'date' }, { key: 'room', label: 'ตำแหน่ง / ห้อง' }];

function warranty(d: string | null) {
  if (!d) return null;
  const n = daysUntil(d);
  if (n < 0) return <Tag text="หมดแล้ว" color="#5F5D58" bg="#EEEDE8" />;
  if (n <= 60) return <Tag text={`อีก ${n} วัน`} color="#8A520A" bg="#FDEFD9" />;
  return <Tag text={n > 365 ? `อีก ${Math.floor(n / 365)} ปี` : `อีก ${Math.floor(n / 30)} เดือน`} color="#1F7A44" bg="#DDF3E5" />;
}

export function AssetsPage() {
  const { house } = useHouse();
  const [rows, reload] = useRows<Asset>('hm_assets', { order: 'bought_on', asc: false });
  const [tab, setTab] = useState('all');
  const [form, setForm] = useState<{ a?: Asset } | null>(null);
  const list = rows.filter((r) => tab === 'all' || r.category === tab);
  const total = rows.reduce((t, r) => t + Number(r.price ?? 0), 0);
  const near = rows.filter((r) => r.warranty_until && daysUntil(r.warranty_until) >= 0 && daysUntil(r.warranty_until) <= 60);
  return (
    <Page title="ทรัพย์สินในบ้าน" sub="ลงทะเบียนของในบ้าน · ยี่ห้อ รุ่น ราคา วันที่ซื้อ และประกัน" action={<button className="btn pr" onClick={() => setForm({})}><Icon name="plus" size={18} color="#fff" sw={2} />ลงทะเบียนของ</button>}>
      <section className="grid-auto">
        <div className="card"><p className="m" style={{ fontSize: 13 }}>จำนวนที่ลงทะเบียน</p><b style={{ fontSize: 24 }}>{rows.length} รายการ</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>มูลค่ารวม (ราคาซื้อ)</p><b style={{ fontSize: 24 }}>{money(total)}</b></div>
        <div className="card"><p className="m" style={{ fontSize: 13 }}>ประกันใกล้หมด (60 วัน)</p><b style={{ fontSize: 24, color: '#8A520A' }}>{near.length} รายการ</b><p className="sub">{near.map((n) => n.name).join(' · ')}</p></div>
      </section>
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tabs" role="tablist" style={{ padding: '16px 20px 0' }}>{['all', ...CATS].map((c) => <button key={c} role="tab" aria-selected={tab === c} onClick={() => setTab(c)}>{c === 'all' ? 'ทั้งหมด' : c} ({rows.filter((r) => c === 'all' || r.category === c).length})</button>)}</div>
        {list.length === 0 ? <div style={{ padding: 20 }}><Empty>ยังไม่มีรายการ</Empty></div> : (
          <div className="tw"><table className="tbl" style={{ minWidth: 900 }}>
            <thead><tr><th>ชื่อสิ่งของ</th><th>ยี่ห้อ</th><th>รุ่น</th><th>ราคา</th><th>วันที่ซื้อ</th><th>ประกันถึง</th><th>ตำแหน่ง</th></tr></thead>
            <tbody>{list.map((a) => <tr key={a.id} onClick={() => setForm({ a })} style={{ cursor: 'pointer' }}><td><b>{a.name}</b><div className="sub">{a.category}</div></td><td>{a.brand}</td><td className="m">{a.model}</td><td><b>{a.price != null ? money(a.price) : '—'}</b></td><td>{thDate(a.bought_on)}</td><td><span className="row" style={{ gap: 8 }}>{thDate(a.warranty_until)}{warranty(a.warranty_until)}</span></td><td>{a.room}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      {form && <EntityForm title={form.a ? 'แก้ไขทรัพย์สิน' : 'ลงทะเบียนของ'} fields={FIELDS} initial={form.a} onClose={() => setForm(null)}
        onSubmit={async (v) => { if (form.a) must(await supabase.from('hm_assets').update(v).eq('id', form.a.id)); else must(await supabase.from('hm_assets').insert({ ...v, house_id: house.id })); await reload(); }}
        onDelete={form.a ? async () => { must(await supabase.from('hm_assets').delete().eq('id', form.a!.id)); await reload(); } : undefined} />}
    </Page>
  );
}

import { useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase } from '../lib/supabase';
import { money, thDate, todayISO } from '../lib/format';
import type { Pet, PetRecord } from '../lib/types';
import { Empty, EntityForm, Icon, Page, Tag, must, type Field } from '../components/ui';

const PET_FIELDS: Field[] = [{ key: 'name', label: 'ชื่อ', required: true }, { key: 'species', label: 'ชนิด', placeholder: 'สุนัข / แมว' }, { key: 'breed', label: 'สายพันธุ์ / เพศ' }, { key: 'birth_year', label: 'ปีเกิด (พ.ศ.)', type: 'number', placeholder: '2563' }, { key: 'weight_kg', label: 'น้ำหนัก (กก.)', type: 'number' }, { key: 'vet', label: 'โรงพยาบาล/คลินิกประจำ' }, { key: 'vet_phone', label: 'เบอร์โรงพยาบาล' }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' }];
const REC_FIELDS: Field[] = [{ key: 'visit_date', label: 'วันที่รักษา', type: 'date', required: true }, { key: 'symptom', label: 'อาการ / เรื่อง', required: true }, { key: 'treatment', label: 'การรักษา', full: true }, { key: 'place', label: 'ที่ไหน' }, { key: 'doctor', label: 'หมอ' }, { key: 'cost', label: 'ค่าใช้จ่าย', type: 'number' }, { key: 'status', label: 'สถานะ', type: 'select', options: [{ value: 'following', label: 'กำลังติดตามผล' }, { value: 'done', label: 'จบแล้ว' }] }, { key: 'follow_up', label: 'ติดตามผลอย่างไร', full: true }, { key: 'follow_up_date', label: 'วันนัดติดตามผล', type: 'date' }];

export function PetsPage() {
  const { house } = useHouse();
  const [pets, reloadP] = useRows<Pet>('hm_pets', { order: 'created_at' });
  const [recs, reloadR] = useRows<PetRecord>('hm_pet_records', { order: 'visit_date', asc: false });
  const [selId, setSelId] = useState<string | null>(null);
  const [petForm, setPetForm] = useState<{ pet?: Pet } | null>(null);
  const [recForm, setRecForm] = useState<{ rec?: PetRecord } | null>(null);
  const pet = pets.find((p) => p.id === selId) ?? pets[0];
  const list = recs.filter((r) => r.pet_id === pet?.id);
  const thisYear = new Date().getFullYear();
  const age = (y: number | null) => (y ? `${thisYear + 543 - y} ปี` : '—');
  const yearCost = list.filter((r) => r.visit_date.startsWith(String(thisYear))).reduce((t, r) => t + Number(r.cost ?? 0), 0);

  return (
    <Page title="สัตว์เลี้ยง" sub="ชื่อ ปีเกิด อายุ · ประวัติการรักษา ที่ไหน เท่าไหร่ · ติดตามผลอย่างไร" action={pet && <button className="btn pr" onClick={() => setRecForm({})}><Icon name="plus" size={18} color="#fff" sw={2} />บันทึกการรักษา</button>}>
      <div className="row wrap" style={{ gap: 10 }}>
        {pets.map((p) => <button key={p.id} className="btn" aria-pressed={pet?.id === p.id} onClick={() => setSelId(p.id)} style={{ borderRadius: 999, borderColor: pet?.id === p.id ? '#D9487A' : undefined, borderWidth: pet?.id === p.id ? 2 : 1 }}><Icon name="paw" size={16} color="#D9487A" />{p.name}<span className="sub">{p.species}</span></button>)}
        <button className="btn" style={{ borderRadius: 999, borderStyle: 'dashed' }} onClick={() => setPetForm({})}>+ เพิ่มสัตว์เลี้ยง</button>
      </div>
      {!pet ? <Empty>ยังไม่มีสัตว์เลี้ยง กด "เพิ่มสัตว์เลี้ยง"</Empty> : (
        <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
          <aside className="card stack" style={{ flex: '1 1 300px', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 88, height: 88, borderRadius: '50%', background: '#FBE3EC', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="paw" size={40} color="#D9487A" sw={1.6} /></span>
            <h2 style={{ fontSize: 24 }}>{pet.name}</h2><p className="m" style={{ fontSize: 13 }}>{[pet.species, pet.breed].filter(Boolean).join(' · ')}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, width: '100%' }}>
              {[['ปีเกิด', pet.birth_year ?? '—'], ['อายุ', age(pet.birth_year)], ['น้ำหนัก', pet.weight_kg ? `${pet.weight_kg} กก.` : '—']].map(([l, v]) => <div key={l as string} style={{ background: 'var(--bg)', borderRadius: 12, padding: 10, textAlign: 'center' }}><b>{v}</b><p className="sub">{l}</p></div>)}
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>{pet.vet && <li>โรงพยาบาลประจำ: {pet.vet}</li>}{pet.vet_phone && <li>โทร <a href={`tel:${pet.vet_phone.replace(/[^0-9+]/g, '')}`}>{pet.vet_phone}</a></li>}{pet.notes && <li>{pet.notes}</li>}</ul>
            <button className="btn sm" onClick={() => setPetForm({ pet })}>แก้ไขข้อมูล</button>
          </aside>
          <section className="card" style={{ flex: '999 1 520px', padding: '18px 0 0' }}>
            <div className="row" style={{ padding: '0 20px 12px' }}><h2 className="ttl grow">ประวัติการรักษา</h2><span className="m" style={{ fontSize: 13 }}>ค่ารักษาปีนี้ {money(yearCost)}</span></div>
            {list.length === 0 ? <div style={{ padding: 20 }}><Empty>ยังไม่มีบันทึก</Empty></div> : (
              <div className="tw"><table className="tbl">
                <thead><tr><th>วันที่</th><th>อาการ / การรักษา</th><th>ที่ไหน</th><th>ค่าใช้จ่าย</th><th>ติดตามผล</th><th>สถานะ</th></tr></thead>
                <tbody>{list.map((r) => (
                  <tr key={r.id} onClick={() => setRecForm({ rec: r })} style={{ cursor: 'pointer' }}>
                    <td>{thDate(r.visit_date)}</td><td><b>{r.symptom}</b><div className="sub">{r.treatment}</div></td><td>{r.place}<div className="sub">{r.doctor}</div></td><td><b>{r.cost != null ? money(r.cost) : '—'}</b></td>
                    <td>{r.follow_up}<div className="sub">{r.follow_up_date ? `นัด ${thDate(r.follow_up_date)}` : ''}</div></td>
                    <td>{r.status === 'following' ? <Tag text="กำลังติดตาม" color="#A8305B" bg="#FBE3EC" /> : <Tag text="จบแล้ว" color="#1F7A44" bg="#DDF3E5" />}</td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </section>
        </div>
      )}
      {petForm && <EntityForm title={petForm.pet ? 'แก้ไขสัตว์เลี้ยง' : 'เพิ่มสัตว์เลี้ยง'} fields={PET_FIELDS} initial={petForm.pet} onClose={() => setPetForm(null)}
        onSubmit={async (v) => { if (petForm.pet) must(await supabase.from('hm_pets').update(v).eq('id', petForm.pet.id)); else { const p = must(await supabase.from('hm_pets').insert({ ...v, house_id: house.id }).select().single()) as Pet; setSelId(p.id); } await reloadP(); }}
        onDelete={petForm.pet ? async () => { must(await supabase.from('hm_pets').delete().eq('id', petForm.pet!.id)); setSelId(null); await reloadP(); } : undefined} />}
      {recForm && pet && <EntityForm title={recForm.rec ? 'แก้ไขบันทึก' : `บันทึกการรักษา · ${pet.name}`} fields={REC_FIELDS} initial={recForm.rec ?? { visit_date: todayISO(), status: 'done' }} onClose={() => setRecForm(null)}
        onSubmit={async (v) => { if (recForm.rec) must(await supabase.from('hm_pet_records').update(v).eq('id', recForm.rec.id)); else must(await supabase.from('hm_pet_records').insert({ ...v, pet_id: pet.id, house_id: house.id })); await reloadR(); }}
        onDelete={recForm.rec ? async () => { must(await supabase.from('hm_pet_records').delete().eq('id', recForm.rec!.id)); await reloadR(); } : undefined} />}
    </Page>
  );
}

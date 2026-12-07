import { useEffect, useRef, useState } from 'react';
import { useHouse, useRows } from '../lib/house';
import { supabase, errMsg } from '../lib/supabase';
import { compressImage, fmtSize } from '../lib/image';
import { celebrate } from '../lib/celebrate';
import { useDialog } from '../components/dialog';
import { dueLabel, money, thDate, todayISO } from '../lib/format';
import type { Pet, PetRecord } from '../lib/types';
import { Empty, EntityForm, Icon, IconBox, Page, Tag, must, type Field } from '../components/ui';

const PET_FIELDS: Field[] = [
  { key: 'name', label: 'ชื่อน้อง', required: true, placeholder: 'เช่น ถุงทอง' }, { key: 'species', label: 'เป็นสัตว์อะไร', placeholder: 'เช่น สุนัข, แมว' },
  { key: 'birth_year', label: 'เกิดปี พ.ศ.', type: 'number', placeholder: '2563', hint: 'ระบบจะคำนวณอายุให้' }, { key: 'breed', label: 'สายพันธุ์ / เพศ' },
  { key: 'vet', label: 'โรงพยาบาลสัตว์ประจำ' }, { key: 'vet_phone', label: 'เบอร์โรงพยาบาล', type: 'tel' },
  { key: 'weight_kg', label: 'น้ำหนัก (กิโลกรัม)', type: 'number', more: true }, { key: 'notes', label: 'บันทึกอื่นๆ (แพ้อาหาร ฯลฯ)', type: 'textarea', more: true },
];
const REC_FIELDS: Field[] = [
  { key: 'visit_date', label: 'วันที่ไปหาหมอ', type: 'date', required: true }, { key: 'symptom', label: 'ไปเรื่องอะไร', required: true, placeholder: 'เช่น ฉีดวัคซีน, ท้องเสีย' },
  { key: 'treatment', label: 'หมอรักษาอย่างไร', full: true, placeholder: 'เช่น ให้ยา 5 วัน' },
  { key: 'cost', label: 'ค่ารักษา (บาท)', type: 'number' }, { key: 'place', label: 'ที่ไหน', placeholder: 'เช่น รพ.สัตว์ทองหล่อ' },
  { key: 'follow_up_date', label: 'นัดครั้งหน้าวันที่', type: 'date', hint: 'จะขึ้นในปฏิทินและหน้าแรก' },
  { key: 'status', label: 'ตอนนี้', type: 'select', options: [{ value: 'following', label: 'ยังต้องติดตามอาการ' }, { value: 'done', label: 'หายแล้ว / จบแล้ว' }] },
  { key: 'follow_up', label: 'ต้องทำอะไรต่อ', full: true, more: true, placeholder: 'เช่น กลับไปตรวจเลือด' }, { key: 'doctor', label: 'ชื่อหมอ', more: true },
];

export function PetsPage() {
  const { house, toast } = useHouse();
  const dialog = useDialog();
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pets, reloadP] = useRows<Pet>('hm_pets', { order: 'created_at' });
  const [recs, reloadR] = useRows<PetRecord>('hm_pet_records', { order: 'visit_date', asc: false });
  const [selId, setSelId] = useState<string | null>(null);
  const [petForm, setPetForm] = useState<{ pet?: Pet } | null>(null);
  const [recForm, setRecForm] = useState<{ rec?: PetRecord } | null>(null);
  const pet = pets.find((p) => p.id === selId) ?? pets[0];
  // signed links for every pet photo (private bucket, shared with the house)
  useEffect(() => {
    const need = pets.filter((p) => p.photo_path && !photos[p.photo_path]).map((p) => p.photo_path!);
    if (!need.length) return;
    void supabase.storage.from('hm-pets').createSignedUrls(need, 86400).then(({ data }) => {
      if (data) setPhotos((m) => ({ ...m, ...Object.fromEntries(data.filter((x) => x.signedUrl).map((x) => [x.path as string, x.signedUrl as string])) }));
    });
  }, [pets]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoOf = (p?: { photo_path?: string | null }) => (p?.photo_path ? photos[p.photo_path] : undefined);
  async function uploadPhoto(file: File | undefined) {
    if (!file || !pet) return;
    if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) return toast('เลือกไฟล์รูปภาพนะครับ');
    setUploading(true);
    try {
      const { blob, type, ext } = await compressImage(file, { max: 640, square: true, quality: 0.8 });
      const path = `${house.id}/${pet.id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('hm-pets').upload(path, blob, { contentType: type, cacheControl: '31536000' });
      if (up.error) throw up.error;
      must(await supabase.from('hm_pets').update({ photo_path: path }).eq('id', pet.id));
      if (pet.photo_path) await supabase.storage.from('hm-pets').remove([pet.photo_path]);
      celebrate(); toast(`อัปโหลดรูปแล้ว (ย่อจาก ${fmtSize(file.size)} เหลือ ${fmtSize(blob.size)})`);
      await reloadP();
    } catch (x) { toast(errMsg(x)); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  async function removePhoto() {
    if (!pet?.photo_path || !(await dialog.confirm({ title: `ลบรูปของ${pet.name}?`, ok: 'ลบรูป', danger: true }))) return;
    await supabase.storage.from('hm-pets').remove([pet.photo_path]);
    const { error } = await supabase.from('hm_pets').update({ photo_path: null }).eq('id', pet.id);
    if (error) toast(errMsg(error)); else await reloadP();
  }
  const list = recs.filter((r) => r.pet_id === pet?.id);
  const thisYear = new Date().getFullYear();
  const age = (y: number | null) => (y ? `${thisYear + 543 - y} ปี` : '—');
  const yearCost = list.filter((r) => r.visit_date.startsWith(String(thisYear))).reduce((t, r) => t + Number(r.cost ?? 0), 0);
  const nextVisit = list.filter((r) => r.follow_up_date && r.follow_up_date >= todayISO()).sort((a, b) => a.follow_up_date!.localeCompare(b.follow_up_date!))[0];

  return (
    <Page title="สัตว์เลี้ยง" sub="ข้อมูลน้อง ประวัติหาหมอ และนัดครั้งหน้า"
      help={<>1) กด <b>"เพิ่มสัตว์เลี้ยง"</b> ใส่ชื่อและปีเกิด<br />2) ทุกครั้งที่พาไปหาหมอ กด <b>"บันทึกการหาหมอ"</b><br />ถ้าใส่ <b>วันนัดครั้งหน้า</b> ระบบจะเตือนในปฏิทินและหน้าแรก</>}
      action={pet && <button className="btn warm lg" onClick={() => setRecForm({})}><Icon name="plus" size={22} color="#fff" sw={2.4} />บันทึกการหาหมอ</button>}>
      <div className="row wrap" style={{ gap: 10 }}>
        {pets.map((p) => <button key={p.id} className="choice" aria-pressed={pet?.id === p.id} onClick={() => setSelId(p.id)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: '8px 16px', borderRadius: 999 }}>{photoOf(p) ? <img src={photoOf(p)} alt="" width={36} height={36} style={{ borderRadius: '50%', objectFit: 'cover' }} /> : <Icon name="paw" size={22} color="#D9487A" />}{p.name}<small>{p.species}</small></button>)}
        <button className="btn" style={{ borderRadius: 999, borderStyle: 'dashed', minHeight: 56 }} onClick={() => setPetForm({})}><Icon name="plus" size={20} />เพิ่มสัตว์เลี้ยง</button>
      </div>
      {!pet ? <Empty action={<button className="btn pr" onClick={() => setPetForm({})}><Icon name="plus" size={20} />เพิ่มสัตว์เลี้ยง</button>}>ยังไม่มีสัตว์เลี้ยงในบ้าน</Empty> : (
        <div className="row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
          <aside className="card stack" style={{ flex: '1 1 300px', alignItems: 'center', gap: 12 }}>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => uploadPhoto(e.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label={photoOf(pet) ? 'เปลี่ยนรูป' : 'ใส่รูป'}
              style={{ position: 'relative', width: 140, height: 140, borderRadius: '50%', border: '4px solid #fff', boxShadow: '0 6px 20px rgba(217,72,122,.25)', background: '#FBE3EC', padding: 0, cursor: 'pointer', overflow: 'hidden', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              {photoOf(pet) ? <img key={pet.photo_path} src={photoOf(pet)} alt={pet.name} style={{ width: '100%', height: '100%', objectFit: 'cover', animation: 'pop .4s var(--ease-spring) backwards' }} /> : <Icon name="paw" size={60} color="#D9487A" sw={1.6} />}
              {uploading && <span className="skeleton" style={{ position: 'absolute', inset: 0, borderRadius: '50%', opacity: .85 }} />}
              <span style={{ position: 'absolute', right: 6, bottom: 6, width: 40, height: 40, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #fff' }}><Icon name="edit" size={18} color="#fff" /></span>
            </button>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? 'กำลังย่อและอัปโหลด…' : photoOf(pet) ? 'เปลี่ยนรูป' : 'ใส่รูปน้อง'}</button>
              {pet.photo_path && !uploading && <button className="btn sm ghost danger" onClick={removePhoto}>ลบรูป</button>}
            </div>
            <h2 style={{ fontSize: 26 }}>{pet.name}</h2><p className="m">{[pet.species, pet.breed].filter(Boolean).join(' · ')}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, width: '100%' }}>
              {[['อายุ', age(pet.birth_year)], ['เกิดปี', pet.birth_year ?? '—'], ['น้ำหนัก', pet.weight_kg ? `${pet.weight_kg} กก.` : '—']].map(([l, v]) => <div key={l as string} style={{ background: 'var(--bg)', borderRadius: 12, padding: 10, textAlign: 'center' }}><b style={{ fontSize: 17 }}>{v}</b><p className="sub">{l}</p></div>)}
            </div>
            {pet.vet && <div className="row" style={{ width: '100%', padding: 12, borderRadius: 12, background: 'var(--bg)' }}><div className="grow"><b>{pet.vet}</b>{pet.vet_phone && <div className="sub">{pet.vet_phone}</div>}</div>{pet.vet_phone && <a className="btn sm pr" href={`tel:${pet.vet_phone.replace(/[^0-9+]/g, '')}`}><Icon name="phone" size={18} color="#fff" />โทร</a>}</div>}
            {pet.notes && <p style={{ fontSize: 15, width: '100%' }}>{pet.notes}</p>}
            <button className="btn sm" onClick={() => setPetForm({ pet })}><Icon name="edit" size={18} />แก้ไขข้อมูลน้อง</button>
          </aside>
          <section className="stack" style={{ flex: '999 1 480px', gap: 12 }}>
            {nextVisit && (() => { const d = dueLabel(nextVisit.follow_up_date); return (
              <div className="task" style={{ background: '#FDF0F5', borderColor: '#F3C6D7' }}><IconBox name="calendar" color="#D9487A" /><div className="grow"><b style={{ fontSize: 17 }}>นัดครั้งหน้า: {thDate(nextVisit.follow_up_date)}</b><div style={{ color: d.color, fontWeight: 600 }}>{d.text} · {nextVisit.follow_up || nextVisit.symptom}</div></div></div>); })()}
            <div className="row"><h2 className="ttl grow">ประวัติหาหมอ</h2><span className="m">ค่ารักษาปีนี้ {money(yearCost)}</span></div>
            {list.length === 0 ? <Empty action={<button className="btn pr" onClick={() => setRecForm({})}><Icon name="plus" size={20} />บันทึกการหาหมอ</button>}>ยังไม่มีบันทึก</Empty> : list.map((r) => (
              <button key={r.id} onClick={() => setRecForm({ rec: r })} className="card stack" style={{ gap: 6, textAlign: 'left', cursor: 'pointer', font: 'inherit', padding: 16 }}>
                <div className="row wrap" style={{ gap: 8 }}><b style={{ fontSize: 17 }} className="grow">{r.symptom}</b>{r.status === 'following' ? <Tag text="ยังต้องติดตาม" color="#A8305B" bg="#FBE3EC" /> : <Tag text="จบแล้ว" color="#1F7A44" bg="#DDF3E5" />}</div>
                <span className="m" style={{ fontSize: 15 }}>{thDate(r.visit_date)}{r.place ? ` · ${r.place}` : ''}{r.doctor ? ` · ${r.doctor}` : ''}{r.cost != null ? ` · ${money(r.cost)}` : ''}</span>
                {r.treatment && <span style={{ fontSize: 15 }}>{r.treatment}</span>}
                {(r.follow_up || r.follow_up_date) && <span style={{ fontSize: 15, color: '#A8305B', fontWeight: 600 }}>ต่อไป: {r.follow_up}{r.follow_up_date ? ` (นัด ${thDate(r.follow_up_date)})` : ''}</span>}
              </button>))}
          </section>
        </div>
      )}
      {petForm && <EntityForm title={petForm.pet ? 'แก้ไขข้อมูลน้อง' : 'เพิ่มสัตว์เลี้ยง'} fields={PET_FIELDS} initial={petForm.pet} onClose={() => setPetForm(null)} deleteLabel="ลบสัตว์เลี้ยงตัวนี้"
        onSubmit={async (v) => { if (petForm.pet) must(await supabase.from('hm_pets').update(v).eq('id', petForm.pet.id)); else { const p = must(await supabase.from('hm_pets').insert({ ...v, house_id: house.id }).select().single()) as Pet; setSelId(p.id); } await reloadP(); }}
        onDelete={petForm.pet ? async () => { if (petForm.pet!.photo_path) await supabase.storage.from('hm-pets').remove([petForm.pet!.photo_path]); must(await supabase.from('hm_pets').delete().eq('id', petForm.pet!.id)); setSelId(null); await reloadP(); } : undefined} />}
      {recForm && pet && <EntityForm title={recForm.rec ? 'แก้ไขบันทึก' : `บันทึกการหาหมอ · ${pet.name}`} fields={REC_FIELDS} initial={recForm.rec ?? { visit_date: todayISO(), status: 'done' }} onClose={() => setRecForm(null)} deleteLabel="ลบบันทึกนี้"
        onSubmit={async (v) => { if (recForm.rec) must(await supabase.from('hm_pet_records').update(v).eq('id', recForm.rec.id)); else must(await supabase.from('hm_pet_records').insert({ ...v, pet_id: pet.id, house_id: house.id })); await reloadR(); }}
        onDelete={recForm.rec ? async () => { must(await supabase.from('hm_pet_records').delete().eq('id', recForm.rec!.id)); await reloadR(); } : undefined} />}
    </Page>
  );
}

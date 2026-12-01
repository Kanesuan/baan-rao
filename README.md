# บ้านเรา · House Management Platform

เว็บแอปจัดการบ้านทั้งหลังในที่เดียว ใช้ได้ทั้งเดสก์ท็อปและมือถือ

- **ค่าใช้จ่าย & ผ่อน (หน้าเดียวกัน):** ประเภท ทั่วไป / ประจำ / ผ่อน · ขอบเขต ส่วนรวม (ทุกคนเห็น) หรือส่วนตัว (เห็นคนเดียว ไปรวมใน Cash flow) · แท็กผู้รับผิดชอบเพื่อหาร · สถานะ ยังไม่จ่าย → รอยืนยันรับเงิน → จ่ายแล้ว
- **สรุปรายจ่าย** และ "ใครต้องโอนให้ใคร"
- **Cash flow ส่วนตัว:** รายรับ รายจ่ายประจำ งบรายหมวด เป้าหมายเงินเก็บ และคาดการณ์ 12 เดือน (ผูกกับค่าผ่อนที่ทยอยจบ)
- **ทรัพย์สิน & บำรุงรักษา (หน้าเดียวกัน):** ของแต่ละชิ้นมีข้อมูลยี่ห้อ รุ่น ราคา ประกัน และรอบดูแลรักษาหลายงาน พร้อมประวัติ
- **ปฏิทิน:** แยกสีตามหมวด เข้ม–อ่อนตามความสำคัญ (Eisenhower)
- **ทำความสะอาด / แผนอนาคต / สัตว์เลี้ยง**
- **สมาชิก:** เจ้าของบ้านตั้งชื่อบ้าน + รหัสเข้าบ้าน (4 ตัวขึ้นไป) สมาชิกขอเข้าบ้านแล้วรออนุมัติ

## Stack

- Vite + React + TypeScript, deploy ด้วย GitHub Pages (`.github/workflows/deploy.yml`)
- Supabase (Postgres + Auth) · ตารางทั้งหมดใช้ prefix `hm_` และป้องกันด้วย Row Level Security
  - ข้อมูลบ้านเห็นได้เฉพาะสมาชิกที่ได้รับอนุมัติ
  - ข้อมูล Cash flow ส่วนตัว (`hm_cf_*`) เห็นได้เฉพาะเจ้าของ
  - รหัสเข้าบ้านเก็บเป็น bcrypt hash; การสร้าง/เข้าบ้าน/อนุมัติ/ยืนยันรับเงินทำผ่าน RPC (`supabase/migrations`)

## พัฒนาในเครื่อง

```bash
npm install
npm run dev
```

ค่า Supabase URL และ publishable key อยู่ใน `src/lib/supabase.ts` (ใช้ใน browser ได้อย่างปลอดภัย) หรือ override ด้วย `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`

## ตั้งค่าที่ต้องทำใน Supabase Dashboard

1. **Authentication → URL Configuration:** เพิ่ม `https://kanesuan.github.io/baan-rao/` ใน Redirect URLs (จำเป็นสำหรับลิงก์เข้าสู่ระบบทางอีเมล)
2. **Login ด้วย Google:** สร้าง OAuth Client ใน Google Cloud Console (Authorized redirect URI = `https://uhexfcszwjsbziuqrlwt.supabase.co/auth/v1/callback`) แล้วใส่ Client ID/Secret ที่ Authentication → Providers → Google
3. **Login ด้วย Facebook:** สร้างแอปใน Facebook for Developers (Valid OAuth Redirect URI เดียวกัน) แล้วใส่ App ID/Secret ที่ Providers → Facebook
4. **SMS (ภายหลัง):** ต้องเลือกผู้ให้บริการ SMS (เช่น ThaiBulkSMS, Twilio) แล้วเขียน Edge Function ตามตั้งค่าใน `hm_houses.sms_rules`

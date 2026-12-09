# คู่มือเปิดระบบแจ้งเตือน Telegram + Web Push ฟรี 100% (0 บาท/เดือน)

ระบบนี้ทำงานบน **Supabase Free Tier + Telegram Bot ฟรี + Web Push (VAPID) ฟรีไม่จำกัดข้อความ** โดยข้อมูลเดิมในระบบ **ไม่หาย 100%**

---

## ขั้นตอนที่ 1: รัน SQL อัปเกรดฐานข้อมูล (ปลอดภัย ไม่ลบข้อมูลเก่า)
1. เปิด **Supabase Dashboard → SQL Editor → New query**
2. คัดลอกเฉพาะ **Section 18** ท้ายไฟล์ `database.sql` (หรือรันทั้งไฟล์ `database.sql` ก็ได้ เพราะทุกคำสั่งใช้ `IF NOT EXISTS` / `CREATE OR REPLACE`)
3. กด **Run**

---

## ขั้นตอนที่ 2: Deploy Edge Function ฟรี (`booking-notify`)
ติดตั้ง Supabase CLI (ถ้ายังไม่มี) แล้วรันในโฟลเดอร์โปรเจกต์:

```bash
npx supabase login
npx supabase link --project-ref sssfjeoryvzxtcaopazn
npx supabase secrets set PUBLIC_APP_URL="https://nxdklx465.github.io/carcareplus"
npx supabase functions deploy booking-notify --no-verify-jwt
```

*(ทางเลือก)* หากต้องการใช้ Proxy ตรวจสลิปภายนอกในอนาคต:
```bash
npx supabase functions deploy verify-slip-proxy
```

---

## ขั้นตอนที่ 3: ผูก Database Webhook (เพื่อให้แจ้งเตือนอัตโนมัติทันทีที่มีคิวใหม่/แนบสลิป/รถเสร็จ)
1. ไปที่ **Supabase Dashboard → Database → Webhooks → Create a new hook**
2. ตั้งค่าดังนี้:
   - **Name:** `booking-notify-hook`
   - **Table:** `public.bookings`
   - **Events:** ติ๊ก `Insert` และ `Update`
   - **Type:** `Supabase Edge Functions`
   - **Edge Function:** เลือก `booking-notify`
3. กด **Create webhook**

---

## ขั้นตอนที่ 4: สร้าง VAPID Key ฟรีสำหรับ Web Push (แจ้งเตือนลูกค้าแม้ปิดหน้าเว็บ)
รันคำสั่งนี้ครั้งเดียวในเครื่อง (ฟรี 100%):
```bash
npx web-push generate-vapid-keys
```
จะได้ `Public Key` และ `Private Key` → นำไปวางในหน้า **/admin → ตั้งค่าร้าน → ขั้นสูง → แจ้งเตือน Web Push ฟรี (VAPID)** แล้วกดบันทึกได้เลยครับ!

---

## ขั้นตอนที่ 5: (แนะนำ) แก้โควตาอีเมล OTP ฟรีจาก 2 ฉบับ/ชม. เป็น 300 ฉบับ/วัน
1. สมัคร **Brevo (ฟรี 300 เมล/วัน ไม่ต้องมีโดเมน)** หรือใช้ **Gmail App Password**
2. นำค่า SMTP Host / Port / User / Password ไปกรอกที่ **Supabase Dashboard → Authentication → SMTP Settings**
3. ลูกค้าจะกดสมัครสมาชิกหรือกด "ลืมรหัสผ่าน" รับรหัส OTP ได้ฟรีตลอดวันครับ

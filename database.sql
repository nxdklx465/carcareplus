-- ============================================================================
-- ร้านเล็กคาร์แคร์และประดับยนต์ : Database Schema, RLS Policies & Seed Data
-- นำไฟล์นี้ไปวางใน Supabase > SQL Editor แล้วกด Run ได้ทันที (รันซ้ำได้ปลอดภัย)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. ตารางแพ็กเกจบริการและราคาตามขนาดรถ (รองรับทั้งคาร์แคร์และประดับยนต์)
CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'carcare' CHECK (category IN ('carcare', 'accessories')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes > 0),
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_eco INTEGER NOT NULL CHECK (price_eco >= 0),
  price_sedan INTEGER NOT NULL CHECK (price_sedan >= 0),
  price_suv INTEGER NOT NULL CHECK (price_suv >= 0),
  price_pickup_van INTEGER NOT NULL CHECK (price_pickup_van >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'carcare';

-- 2. ตารางตั้งค่าหน้าร้าน ข้อมูลติดต่อ ช่วงเวลารับคิว บัตรสะสมแต้ม และแจ้งเตือน (เก็บ 1 แถว id = 1)
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name TEXT NOT NULL DEFAULT 'ร้านเล็กคาร์แคร์และประดับยนต์',
  shop_address TEXT NOT NULL DEFAULT '424 หมู่ 6 ต.สามควายเผือก อ.เมืองนครปฐม จ.นครปฐม 73000',
  shop_phone TEXT NOT NULL DEFAULT '088-187-6998',
  google_maps_url TEXT NOT NULL DEFAULT 'https://maps.app.goo.gl/G9kRnF6ApuxXJ2as8',
  business_hours_text TEXT NOT NULL DEFAULT 'เปิดบริการ 07:00 – 17:00 น. (หยุดทุกวันจันทร์)',
  open_time TEXT NOT NULL DEFAULT '07:00',
  close_time TEXT NOT NULL DEFAULT '17:00',
  slot_start_time TEXT NOT NULL DEFAULT '07:30',
  slot_end_time TEXT NOT NULL DEFAULT '16:30',
  slot_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (slot_interval_minutes IN (30, 60)),
  capacity_per_slot INTEGER NOT NULL DEFAULT 2 CHECK (capacity_per_slot >= 1 AND capacity_per_slot <= 20),
  closed_weekdays JSONB NOT NULL DEFAULT '[1]'::jsonb,
  admin_pin TEXT,
  loyalty_enabled BOOLEAN NOT NULL DEFAULT true,
  loyalty_target INTEGER NOT NULL DEFAULT 10 CHECK (loyalty_target >= 3 AND loyalty_target <= 30),
  telegram_enabled BOOLEAN NOT NULL DEFAULT false,
  telegram_bot_token TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shop_settings
  ADD COLUMN IF NOT EXISTS shop_name TEXT NOT NULL DEFAULT 'ร้านเล็กคาร์แคร์และประดับยนต์',
  ADD COLUMN IF NOT EXISTS shop_address TEXT NOT NULL DEFAULT '424 หมู่ 6 ต.สามควายเผือก อ.เมืองนครปฐม จ.นครปฐม 73000',
  ADD COLUMN IF NOT EXISTS shop_phone TEXT NOT NULL DEFAULT '088-187-6998',
  ADD COLUMN IF NOT EXISTS google_maps_url TEXT NOT NULL DEFAULT 'https://maps.app.goo.gl/G9kRnF6ApuxXJ2as8',
  ADD COLUMN IF NOT EXISTS business_hours_text TEXT NOT NULL DEFAULT 'เปิดบริการ 07:00 – 17:00 น. (หยุดทุกวันจันทร์)',
  ADD COLUMN IF NOT EXISTS slot_start_time TEXT NOT NULL DEFAULT '07:30',
  ADD COLUMN IF NOT EXISTS slot_end_time TEXT NOT NULL DEFAULT '16:30',
  ADD COLUMN IF NOT EXISTS slot_interval_minutes INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS closed_weekdays JSONB NOT NULL DEFAULT '[1]'::jsonb,
  ADD COLUMN IF NOT EXISTS admin_pin TEXT,
  ADD COLUMN IF NOT EXISTS loyalty_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS loyalty_target INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS telegram_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS promptpay_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS promptpay_id TEXT NOT NULL DEFAULT '0881876998',
  ADD COLUMN IF NOT EXISTS promptpay_name TEXT NOT NULL DEFAULT 'ร้านเล็กคาร์แคร์และประดับยนต์';

-- 3. ตารางประกาศหน้าร้าน (เก็บ 1 แถว id = 1)
CREATE TABLE IF NOT EXISTS public.announcements (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  message TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT false,
  theme TEXT NOT NULL DEFAULT 'blue' CHECK (theme IN ('blue', 'orange', 'red')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ตารางวันที่ร้านหยุดพิเศษ / ปิดรับคิว
CREATE TABLE IF NOT EXISTS public.closed_dates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  closed_date DATE NOT NULL UNIQUE,
  reason TEXT NOT NULL DEFAULT 'วันหยุดร้าน',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ตารางแกลเลอรีผลงานร้าน (Before / After หรือผลงานติดตั้งประดับยนต์)
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'carcare' CHECK (category IN ('carcare', 'accessories')),
  description TEXT NOT NULL DEFAULT '',
  image_data TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ตารางรายการจองคิว (รองรับจองหลายบริการใน 1 คิว + หมายเหตุลูกค้า + ช่องทางจอง online/walkin)
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  license_plate TEXT NOT NULL DEFAULT '',
  car_model TEXT NOT NULL DEFAULT '',
  car_type TEXT NOT NULL CHECK (car_type IN ('eco', 'sedan', 'suv', 'pickup_van')),
  service_id TEXT REFERENCES public.services(id) ON UPDATE CASCADE ON DELETE SET NULL,
  service_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  service_name TEXT NOT NULL,
  total_price INTEGER NOT NULL CHECK (total_price >= 0),
  duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes > 0),
  booking_date DATE NOT NULL,
  time_slot TEXT NOT NULL,
  bay_number INTEGER,
  customer_note TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  booking_source TEXT NOT NULL DEFAULT 'online' CHECK (booking_source IN ('online', 'walkin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'washing', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bookings ALTER COLUMN service_id DROP NOT NULL;
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS car_model TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bay_number INTEGER,
  ADD COLUMN IF NOT EXISTS service_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS customer_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS booking_source TEXT NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash',
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS payment_slip_data TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS promo_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS assigned_staff TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS extra_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS inspection_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS slip_verification JSONB;

-- เปิดใช้งาน Supabase Realtime สำหรับตาราง bookings (อัปเดตสถานะสดแบบ Real-time)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_service_id_fkey;
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_service_id_fkey
  FOREIGN KEY (service_id) REFERENCES public.services(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- Indexes สำหรับค้นหาคิวและตรวจสอบสล็อตเวลาแบบ Real-time
CREATE INDEX IF NOT EXISTS idx_bookings_date_slot ON public.bookings (booking_date, time_slot);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON public.bookings (customer_phone);
CREATE INDEX IF NOT EXISTS idx_bookings_code ON public.bookings (booking_code);
CREATE INDEX IF NOT EXISTS idx_closed_dates_date ON public.closed_dates (closed_date);

-- Trigger อัปเดต updated_at อัตโนมัติ
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shop_settings_updated_at ON public.shop_settings;
CREATE TRIGGER trg_shop_settings_updated_at
  BEFORE UPDATE ON public.shop_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON public.announcements;
CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.closed_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Services
DROP POLICY IF EXISTS "Allow public read services" ON public.services;
CREATE POLICY "Allow public read services"
  ON public.services FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert services" ON public.services;
-- ฟังก์ชันตรวจสิทธิ์เจ้าของร้าน (ล็อกเฉพาะอีเมล supin.nak1@gmail.com ที่ยืนยันผ่าน Supabase Auth แล้ว)
CREATE OR REPLACE FUNCTION public.is_shop_owner()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = 'supin.nak1@gmail.com'
    AND (auth.jwt() ->> 'role') = 'authenticated';
$$;

CREATE POLICY "Allow app insert services"
  ON public.services FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app update services" ON public.services;
CREATE POLICY "Allow app update services"
  ON public.services FOR UPDATE TO authenticated USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app delete services" ON public.services;
CREATE POLICY "Allow app delete services"
  ON public.services FOR DELETE TO authenticated USING (public.is_shop_owner());

-- Shop Settings
DROP POLICY IF EXISTS "Allow app read shop_settings" ON public.shop_settings;
CREATE POLICY "Allow app read shop_settings"
  ON public.shop_settings FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app update shop_settings" ON public.shop_settings;
CREATE POLICY "Allow app update shop_settings"
  ON public.shop_settings FOR UPDATE TO authenticated USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app insert shop_settings" ON public.shop_settings;
CREATE POLICY "Allow app insert shop_settings"
  ON public.shop_settings FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

-- Announcements
DROP POLICY IF EXISTS "Allow app read announcements" ON public.announcements;
CREATE POLICY "Allow app read announcements"
  ON public.announcements FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert announcements" ON public.announcements;
CREATE POLICY "Allow app insert announcements"
  ON public.announcements FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app update announcements" ON public.announcements;
CREATE POLICY "Allow app update announcements"
  ON public.announcements FOR UPDATE TO authenticated USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

-- Closed Dates
DROP POLICY IF EXISTS "Allow app read closed_dates" ON public.closed_dates;
CREATE POLICY "Allow app read closed_dates"
  ON public.closed_dates FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert closed_dates" ON public.closed_dates;
CREATE POLICY "Allow app insert closed_dates"
  ON public.closed_dates FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app delete closed_dates" ON public.closed_dates;
CREATE POLICY "Allow app delete closed_dates"
  ON public.closed_dates FOR DELETE TO authenticated USING (public.is_shop_owner());

-- Gallery Items
DROP POLICY IF EXISTS "Allow app read gallery_items" ON public.gallery_items;
CREATE POLICY "Allow app read gallery_items"
  ON public.gallery_items FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert gallery_items" ON public.gallery_items;
CREATE POLICY "Allow app insert gallery_items"
  ON public.gallery_items FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app delete gallery_items" ON public.gallery_items;
CREATE POLICY "Allow app delete gallery_items"
  ON public.gallery_items FOR DELETE TO authenticated USING (public.is_shop_owner());

-- Bookings (ปิด anon SELECT ทั้งตารางป้องกันข้อมูลลูกค้ารั่ว — ลูกค้าดูคิวของตัวเองและช่องว่างผ่าน Secure RPC ด้านล่าง)
DROP POLICY IF EXISTS "Allow app read bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow owner read bookings" ON public.bookings;
CREATE POLICY "Allow owner read bookings"
  ON public.bookings FOR SELECT TO authenticated USING (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app insert bookings" ON public.bookings;
CREATE POLICY "Allow app insert bookings"
  ON public.bookings FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow app update bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow owner update bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow customer cancel pending bookings" ON public.bookings;
CREATE POLICY "Allow owner update bookings"
  ON public.bookings FOR UPDATE TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

-- ยกเลิก policy เดิมที่เปิดให้ anon แก้ไขแถว bookings โดยตรง (เปลี่ยนไปใช้ RPC ด้านล่างแทน)
DROP POLICY IF EXISTS "Allow customer cancel pending bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow customer submit payment slip" ON public.bookings;
DROP POLICY IF EXISTS "Allow customer reschedule pending bookings" ON public.bookings;

-- ป้องกัน anon อ่านคอลัมน์ลับจาก shop_settings
REVOKE SELECT (admin_pin, telegram_bot_token, telegram_chat_id) ON public.shop_settings FROM anon;

-- ============================================================================
-- ข้อมูลตั้งต้น (ร้านเล็กคาร์แคร์และประดับยนต์ - ปิดทุกวันจันทร์)
-- ============================================================================

INSERT INTO public.shop_settings (
  id, shop_name, shop_address, shop_phone, google_maps_url, business_hours_text,
  open_time, close_time, slot_start_time, slot_end_time, slot_interval_minutes,
  capacity_per_slot, closed_weekdays, loyalty_enabled, loyalty_target
)
VALUES (
  1,
  'ร้านเล็กคาร์แคร์และประดับยนต์',
  '424 หมู่ 6 ต.สามควายเผือก อ.เมืองนครปฐม จ.นครปฐม 73000',
  '088-187-6998',
  'https://maps.app.goo.gl/G9kRnF6ApuxXJ2as8',
  'เปิดบริการ 07:00 – 17:00 น. (หยุดทุกวันจันทร์)',
  '07:00',
  '17:00',
  '07:30',
  '16:30',
  60,
  2,
  '[1]'::jsonb,
  true,
  10
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.announcements (id, message, is_active, theme)
VALUES (1, '', false, 'blue')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.services (
  id, category, name, description, duration_minutes, features,
  price_eco, price_sedan, price_suv, price_pickup_van, is_active, sort_order
)
VALUES
  (
    'wash-vacuum',
    'carcare',
    'ล้างสี - ดูดฝุ่น',
    'ล้างทำความสะอาดภายนอกด้วยโฟมถนอมสีรถ พร้อมดูดฝุ่นและเช็ดเบาะคอนโซลภายใน',
    45,
    '["ล้างโฟม pH Balance ไม่กัดสี", "เช็ดแห้งด้วยผ้าไมโครไฟเบอร์", "ดูดฝุ่นพรมและช่องเก็บของ", "ทายางดำเงางาม"]'::jsonb,
    180, 220, 260, 300, true, 1
  ),
  (
    'wash-wax',
    'carcare',
    'ล้างสี - ดูดฝุ่น + เคลือบสี',
    'ล้างดูดฝุ่นครบชุด พร้อมลงแวกซ์เคลือบสีช่วยเพิ่มความเงาฉ่ำและลดการเกาะตัวของฝุ่น',
    60,
    '["รวมล้างสี - ดูดฝุ่นมาตรฐาน", "เคลือบสี Liquid Wax เกรดพรีเมียม", "เช็ดกระจกใสไร้คราบน้ำ", "บำรุงคอนโซลและพลาสติกภายใน"]'::jsonb,
    350, 420, 490, 550, true, 2
  ),
  (
    'engine-bay',
    'carcare',
    'ล้างห้องเครื่อง',
    'ขจัดคราบน้ำมันและฝุ่นสะสมในห้องเครื่องอย่างปลอดภัย พร้อมเคลือบปกป้องสายไฟและท่อยาง',
    45,
    '["คลุมจุดสำคัญและกล่องไฟก่อนล้าง", "น้ำยาขจัดคราบน้ำมันเฉพาะทาง", "เป่าแห้งสนิททุกจุด", "เคลือบเงาพลาสติกและท่อยางห้องเครื่อง"]'::jsonb,
    300, 350, 400, 450, true, 3
  ),
  (
    'interior-deep-clean',
    'carcare',
    'ซักเบาะพรม - ฟอกภายใน',
    'ฟื้นฟูห้องโดยสารล้ำลึก ขจัดคราบฝังแน่น กลิ่นอับ และฆ่าเชื้อแบคทีเรียด้วยเครื่องสกัดร้อน',
    150,
    '["ซักเบาะผ้า / ทำความสะอาดและบำรุงเบาะหนัง", "ฟอกพรมพื้นและแผงประตู", "ทำความสะอาดเพดานและช่องแอร์", "อบโอโซนฆ่าเชื้อและดับกลิ่นอับ"]'::jsonb,
    1200, 1400, 1650, 1900, true, 4
  ),
  (
    'full-detailing',
    'carcare',
    'แพ็กเกจดูแลครบวงจร',
    'รวมล้างสี ดูดฝุ่น เคลือบสี และล้างห้องเครื่องในครั้งเดียว คุ้มค่าและดูแลรถได้ครบทุกจุด',
    120,
    '["ล้างสี - ดูดฝุ่นเต็มรูปแบบ", "เคลือบสีเงาฉ่ำปกป้องผิวสีรถ", "ล้างทำความสะอาดห้องเครื่องพร้อมเคลือบ", "อบโอโซนฆ่าเชื้อภายในห้องโดยสาร"]'::jsonb,
    790, 890, 1050, 1190, true, 5
  ),
  (
    'acc-headlight-polish',
    'accessories',
    'ขัดโคมไฟหน้า + เคลือบใส',
    'แก้ไขปัญหาโคมไฟหน้าเหลือง ขุ่นมัว ให้กลับมาใสสว่าง เพิ่มทัศนวิสัยในการขับขี่เวลากลางคืน',
    60,
    '["ขัดลอกคราบเหลืองและความหมองคล้ำทั้ง 2 ข้าง", "ขัดเงาไล่ความละเอียดหลายขั้นตอน", "เคลือบน้ำยาป้องกันรังสี UV ลดการกลับมาเหลือง", "ตรวจเช็กความสว่างหลังทำเสร็จ"]'::jsonb,
    500, 550, 600, 650, true, 6
  ),
  (
    'acc-install-check',
    'accessories',
    'ติดตั้ง / ตรวจเช็กอุปกรณ์ประดับยนต์',
    'จองคิวเข้าติดตั้งหรือตรวจเช็กอุปกรณ์ประดับยนต์ (ค่าบริการเริ่มต้น ตรวจเช็กและประเมินราคาหน้างาน)',
    60,
    '["ติดตั้งกล้องหน้ารถ-หลังรถ และเดินเก็บสายไฟเรียบร้อย", "เปลี่ยนหลอดไฟหน้า LED / ไฟตัดหมอก / แตรรถ", "ติดตั้งใบปัดน้ำฝน กันสาด พรมปูพื้น และอุปกรณ์เสริม", "ตรวจเช็กไฟสัญญาณและระบบอุปกรณ์ประดับยนต์"]'::jsonb,
    300, 300, 350, 350, true, 7
  ),
  (
    'acc-glass-coating',
    'accessories',
    'ขจัดคราบน้ำกระจก + เคลือบกระจกกันน้ำ',
    'ขจัดคราบหินปูนและคราบน้ำฝังแน่นบนกระจกรถ พร้อมเคลือบสารไล่น้ำเพื่อทัศนวิสัยคมชัดขณะฝนตก',
    45,
    '["ขจัดคราบน้ำ คราบหินปูน และฟิล์มน้ำมันบนกระจก", "เคลือบกระจกกันน้ำเกาะ (Water Repellent) รอบคัน", "เช็ดทำความสะอาดใบปัดน้ำฝน", "ช่วยลดคราบฝุ่นและเพิ่มความปลอดภัยเวลาฝนตก"]'::jsonb,
    350, 400, 450, 500, true, 8
  )
ON CONFLICT (id) DO NOTHING;

-- พร้อมเปิดใช้งานจริง (ไม่มีข้อมูลรายการจองตัวอย่าง)

-- ============================================================================
-- 7) ตารางบัญชีสมาชิก (member_accounts) และโรงรถส่วนตัว (member_vehicles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.member_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  email_verified BOOLEAN NOT NULL DEFAULT false,
  password_hash TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#1D4ED8',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.member_accounts ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.member_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.member_accounts(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  car_type TEXT NOT NULL CHECK (car_type IN ('eco', 'sedan', 'suv', 'pickup_van')),
  car_model TEXT NOT NULL DEFAULT '',
  license_plate TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_member_accounts_phone ON public.member_accounts (phone);
CREATE INDEX IF NOT EXISTS idx_member_vehicles_member ON public.member_vehicles (member_id);

DROP TRIGGER IF EXISTS trg_member_accounts_updated_at ON public.member_accounts;
CREATE TRIGGER trg_member_accounts_updated_at
  BEFORE UPDATE ON public.member_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.member_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_vehicles ENABLE ROW LEVEL SECURITY;

-- ล็อก RLS ของตารางสมาชิกและโรงรถให้เข้าถึงโดยตรงได้เฉพาะเจ้าของร้าน (ลูกค้าใช้งานผ่าน Secure RPC ด้านล่างเท่านั้น)
DROP POLICY IF EXISTS "Allow app read member_accounts" ON public.member_accounts;
DROP POLICY IF EXISTS "Allow app insert member_accounts" ON public.member_accounts;
DROP POLICY IF EXISTS "Allow app update member_accounts" ON public.member_accounts;
DROP POLICY IF EXISTS "Allow owner delete member_accounts" ON public.member_accounts;
DROP POLICY IF EXISTS "Allow owner manage member_accounts" ON public.member_accounts;
CREATE POLICY "Allow owner manage member_accounts"
  ON public.member_accounts FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app read member_vehicles" ON public.member_vehicles;
DROP POLICY IF EXISTS "Allow app insert member_vehicles" ON public.member_vehicles;
DROP POLICY IF EXISTS "Allow app update member_vehicles" ON public.member_vehicles;
DROP POLICY IF EXISTS "Allow app delete member_vehicles" ON public.member_vehicles;
DROP POLICY IF EXISTS "Allow owner manage member_vehicles" ON public.member_vehicles;
CREATE POLICY "Allow owner manage member_vehicles"
  ON public.member_vehicles FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

-- พร้อมเปิดใช้งานจริง (ไม่มีบัญชีสมาชิกและรถตัวอย่าง)

-- ============================================================================
-- 8) ตารางประวัติ Log กันโกง (audit_logs - บันทึกอย่างเดียว แก้ไข/ลบไม่ได้)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('payment', 'booking', 'member', 'service', 'settings', 'security')),
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  target_ref TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  amount INTEGER,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON public.audit_logs (category);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow app insert audit_logs" ON public.audit_logs;
CREATE POLICY "Allow app insert audit_logs"
  ON public.audit_logs FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow owner read audit_logs" ON public.audit_logs;
CREATE POLICY "Allow owner read audit_logs"
  ON public.audit_logs FOR SELECT TO authenticated USING (public.is_shop_owner());

-- ============================================================================
-- 9) ตารางโค้ดส่วนลด (promo_codes), แลกแต้มสะสม (loyalty_redemptions) และรายจ่าย (shop_expenses)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_spend INTEGER NOT NULL DEFAULT 0 CHECK (min_spend >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read promo_codes" ON public.promo_codes;
CREATE POLICY "Allow public read promo_codes"
  ON public.promo_codes FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow owner manage promo_codes" ON public.promo_codes;
CREATE POLICY "Allow owner manage promo_codes"
  ON public.promo_codes FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

CREATE OR REPLACE FUNCTION public.increment_promo_usage(p_code TEXT)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
AS $$
  UPDATE public.promo_codes
  SET usage_count = usage_count + 1
  WHERE upper(code) = upper(p_code);
$$;

INSERT INTO public.promo_codes (code, description, discount_type, discount_value, min_spend, is_active)
VALUES ('CARCARE50', 'ส่วนลดต้อนรับสมาชิกใหม่ 50 บาท', 'fixed', 50, 200, true)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone TEXT NOT NULL,
  points_used INTEGER NOT NULL DEFAULT 10 CHECK (points_used >= 1),
  booking_code TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  redeemed_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_phone ON public.loyalty_redemptions (customer_phone);

ALTER TABLE public.loyalty_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow read loyalty_redemptions"
  ON public.loyalty_redemptions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow insert loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow insert loyalty_redemptions"
  ON public.loyalty_redemptions FOR INSERT TO anon, authenticated WITH CHECK (points_used >= 3);

DROP POLICY IF EXISTS "Allow owner delete loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow owner delete loyalty_redemptions"
  ON public.loyalty_redemptions FOR DELETE TO authenticated USING (public.is_shop_owner());

CREATE TABLE IF NOT EXISTS public.shop_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date DATE NOT NULL,
  category TEXT NOT NULL DEFAULT 'supplies' CHECK (category IN ('supplies', 'utilities', 'salary', 'equipment', 'other')),
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_expenses_date ON public.shop_expenses (expense_date DESC);

ALTER TABLE public.shop_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage shop_expenses" ON public.shop_expenses;
CREATE POLICY "Allow owner manage shop_expenses"
  ON public.shop_expenses FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());


-- ============================================================================
-- 10) ตารางความลับร้าน (shop_secrets - อ่าน/แก้ได้เฉพาะเจ้าของร้านเท่านั้น)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shop_secrets (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  telegram_enabled BOOLEAN NOT NULL DEFAULT false,
  telegram_bot_token TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  slip_verify_enabled BOOLEAN NOT NULL DEFAULT false,
  slip_verify_provider TEXT NOT NULL DEFAULT 'local' CHECK (slip_verify_provider IN ('local', 'slipok', 'easyslip', 'custom')),
  slip_verify_endpoint TEXT NOT NULL DEFAULT '',
  slip_verify_api_key TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_shop_secrets_updated_at ON public.shop_secrets;
CREATE TRIGGER trg_shop_secrets_updated_at
  BEFORE UPDATE ON public.shop_secrets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.shop_secrets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage shop_secrets" ON public.shop_secrets;
CREATE POLICY "Allow owner manage shop_secrets"
  ON public.shop_secrets FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

INSERT INTO public.shop_secrets (id, telegram_enabled, telegram_bot_token, telegram_chat_id)
SELECT 1, COALESCE(telegram_enabled, false), COALESCE(telegram_bot_token, ''), COALESCE(telegram_chat_id, '')
FROM public.shop_settings
WHERE id = 1
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 11) Secure RPC สำหรับลูกค้า (ยกเลิกคิว / เลื่อนนัด / แนบสลิป อย่างปลอดภัย)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.customer_cancel_booking(
  p_booking_code TEXT,
  p_phone TEXT
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.bookings;
BEGIN
  SELECT * INTO v_row
  FROM public.bookings
  WHERE upper(booking_code) = upper(trim(p_booking_code))
    AND regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบรายการจองหรือเบอร์โทรไม่ตรงกับคิวนี้';
  END IF;

  IF v_row.status <> 'pending' THEN
    RAISE EXCEPTION 'สามารถยกเลิกได้เฉพาะคิวที่อยู่ในสถานะรอรับบริการเท่านั้น';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled', updated_at = NOW()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_reschedule_booking(
  p_booking_code TEXT,
  p_phone TEXT,
  p_new_date DATE,
  p_new_slot TEXT
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.bookings;
  v_cap INTEGER := 2;
  v_booked INTEGER := 0;
  v_is_closed BOOLEAN := false;
BEGIN
  SELECT * INTO v_row
  FROM public.bookings
  WHERE upper(booking_code) = upper(trim(p_booking_code))
    AND regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบรายการจองหรือเบอร์โทรไม่ตรงกับคิวนี้';
  END IF;

  IF v_row.status <> 'pending' THEN
    RAISE EXCEPTION 'สามารถเลื่อนนัดได้เฉพาะคิวที่ยังรอรับบริการเท่านั้น';
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.closed_dates WHERE closed_date = p_new_date) INTO v_is_closed;
  IF v_is_closed THEN
    RAISE EXCEPTION 'วันที่เลือกเป็นวันหยุดร้าน กรุณาเลือกวันอื่น';
  END IF;

  SELECT COALESCE(capacity_per_slot, 2) INTO v_cap FROM public.shop_settings WHERE id = 1;
  SELECT COUNT(*) INTO v_booked
  FROM public.bookings
  WHERE booking_date = p_new_date
    AND time_slot = p_new_slot
    AND status <> 'cancelled'
    AND id <> v_row.id;

  IF v_booked >= v_cap THEN
    RAISE EXCEPTION 'รอบเวลา % น. เต็มแล้ว กรุณาเลือกรอบเวลาอื่น', p_new_slot;
  END IF;

  UPDATE public.bookings
  SET booking_date = p_new_date,
      time_slot = p_new_slot,
      updated_at = NOW()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_submit_slip(
  p_booking_code TEXT,
  p_phone TEXT,
  p_slip_url TEXT,
  p_verification JSONB DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.bookings;
BEGIN
  SELECT * INTO v_row
  FROM public.bookings
  WHERE upper(booking_code) = upper(trim(p_booking_code))
    AND regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบรายการจองหรือเบอร์โทรไม่ตรงกับคิวนี้';
  END IF;

  IF v_row.status NOT IN ('pending', 'washing') THEN
    RAISE EXCEPTION 'ไม่สามารถแนบสลิปสำหรับคิวในสถานะนี้ได้';
  END IF;

  IF v_row.payment_status NOT IN ('unpaid', 'rejected') THEN
    RAISE EXCEPTION 'รายการนี้ได้แนบสลิปหรือชำระเงินแล้ว';
  END IF;

  UPDATE public.bookings
  SET payment_method = 'promptpay',
      payment_status = 'slip_uploaded',
      payment_slip_data = coalesce(p_slip_url, ''),
      slip_verification = COALESCE(p_verification, slip_verification),
      updated_at = NOW()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.customer_cancel_booking(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_reschedule_booking(TEXT, TEXT, DATE, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_submit_slip(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- ============================================================================
-- 12) ตารางรายชื่อช่าง / พนักงาน (shop_staff)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shop_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'ช่างล้างรถ',
  phone TEXT NOT NULL DEFAULT '',
  commission_rate INTEGER NOT NULL DEFAULT 0 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shop_staff ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read shop_staff" ON public.shop_staff;
CREATE POLICY "Allow read shop_staff"
  ON public.shop_staff FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_shop_owner());

DROP POLICY IF EXISTS "Allow owner manage shop_staff" ON public.shop_staff;
CREATE POLICY "Allow owner manage shop_staff"
  ON public.shop_staff FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

-- พร้อมเพิ่มรายชื่อช่างจริงได้เองจากหน้า /admin > แท็บ ช่าง & รีวิว

-- ============================================================================
-- 13) ตารางรีวิวและให้คะแนนจากลูกค้า (booking_reviews)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.booking_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  booking_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  car_model TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_reviews_created ON public.booking_reviews (created_at DESC);

ALTER TABLE public.booking_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read published reviews" ON public.booking_reviews;
CREATE POLICY "Allow public read published reviews"
  ON public.booking_reviews FOR SELECT TO anon, authenticated
  USING (is_published = true OR public.is_shop_owner());

DROP POLICY IF EXISTS "Allow customer insert review" ON public.booking_reviews;
CREATE POLICY "Allow customer insert review"
  ON public.booking_reviews FOR INSERT TO anon, authenticated
  WITH CHECK (rating >= 1 AND rating <= 5);

DROP POLICY IF EXISTS "Allow owner manage reviews" ON public.booking_reviews;
CREATE POLICY "Allow owner manage reviews"
  ON public.booking_reviews FOR UPDATE TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow owner delete reviews" ON public.booking_reviews;
CREATE POLICY "Allow owner delete reviews"
  ON public.booking_reviews FOR DELETE TO authenticated
  USING (public.is_shop_owner());

-- ============================================================================
-- 14) Supabase Storage Bucket สำหรับรูปสลิป แกลเลอรี และรูปตรวจสภาพรถ
-- ============================================================================
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES (
    'carcare-media',
    'carcare-media',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
  ON CONFLICT (id) DO NOTHING;
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;

DO $$
BEGIN
  DROP POLICY IF EXISTS "Public read carcare-media" ON storage.objects;
  CREATE POLICY "Public read carcare-media"
    ON storage.objects FOR SELECT TO anon, authenticated
    USING (bucket_id = 'carcare-media');

  DROP POLICY IF EXISTS "Customer upload slips to carcare-media" ON storage.objects;
  CREATE POLICY "Customer upload slips to carcare-media"
    ON storage.objects FOR INSERT TO anon, authenticated
    WITH CHECK (bucket_id = 'carcare-media' AND (storage.foldername(name))[1] = 'slips');

  DROP POLICY IF EXISTS "Owner manage carcare-media" ON storage.objects;
  CREATE POLICY "Owner manage carcare-media"
    ON storage.objects FOR ALL TO authenticated
    USING (bucket_id = 'carcare-media' AND public.is_shop_owner())
    WITH CHECK (bucket_id = 'carcare-media' AND public.is_shop_owner());
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;


-- ============================================================================
-- 15) ปิดช่องโหว่การอ่านข้อมูลลูกค้า + ระบบกันสแปมจองคิว + Secure Member RPCs
-- ============================================================================

-- 15.1 Trigger กันบอท/สแปมจองคิวรัวๆ (จำกัด 3 คิวค้างต่อวัน และ 6 คิวใน 24 ชม. ต่อเบอร์โทร; ยกเว้นเจ้าของร้าน)
CREATE OR REPLACE FUNCTION public.enforce_booking_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(NEW.customer_phone, ''), '[^0-9]', '', 'g');
  v_active_same_day INTEGER := 0;
  v_recent_24h INTEGER := 0;
BEGIN
  IF public.is_shop_owner() THEN
    RETURN NEW;
  END IF;

  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้องอย่างน้อย 9-10 หลัก';
  END IF;

  SELECT COUNT(*) INTO v_active_same_day
  FROM public.bookings
  WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
    AND booking_date = NEW.booking_date
    AND status IN ('pending', 'washing');

  IF v_active_same_day >= 3 THEN
    RAISE EXCEPTION 'เบอร์โทรนี้มีคิวรอรับบริการในวันที่เลือกครบ 3 คิวแล้ว กรุณาติดต่อร้านหากต้องการจองเพิ่ม';
  END IF;

  SELECT COUNT(*) INTO v_recent_24h
  FROM public.bookings
  WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
    AND created_at >= NOW() - INTERVAL '24 hours'
    AND status <> 'cancelled';

  IF v_recent_24h >= 6 THEN
    RAISE EXCEPTION 'มีการจองคิวจากเบอร์โทรนี้ถี่เกินไป กรุณารอสักครู่หรือโทรจองกับทางร้านโดยตรง';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_rate_limit ON public.bookings;
CREATE TRIGGER trg_bookings_rate_limit
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_booking_rate_limit();

-- 15.2 ดูจำนวนรถในแต่ละรอบเวลา (ไม่เปิดเผยชื่อ เบอร์โทร ทะเบียน หรือสลิปของลูกค้า)
CREATE OR REPLACE FUNCTION public.get_slot_occupancy(p_date DATE)
RETURNS TABLE (
  time_slot TEXT,
  duration_minutes INTEGER,
  status TEXT
)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.time_slot, b.duration_minutes, b.status
  FROM public.bookings b
  WHERE b.booking_date = p_date
    AND b.status <> 'cancelled';
$$;

-- 15.3 ค้นหาคิวของลูกค้าเฉพาะเบอร์โทรหรือรหัสคิวที่ตรงกันเป๊ะเท่านั้น
CREATE OR REPLACE FUNCTION public.lookup_customer_bookings(
  p_phone TEXT DEFAULT NULL,
  p_code TEXT DEFAULT NULL
)
RETURNS SETOF public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_clean_code TEXT := upper(trim(coalesce(p_code, '')));
BEGIN
  IF length(v_clean_code) >= 5 THEN
    RETURN QUERY
      SELECT *
      FROM public.bookings
      WHERE upper(booking_code) = v_clean_code
      ORDER BY booking_date DESC, time_slot DESC
      LIMIT 20;
    RETURN;
  END IF;

  IF length(v_clean_phone) >= 9 THEN
    RETURN QUERY
      SELECT *
      FROM public.bookings
      WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
      ORDER BY booking_date DESC, time_slot DESC
      LIMIT 40;
    RETURN;
  END IF;

  RETURN;
END;
$$;

-- 15.4 Secure Member RPCs (ไม่ส่งคืน password_hash และตรวจสิทธิ์เจ้าของบัญชีทุกครั้ง)
CREATE OR REPLACE FUNCTION public.member_login(
  p_identifier TEXT,
  p_password_hash TEXT DEFAULT '',
  p_plain_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id TEXT := trim(coalesce(p_identifier, ''));
  v_clean_phone TEXT := regexp_replace(v_id, '[^0-9]', '', 'g');
  v_row public.member_accounts;
  v_expected_hash TEXT;
BEGIN
  IF position('@' IN v_id) > 0 THEN
    SELECT * INTO v_row
    FROM public.member_accounts
    WHERE lower(email) = lower(v_id)
    LIMIT 1;
  ELSE
    SELECT * INTO v_row
    FROM public.member_accounts
    WHERE regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_expected_hash := CASE
    WHEN p_plain_password IS NOT NULL AND p_plain_password <> '' THEN
      encode(
        digest(
          'lekcarcare-v1:' || regexp_replace(v_row.phone, '[^0-9]', '', 'g') || ':' || trim(p_plain_password),
          'sha256'
        ),
        'hex'
      )
    ELSE
      p_password_hash
  END;

  IF v_row.password_hash <> v_expected_hash AND v_row.password_hash <> p_password_hash THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_check_duplicate(
  p_phone TEXT,
  p_email TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_clean_email TEXT := lower(trim(coalesce(p_email, '')));
  v_phone_exists BOOLEAN := false;
  v_email_exists BOOLEAN := false;
BEGIN
  IF length(v_clean_phone) >= 9 THEN
    SELECT EXISTS(
      SELECT 1 FROM public.member_accounts
      WHERE regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
    ) INTO v_phone_exists;
  END IF;

  IF length(v_clean_email) > 3 THEN
    SELECT EXISTS(
      SELECT 1 FROM public.member_accounts
      WHERE lower(email) = v_clean_email
    ) INTO v_email_exists;
  END IF;

  RETURN jsonb_build_object(
    'phone_exists', v_phone_exists,
    'email_exists', v_email_exists
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_register(
  p_full_name TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_password_hash TEXT,
  p_email_verified BOOLEAN DEFAULT false,
  p_avatar_color TEXT DEFAULT '#1D4ED8'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_clean_email TEXT := lower(trim(coalesce(p_email, '')));
  v_row public.member_accounts;
BEGIN
  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'กรุณากรอกเบอร์โทรศัพท์ 10 หลักให้ถูกต้อง';
  END IF;

  IF EXISTS(SELECT 1 FROM public.member_accounts WHERE regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone) THEN
    RAISE EXCEPTION 'เบอร์โทรศัพท์นี้สมัครสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบแทน';
  END IF;

  IF length(v_clean_email) > 3 AND EXISTS(SELECT 1 FROM public.member_accounts WHERE lower(email) = v_clean_email) THEN
    RAISE EXCEPTION 'อีเมลนี้ถูกใช้สมัครสมาชิกไว้แล้ว';
  END IF;

  INSERT INTO public.member_accounts (full_name, phone, email, email_verified, password_hash, avatar_color)
  VALUES (trim(p_full_name), v_clean_phone, v_clean_email, coalesce(p_email_verified, false), p_password_hash, coalesce(p_avatar_color, '#1D4ED8'))
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_google_resolve()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_row public.member_accounts;
BEGIN
  IF v_email = '' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_row
  FROM public.member_accounts
  WHERE lower(email) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT v_row.email_verified THEN
    UPDATE public.member_accounts SET email_verified = true WHERE id = v_row.id RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_google_complete(
  p_full_name TEXT,
  p_phone TEXT,
  p_password_hash TEXT,
  p_avatar_color TEXT DEFAULT '#1D4ED8'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.member_accounts;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'ไม่พบเซสชัน Google กรุณาเข้าสู่ระบบด้วย Google ใหม่อีกครั้ง';
  END IF;

  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักให้ถูกต้อง';
  END IF;

  SELECT * INTO v_row
  FROM public.member_accounts
  WHERE regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.member_accounts
    SET email = v_email,
        email_verified = true,
        full_name = CASE WHEN trim(coalesce(full_name, '')) = '' THEN trim(p_full_name) ELSE full_name END
    WHERE id = v_row.id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.member_accounts (full_name, phone, email, email_verified, password_hash, avatar_color)
    VALUES (trim(p_full_name), v_clean_phone, v_email, true, p_password_hash, coalesce(p_avatar_color, '#1D4ED8'))
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_update_profile(
  p_member_id UUID,
  p_phone TEXT,
  p_full_name TEXT,
  p_email TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.member_accounts;
BEGIN
  UPDATE public.member_accounts
  SET full_name = trim(p_full_name),
      email = CASE WHEN p_email IS NOT NULL THEN lower(trim(p_email)) ELSE email END
  WHERE id = p_member_id
    AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบบัญชีสมาชิกหรือสิทธิ์ไม่ตรงกัน';
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.member_change_password(
  p_member_id UUID,
  p_phone TEXT,
  p_old_hash TEXT,
  p_new_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_updated INTEGER := 0;
BEGIN
  UPDATE public.member_accounts
  SET password_hash = p_new_hash
  WHERE id = p_member_id
    AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
    AND password_hash = p_old_hash;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.member_list_vehicles(
  p_member_id UUID,
  p_phone TEXT
)
RETURNS SETOF public.member_vehicles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM public.member_accounts
    WHERE id = p_member_id
      AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT * FROM public.member_vehicles
    WHERE member_id = p_member_id
    ORDER BY is_default DESC, created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.member_add_vehicle(
  p_member_id UUID,
  p_phone TEXT,
  p_label TEXT,
  p_car_type TEXT,
  p_car_model TEXT,
  p_license_plate TEXT,
  p_is_default BOOLEAN DEFAULT false
)
RETURNS public.member_vehicles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_row public.member_vehicles;
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM public.member_accounts
    WHERE id = p_member_id
      AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  ) THEN
    RAISE EXCEPTION 'ไม่พบสิทธิ์เจ้าของโรงรถ';
  END IF;

  IF p_is_default THEN
    UPDATE public.member_vehicles SET is_default = false WHERE member_id = p_member_id;
  END IF;

  INSERT INTO public.member_vehicles (member_id, label, car_type, car_model, license_plate, is_default)
  VALUES (p_member_id, trim(coalesce(p_label, '')), p_car_type, trim(coalesce(p_car_model, '')), trim(coalesce(p_license_plate, '')), coalesce(p_is_default, false))
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.member_delete_vehicle(
  p_member_id UUID,
  p_phone TEXT,
  p_vehicle_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM public.member_accounts
    WHERE id = p_member_id
      AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  ) THEN
    RAISE EXCEPTION 'ไม่พบสิทธิ์เจ้าของโรงรถ';
  END IF;

  DELETE FROM public.member_vehicles WHERE id = p_vehicle_id AND member_id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.member_set_default_vehicle(
  p_member_id UUID,
  p_phone TEXT,
  p_vehicle_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM public.member_accounts
    WHERE id = p_member_id
      AND regexp_replace(phone, '[^0-9]', '', 'g') = v_clean_phone
  ) THEN
    RAISE EXCEPTION 'ไม่พบสิทธิ์เจ้าของโรงรถ';
  END IF;

  UPDATE public.member_vehicles SET is_default = false WHERE member_id = p_member_id;
  UPDATE public.member_vehicles SET is_default = true WHERE id = p_vehicle_id AND member_id = p_member_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_slot_occupancy(DATE) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_customer_bookings(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_login(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_check_duplicate(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_register(TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_google_resolve() TO authenticated;
GRANT EXECUTE ON FUNCTION public.member_google_complete(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.member_update_profile(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_change_password(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_list_vehicles(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_add_vehicle(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_delete_vehicle(UUID, TEXT, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_set_default_vehicle(UUID, TEXT, UUID) TO anon, authenticated;


-- ============================================================================
-- 16) ป้องกันข้อมูลจริง: ไม่มีการลบข้อมูลพนักงานหรือลูกค้าเมื่อรันไฟล์นี้ซ้ำ
-- (ลบเฉพาะรายการคิวทดสอบรหัส CC-DEMO-% เท่านั้น ปลอดภัยสำหรับร้านใช้งานจริง 100%)
-- ============================================================================
DELETE FROM public.bookings WHERE booking_code LIKE 'CC-DEMO-%';
DELETE FROM public.booking_reviews WHERE booking_code LIKE 'CC-DEMO-%';


-- ============================================================================
-- 17) จอคิวสดหน้าร้าน (/board), ปิดยอดประจำวัน, แพ็กเกจเหมา (Wash Pass) และสต็อกสินค้า
-- ============================================================================

-- 17.1 Secure RPC สำหรับจอทีวี/iPad ห้องรับรอง (/board) — ไม่เปิดเผยเบอร์โทรหรือสลิปลูกค้า
CREATE OR REPLACE FUNCTION public.get_public_queue_board(p_date DATE)
RETURNS TABLE (
  id UUID,
  booking_code TEXT,
  license_plate TEXT,
  car_model TEXT,
  car_type TEXT,
  service_name TEXT,
  time_slot TEXT,
  bay_number INTEGER,
  assigned_staff TEXT,
  status TEXT
)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.id,
    b.booking_code,
    b.license_plate,
    b.car_model,
    b.car_type,
    b.service_name,
    b.time_slot,
    b.bay_number,
    b.assigned_staff,
    b.status
  FROM public.bookings b
  WHERE b.booking_date = p_date
    AND b.status <> 'cancelled'
  ORDER BY b.time_slot ASC, b.created_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_queue_board(DATE) TO anon, authenticated;

-- 17.2 ตารางปิดกะ / สรุปยอดเงินสดในเก๊ะประจำวัน (daily_closings)
CREATE TABLE IF NOT EXISTS public.daily_closings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  closing_date DATE NOT NULL UNIQUE,
  opening_cash INTEGER NOT NULL DEFAULT 0,
  cash_sales INTEGER NOT NULL DEFAULT 0,
  promptpay_sales INTEGER NOT NULL DEFAULT 0,
  total_expenses INTEGER NOT NULL DEFAULT 0,
  expected_cash INTEGER NOT NULL DEFAULT 0,
  actual_cash INTEGER NOT NULL DEFAULT 0,
  cash_diff INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  closed_by TEXT NOT NULL DEFAULT 'เจ้าของร้าน',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_closings_date ON public.daily_closings (closing_date DESC);

ALTER TABLE public.daily_closings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage daily_closings" ON public.daily_closings;
CREATE POLICY "Allow owner manage daily_closings"
  ON public.daily_closings FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

-- 17.3 ตารางแพ็กเกจเหมาล้างรถล่วงหน้า / บุฟเฟต์ (wash_passes)
CREATE TABLE IF NOT EXISTS public.wash_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  license_plate TEXT NOT NULL DEFAULT '',
  package_name TEXT NOT NULL,
  total_credits INTEGER NOT NULL DEFAULT 6 CHECK (total_credits >= 1),
  used_credits INTEGER NOT NULL DEFAULT 0 CHECK (used_credits >= 0),
  price_paid INTEGER NOT NULL DEFAULT 0 CHECK (price_paid >= 0),
  expires_at DATE,
  note TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wash_passes_phone ON public.wash_passes (customer_phone);

DROP TRIGGER IF EXISTS trg_wash_passes_updated_at ON public.wash_passes;
CREATE TRIGGER trg_wash_passes_updated_at
  BEFORE UPDATE ON public.wash_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.wash_passes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage wash_passes" ON public.wash_passes;
CREATE POLICY "Allow owner manage wash_passes"
  ON public.wash_passes FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

CREATE OR REPLACE FUNCTION public.lookup_customer_passes(p_phone TEXT)
RETURNS SETOF public.wash_passes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF length(v_clean_phone) < 9 THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT *
    FROM public.wash_passes
    WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
      AND is_active = true
    ORDER BY created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_customer_passes(TEXT) TO anon, authenticated;

-- 17.4 ตารางสต็อกน้ำยา & อะไหล่ประดับยนต์ (inventory_items)
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'accessory' CHECK (category IN ('chemical', 'accessory', 'consumable')),
  unit TEXT NOT NULL DEFAULT 'ชิ้น',
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  min_stock INTEGER NOT NULL DEFAULT 3 CHECK (min_stock >= 0),
  unit_price INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_inventory_items_updated_at ON public.inventory_items;
CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage inventory_items" ON public.inventory_items;
CREATE POLICY "Allow owner manage inventory_items"
  ON public.inventory_items FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());


-- ============================================================================
-- 18) อัปเกรดระบบฟรี 100% (Non-Destructive / ไม่ลบข้อมูลเดิม)
--     - Atomic Booking RPC กันจองซ้ำ (Race Condition) & ล็อกราคาฝั่ง Server
--     - สิทธิ์พนักงานหน้าร้าน (Staff RBAC)
--     - รีเซ็ตรหัสผ่านลูกค้าสมาชิกผ่าน Email OTP
--     - Web Push Notification ฟรีไม่จำกัด (VAPID) + Telegram Webhook
-- ============================================================================

-- 18.1 เพิ่มคอลัมน์แบบ Additive (ไม่กระทบข้อมูลเดิม)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS wash_pass_id UUID REFERENCES public.wash_passes(id) ON DELETE SET NULL;

ALTER TABLE public.shop_staff
  ADD COLUMN IF NOT EXISTS auth_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS can_login BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.shop_settings
  ADD COLUMN IF NOT EXISTS web_push_public_key TEXT NOT NULL DEFAULT '';

ALTER TABLE public.shop_secrets
  ADD COLUMN IF NOT EXISTS vapid_public_key TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS vapid_private_key TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS vapid_subject TEXT NOT NULL DEFAULT 'mailto:admin@carcare.local';

-- 18.2 ฟังก์ชันตรวจสิทธิ์พนักงานหน้าร้าน (RBAC: owner vs staff)
CREATE OR REPLACE FUNCTION public.is_shop_staff()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (auth.jwt() ->> 'role') = 'authenticated'
    AND EXISTS (
      SELECT 1
      FROM public.shop_staff s
      WHERE s.is_active = true
        AND s.can_login = true
        AND lower(trim(s.auth_email)) <> ''
        AND lower(trim(s.auth_email)) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;

CREATE OR REPLACE FUNCTION public.is_shop_operator()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_shop_owner() OR public.is_shop_staff();
$$;

CREATE OR REPLACE FUNCTION public.get_admin_access_role()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_staff_name TEXT;
BEGIN
  IF public.is_shop_owner() THEN
    RETURN jsonb_build_object('role', 'owner', 'name', 'เจ้าของร้าน', 'email', v_email);
  END IF;

  SELECT s.name INTO v_staff_name
  FROM public.shop_staff s
  WHERE s.is_active = true
    AND s.can_login = true
    AND lower(trim(s.auth_email)) = v_email
  LIMIT 1;

  IF v_staff_name IS NOT NULL THEN
    RETURN jsonb_build_object('role', 'staff', 'name', v_staff_name, 'email', v_email);
  END IF;

  RETURN jsonb_build_object('role', 'none', 'name', '', 'email', v_email);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_access_role() TO anon, authenticated;

-- เปิดสิทธิ์ให้พนักงาน (staff) จัดการคิวหน้าร้าน ตัดแพ็กเกจเหมา และตัดสต็อกน้ำยาได้
-- แต่ตั้งค่าร้าน/ความลับร้าน/บริการ/ปิดยอด/ล็อกประวัติ ยังล็อกเฉพาะเจ้าของร้าน (is_shop_owner) เหมือนเดิม
DROP POLICY IF EXISTS "Allow owner read bookings" ON public.bookings;
CREATE POLICY "Allow owner read bookings"
  ON public.bookings FOR SELECT TO authenticated USING (public.is_shop_operator());

DROP POLICY IF EXISTS "Allow owner update bookings" ON public.bookings;
CREATE POLICY "Allow owner update bookings"
  ON public.bookings FOR UPDATE TO authenticated
  USING (public.is_shop_operator()) WITH CHECK (public.is_shop_operator());

DROP POLICY IF EXISTS "Allow staff read shop_staff" ON public.shop_staff;
CREATE POLICY "Allow staff read shop_staff"
  ON public.shop_staff FOR SELECT TO authenticated USING (public.is_shop_operator());

DROP POLICY IF EXISTS "Allow staff manage wash_passes" ON public.wash_passes;
CREATE POLICY "Allow staff manage wash_passes"
  ON public.wash_passes FOR ALL TO authenticated
  USING (public.is_shop_operator()) WITH CHECK (public.is_shop_operator());

DROP POLICY IF EXISTS "Allow staff manage inventory_items" ON public.inventory_items;
CREATE POLICY "Allow staff manage inventory_items"
  ON public.inventory_items FOR ALL TO authenticated
  USING (public.is_shop_operator()) WITH CHECK (public.is_shop_operator());

-- อนุญาตพนักงานอัปโหลดรูปตรวจสภาพรถ (inspections) เข้า Storage ได้
DROP POLICY IF EXISTS "Staff upload inspections to carcare-media" ON storage.objects;
CREATE POLICY "Staff upload inspections to carcare-media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'carcare-media'
    AND (storage.foldername(name))[1] = 'inspections'
    AND public.is_shop_operator()
  );

-- 18.3 ปรับ Trigger กันสแปมให้ยกเว้นพนักงานหน้าร้านที่รับคิว Walk-in ด้วย
CREATE OR REPLACE FUNCTION public.enforce_booking_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_phone TEXT := regexp_replace(coalesce(NEW.customer_phone, ''), '[^0-9]', '', 'g');
  v_active_same_day INTEGER := 0;
  v_recent_24h INTEGER := 0;
BEGIN
  IF public.is_shop_operator() THEN
    RETURN NEW;
  END IF;

  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้องอย่างน้อย 9-10 หลัก';
  END IF;

  SELECT COUNT(*) INTO v_active_same_day
  FROM public.bookings
  WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
    AND booking_date = NEW.booking_date
    AND status IN ('pending', 'washing');

  IF v_active_same_day >= 3 THEN
    RAISE EXCEPTION 'เบอร์โทรนี้มีคิวรอรับบริการในวันที่เลือกครบ 3 คิวแล้ว กรุณาติดต่อร้านหากต้องการจองเพิ่ม';
  END IF;

  SELECT COUNT(*) INTO v_recent_24h
  FROM public.bookings
  WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone
    AND created_at >= NOW() - INTERVAL '24 hours'
    AND status <> 'cancelled';

  IF v_recent_24h >= 6 THEN
    RAISE EXCEPTION 'มีการจองคิวจากเบอร์โทรนี้ถี่เกินไป กรุณารอสักครู่หรือโทรจองกับทางร้านโดยตรง';
  END IF;

  RETURN NEW;
END;
$$;

-- 18.4 Atomic Booking RPC: กันจองซ้ำ (Race Condition), คำนวณราคาฝั่ง DB, ตัดโค้ดส่วนลด/แพ็กเกจเหมาใน Transaction เดียว
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_booking_code TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_license_plate TEXT DEFAULT '',
  p_car_model TEXT DEFAULT '',
  p_car_type TEXT DEFAULT 'sedan',
  p_service_ids TEXT[] DEFAULT ARRAY[]::TEXT[],
  p_booking_date DATE DEFAULT CURRENT_DATE,
  p_time_slot TEXT DEFAULT '08:30',
  p_customer_note TEXT DEFAULT '',
  p_booking_source TEXT DEFAULT 'online',
  p_payment_method TEXT DEFAULT 'cash',
  p_payment_slip_data TEXT DEFAULT '',
  p_promo_code TEXT DEFAULT '',
  p_wash_pass_id UUID DEFAULT NULL,
  p_custom_price INTEGER DEFAULT NULL,
  p_bypass_lead_time BOOLEAN DEFAULT false
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_operator BOOLEAN := public.is_shop_operator();
  v_bypass BOOLEAN := (v_is_operator AND coalesce(p_bypass_lead_time, false));
  v_settings public.shop_settings;
  v_clean_phone TEXT := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g');
  v_clean_name TEXT := trim(coalesce(p_customer_name, ''));
  v_total_price INTEGER := 0;
  v_total_duration INTEGER := 0;
  v_service_names TEXT := '';
  v_first_service_id TEXT := NULL;
  v_discount INTEGER := 0;
  v_applied_promo TEXT := '';
  v_promo public.promo_codes;
  v_pass public.wash_passes;
  v_used_pass_id UUID := NULL;
  v_payment_method TEXT := CASE WHEN p_payment_method = 'promptpay' THEN 'promptpay' ELSE 'cash' END;
  v_payment_status TEXT := 'unpaid';
  v_paid_at TIMESTAMPTZ := NULL;
  v_weekday INTEGER;
  v_closed_reason TEXT;
  v_slot_interval INTEGER := 60;
  v_capacity INTEGER := 2;
  v_max_daily INTEGER := 0;
  v_daily_count INTEGER := 0;
  v_slot_start_min INTEGER;
  v_end_limit_min INTEGER;
  v_slots_needed INTEGER;
  v_check_min INTEGER;
  v_check_slot TEXT;
  v_occupied INTEGER;
  v_booking public.bookings;
  v_svc RECORD;
  v_svc_price INTEGER;
  v_bangkok_today DATE := (NOW() AT TIME ZONE 'Asia/Bangkok')::DATE;
  v_bangkok_now_min INTEGER := EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'Asia/Bangkok'))::INTEGER * 60
                             + EXTRACT(MINUTE FROM (NOW() AT TIME ZONE 'Asia/Bangkok'))::INTEGER;
BEGIN
  -- 1) ล็อกตามวันที่จองป้องกัน 2 คนกดจองช่องสุดท้ายพร้อมกัน (Advisory Transaction Lock)
  PERFORM pg_advisory_xact_lock(hashtext('lek_booking_date:' || p_booking_date::TEXT));

  IF length(v_clean_name) < 1 THEN
    RAISE EXCEPTION 'กรุณากรอกชื่อเล่นหรือชื่อสำหรับติดต่อ';
  END IF;
  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้องอย่างน้อย 9-10 หลัก';
  END IF;
  IF p_car_type NOT IN ('eco', 'sedan', 'suv', 'pickup_van', 'motorcycle') THEN
    RAISE EXCEPTION 'ประเภทรถไม่ถูกต้อง';
  END IF;
  IF array_length(p_service_ids, 1) IS NULL OR array_length(p_service_ids, 1) = 0 THEN
    RAISE EXCEPTION 'กรุณาเลือกอย่างน้อย 1 บริการ';
  END IF;

  SELECT * INTO v_settings FROM public.shop_settings WHERE id = 1 LIMIT 1;
  v_slot_interval := CASE
    WHEN coalesce(v_settings.slot_interval_minutes, 60) IN (30, 45, 60, 90, 120)
      THEN v_settings.slot_interval_minutes
    ELSE 60
  END;
  v_capacity := greatest(1, coalesce(v_settings.capacity_per_slot, 2));
  v_max_daily := greatest(0, coalesce(v_settings.max_bookings_per_day, 0));

  -- 2) ตรวจวันหยุดร้าน โควตาสูงสุดต่อวัน และเวลาจอง (ยกเว้นเจ้าของ/พนักงานกด Walk-in แบบ bypass)
  IF NOT v_bypass THEN
    IF p_booking_date < v_bangkok_today THEN
      RAISE EXCEPTION 'ไม่สามารถจองคิวย้อนหลังได้ กรุณาเลือกวันอื่น';
    END IF;

    IF v_max_daily > 0 THEN
      SELECT COUNT(*) INTO v_daily_count
      FROM public.bookings b
      WHERE b.booking_date = p_booking_date
        AND b.status <> 'cancelled';
      IF v_daily_count >= v_max_daily THEN
        RAISE EXCEPTION 'คิววันที่เลือกเต็มครบโควตาแล้ว (รับสูงสุด % คัน/วัน) กรุณาเลือกวันอื่น', v_max_daily;
      END IF;
    END IF;

    v_weekday := EXTRACT(DOW FROM p_booking_date)::INTEGER;
    IF v_settings.closed_weekdays IS NOT NULL
      AND jsonb_typeof(v_settings.closed_weekdays) = 'array'
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(v_settings.closed_weekdays) AS wd(val)
        WHERE wd.val ~ '^[0-9]+$' AND wd.val::INTEGER = v_weekday
      ) THEN
      RAISE EXCEPTION 'วันที่เลือกเป็นวันหยุดประจำสัปดาห์ของร้าน กรุณาเลือกวันอื่น';
    END IF;

    SELECT reason INTO v_closed_reason
    FROM public.closed_dates
    WHERE closed_date = p_booking_date
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'วันที่เลือกปิดให้บริการ (%) กรุณาเลือกวันอื่น', coalesce(nullif(v_closed_reason, ''), 'วันหยุดร้าน');
    END IF;

    v_slot_start_min := split_part(p_time_slot, ':', 1)::INTEGER * 60 + split_part(p_time_slot, ':', 2)::INTEGER;
    IF p_booking_date = v_bangkok_today AND v_slot_start_min <= (v_bangkok_now_min + 10) THEN
      RAISE EXCEPTION 'ช่วงเวลานี้เลยกำหนดเวลาจองแล้ว กรุณาเลือกเวลาถัดไป';
    END IF;
  END IF;

  -- 3) คำนวณราคาและระยะเวลาจากตาราง public.services ฝั่ง Server จริง (ป้องกันแก้ราคาฝั่ง Browser)
  FOR v_svc IN
    SELECT s.*
    FROM public.services s
    WHERE s.id = ANY(p_service_ids)
      AND (s.is_active = true OR v_is_operator)
    ORDER BY s.sort_order ASC
  LOOP
    IF NOT v_bypass
      AND v_svc.allowed_car_types IS NOT NULL
      AND jsonb_typeof(v_svc.allowed_car_types) = 'array'
      AND jsonb_array_length(v_svc.allowed_car_types) > 0
      AND NOT (v_svc.allowed_car_types ? p_car_type) THEN
      RAISE EXCEPTION 'บริการ "%" ไม่เปิดให้บริการสำหรับประเภทรถที่เลือก', v_svc.name;
    END IF;
    IF v_first_service_id IS NULL THEN
      v_first_service_id := v_svc.id;
    END IF;
    v_svc_price := CASE p_car_type
      WHEN 'eco' THEN v_svc.price_eco
      WHEN 'sedan' THEN v_svc.price_sedan
      WHEN 'suv' THEN v_svc.price_suv
      WHEN 'motorcycle' THEN coalesce(v_svc.price_motorcycle, 80)
      ELSE v_svc.price_pickup_van
    END;
    v_total_price := v_total_price + greatest(0, coalesce(v_svc_price, 0));
    v_total_duration := v_total_duration + greatest(15, coalesce(v_svc.duration_minutes, 60));
    v_service_names := CASE WHEN v_service_names = '' THEN v_svc.name ELSE v_service_names || ' + ' || v_svc.name END;
  END LOOP;

  IF v_first_service_id IS NULL THEN
    RAISE EXCEPTION 'ไม่พบแพ็กเกจบริการที่เลือก หรือบริการถูกปิดชั่วคราว';
  END IF;

  -- อนุญาต custom price เฉพาะเจ้าของ/พนักงาน
  IF v_is_operator AND p_custom_price IS NOT NULL AND p_custom_price >= 0 THEN
    v_total_price := p_custom_price;
  END IF;

  -- 4) ตรวจความจุของช่องจอดจริงในทุกช่วงเวลาที่บริการครอบคลุม (ป้องกันจองชนกัน)
  IF NOT v_bypass THEN
    v_slot_start_min := split_part(p_time_slot, ':', 1)::INTEGER * 60 + split_part(p_time_slot, ':', 2)::INTEGER;
    v_end_limit_min := split_part(coalesce(v_settings.slot_end_time, '16:30'), ':', 1)::INTEGER * 60
                     + split_part(coalesce(v_settings.slot_end_time, '16:30'), ':', 2)::INTEGER;
    v_slots_needed := greatest(1, ceil(v_total_duration::NUMERIC / v_slot_interval)::INTEGER);

    FOR i IN 0..(v_slots_needed - 1) LOOP
      v_check_min := v_slot_start_min + (i * v_slot_interval);
      IF v_check_min > v_end_limit_min THEN
        RAISE EXCEPTION 'เวลาบริการต่อเนื่องเกินเวลาปิดรับคิว กรุณาเลือกรอบเวลาที่เร็วขึ้น';
      END IF;
      v_check_slot := lpad((v_check_min / 60)::TEXT, 2, '0') || ':' || lpad((v_check_min % 60)::TEXT, 2, '0');

      SELECT COUNT(*) INTO v_occupied
      FROM public.bookings b
      WHERE b.booking_date = p_booking_date
        AND b.status <> 'cancelled'
        AND (
          (split_part(b.time_slot, ':', 1)::INTEGER * 60 + split_part(b.time_slot, ':', 2)::INTEGER) <= v_check_min
          AND (
            split_part(b.time_slot, ':', 1)::INTEGER * 60 + split_part(b.time_slot, ':', 2)::INTEGER
            + greatest(1, ceil(greatest(15, coalesce(b.duration_minutes, v_slot_interval))::NUMERIC / v_slot_interval)::INTEGER) * v_slot_interval
          ) > v_check_min
        );

      IF v_occupied >= v_capacity THEN
        RAISE EXCEPTION 'ช่วงเวลา % น. เต็มแล้ว กรุณาเลือกช่วงเวลาอื่น', v_check_slot;
      END IF;
    END LOOP;
  END IF;

  -- 5) ใช้สิทธิ์แพ็กเกจเหมาล้างรถ (Wash Pass) หรือ โค้ดส่วนลด (Promo Code) แบบ Atomic
  IF p_wash_pass_id IS NOT NULL THEN
    SELECT * INTO v_pass
    FROM public.wash_passes
    WHERE id = p_wash_pass_id
      AND is_active = true
      AND (v_is_operator OR regexp_replace(customer_phone, '[^0-9]', '', 'g') = v_clean_phone)
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ไม่พบแพ็กเกจเหมาล้างรถที่ใช้งานได้สำหรับเบอร์โทรนี้';
    END IF;
    IF v_pass.expires_at IS NOT NULL AND v_pass.expires_at < v_bangkok_today THEN
      RAISE EXCEPTION 'แพ็กเกจเหมาล้างรถนี้หมดอายุแล้ว';
    END IF;
    IF v_pass.used_credits >= v_pass.total_credits THEN
      RAISE EXCEPTION 'สิทธิ์ในแพ็กเกจเหมาล้างรถนี้ใช้ครบแล้ว';
    END IF;

    UPDATE public.wash_passes
    SET used_credits = used_credits + 1
    WHERE id = v_pass.id;

    v_used_pass_id := v_pass.id;
    v_applied_promo := 'WASH-PASS';
    v_discount := v_total_price;
    v_total_price := 0;
    v_payment_method := 'cash';
    v_payment_status := 'paid';
    v_paid_at := NOW();
  ELSIF trim(coalesce(p_promo_code, '')) <> '' AND NOT (v_is_operator AND p_custom_price IS NOT NULL) THEN
    SELECT * INTO v_promo
    FROM public.promo_codes
    WHERE upper(code) = upper(trim(p_promo_code))
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ไม่พบโค้ดส่วนลดนี้หรือโค้ดถูกปิดใช้งานแล้ว';
    END IF;
    IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at < v_bangkok_today THEN
      RAISE EXCEPTION 'โค้ดส่วนลดนี้หมดอายุแล้ว';
    END IF;
    IF v_promo.max_uses IS NOT NULL AND v_promo.used_count >= v_promo.max_uses THEN
      RAISE EXCEPTION 'โค้ดส่วนลดนี้ถูกใช้ครบจำนวนสิทธิ์แล้ว';
    END IF;
    IF v_total_price < coalesce(v_promo.min_spend, 0) THEN
      RAISE EXCEPTION 'ยอดบริการขั้นต่ำสำหรับโค้ดนี้คือ ฿%', v_promo.min_spend;
    END IF;

    IF v_promo.discount_type = 'percent' THEN
      v_discount := least(v_total_price, round(v_total_price * (v_promo.discount_value::NUMERIC / 100))::INTEGER);
    ELSE
      v_discount := least(v_total_price, v_promo.discount_value);
    END IF;

    v_applied_promo := v_promo.code;
    v_total_price := greatest(0, v_total_price - v_discount);

    UPDATE public.promo_codes
    SET used_count = used_count + 1
    WHERE id = v_promo.id;
  END IF;

  IF v_used_pass_id IS NULL THEN
    IF v_payment_method = 'promptpay' AND trim(coalesce(p_payment_slip_data, '')) <> '' THEN
      v_payment_status := 'slip_uploaded';
    ELSE
      v_payment_status := 'unpaid';
    END IF;
  END IF;

  -- 6) บันทึกคิวลง public.bookings
  INSERT INTO public.bookings (
    booking_code,
    customer_name,
    customer_phone,
    license_plate,
    car_model,
    car_type,
    service_id,
    service_ids,
    service_name,
    total_price,
    duration_minutes,
    booking_date,
    time_slot,
    customer_note,
    booking_source,
    payment_method,
    payment_status,
    payment_slip_data,
    paid_at,
    promo_code,
    discount_amount,
    wash_pass_id,
    assigned_staff,
    status
  )
  VALUES (
    upper(trim(p_booking_code)),
    v_clean_name,
    v_clean_phone,
    trim(coalesce(p_license_plate, '')),
    trim(coalesce(p_car_model, '')),
    p_car_type,
    v_first_service_id,
    to_jsonb(p_service_ids),
    v_service_names,
    v_total_price,
    v_total_duration,
    p_booking_date,
    p_time_slot,
    trim(coalesce(p_customer_note, '')),
    CASE WHEN v_is_operator AND p_booking_source = 'walkin' THEN 'walkin' ELSE 'online' END,
    v_payment_method,
    v_payment_status,
    trim(coalesce(p_payment_slip_data, '')),
    v_paid_at,
    v_applied_promo,
    v_discount,
    v_used_pass_id,
    '',
    'pending'
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_booking_atomic(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, INTEGER, BOOLEAN
) TO anon, authenticated;

-- 18.5 รีเซ็ตรหัสผ่านลูกค้าสมาชิกผ่าน Email OTP ที่ยืนยันกับ Supabase Auth แล้ว (ฟรี 100%)
CREATE OR REPLACE FUNCTION public.member_reset_password_by_email(
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_row public.member_accounts;
  v_clean_phone TEXT;
  v_new_hash TEXT;
BEGIN
  IF v_email = '' OR (auth.jwt() ->> 'role') <> 'authenticated' THEN
    RAISE EXCEPTION 'กรุณายืนยันรหัส OTP ทางอีเมลก่อนตั้งรหัสผ่านใหม่';
  END IF;

  IF length(trim(coalesce(p_new_password, ''))) < 4 THEN
    RAISE EXCEPTION 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร';
  END IF;

  SELECT * INTO v_row
  FROM public.member_accounts
  WHERE lower(email) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบบัญชีสมาชิกที่ใช้อีเมลนี้';
  END IF;

  v_clean_phone := regexp_replace(v_row.phone, '[^0-9]', '', 'g');
  v_new_hash := encode(
    digest('lekcarcare-v1:' || v_clean_phone || ':' || trim(p_new_password), 'sha256'),
    'hex'
  );

  UPDATE public.member_accounts
  SET password_hash = v_new_hash,
      email_verified = true
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'full_name', v_row.full_name,
    'phone', v_row.phone,
    'email', v_row.email,
    'email_verified', v_row.email_verified,
    'avatar_color', v_row.avatar_color,
    'created_at', v_row.created_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.member_reset_password_by_email(TEXT) TO authenticated;

-- 18.6 ตารางเก็บ Web Push Subscriptions (ฟรีไม่จำกัดข้อความผ่าน PWA + VAPID)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner', 'staff')),
  customer_phone TEXT NOT NULL DEFAULT '',
  booking_code TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_phone ON public.push_subscriptions (customer_phone);
CREATE INDEX IF NOT EXISTS idx_push_subs_role ON public.push_subscriptions (role) WHERE is_active = true;

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner read push_subscriptions" ON public.push_subscriptions;
CREATE POLICY "Allow owner read push_subscriptions"
  ON public.push_subscriptions FOR SELECT TO authenticated
  USING (public.is_shop_owner());

CREATE OR REPLACE FUNCTION public.register_push_subscription(
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_role TEXT DEFAULT 'customer',
  p_customer_phone TEXT DEFAULT '',
  p_booking_code TEXT DEFAULT '',
  p_user_agent TEXT DEFAULT ''
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := 'customer';
  v_clean_phone TEXT := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF trim(coalesce(p_endpoint, '')) = '' OR trim(coalesce(p_p256dh, '')) = '' OR trim(coalesce(p_auth, '')) = '' THEN
    RETURN false;
  END IF;

  IF p_role IN ('owner', 'staff') AND public.is_shop_operator() THEN
    v_role := CASE WHEN public.is_shop_owner() THEN 'owner' ELSE 'staff' END;
  ELSE
    v_role := 'customer';
  END IF;

  INSERT INTO public.push_subscriptions (
    endpoint, p256dh, auth, role, customer_phone, booking_code, user_agent, is_active
  )
  VALUES (
    trim(p_endpoint),
    trim(p_p256dh),
    trim(p_auth),
    v_role,
    v_clean_phone,
    upper(trim(coalesce(p_booking_code, ''))),
    left(trim(coalesce(p_user_agent, '')), 240),
    true
  )
  ON CONFLICT (endpoint) DO UPDATE SET
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    role = EXCLUDED.role,
    customer_phone = CASE WHEN EXCLUDED.customer_phone <> '' THEN EXCLUDED.customer_phone ELSE public.push_subscriptions.customer_phone END,
    booking_code = CASE WHEN EXCLUDED.booking_code <> '' THEN EXCLUDED.booking_code ELSE public.push_subscriptions.booking_code END,
    user_agent = EXCLUDED.user_agent,
    is_active = true,
    updated_at = NOW();

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_push_subscription(p_endpoint TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.push_subscriptions
  SET is_active = false, updated_at = NOW()
  WHERE endpoint = trim(coalesce(p_endpoint, ''));
  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_push_subscription(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_push_subscription(TEXT) TO anon, authenticated;


-- ============================================================================
-- 19) รองรับ "รถมอเตอร์ไซค์ / บิ๊กไบค์" (motorcycle) — Non-Destructive ไม่ลบข้อมูลเก่า
-- ============================================================================
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS price_motorcycle INTEGER NOT NULL DEFAULT 80 CHECK (price_motorcycle >= 0);

DO $$
DECLARE
  r RECORD;
BEGIN
  -- อัปเดต CHECK constraint ของ public.bookings.car_type ให้รองรับ 'motorcycle'
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.bookings'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%car_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_car_type_check
    CHECK (car_type IN ('eco', 'sedan', 'suv', 'pickup_van', 'motorcycle'));

  -- อัปเดต CHECK constraint ของ public.member_vehicles.car_type ให้รองรับ 'motorcycle'
  IF to_regclass('public.member_vehicles') IS NOT NULL THEN
    FOR r IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.member_vehicles'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%car_type%'
    LOOP
      EXECUTE format('ALTER TABLE public.member_vehicles DROP CONSTRAINT IF EXISTS %I', r.conname);
    END LOOP;

    ALTER TABLE public.member_vehicles
      ADD CONSTRAINT member_vehicles_car_type_check
      CHECK (car_type IN ('eco', 'sedan', 'suv', 'pickup_van', 'motorcycle'));
  END IF;
END;
$$;


-- ============================================================================
-- 20) เปิด/ปิดบริการแยกตามประเภทรถ (allowed_car_types) — Non-Destructive ไม่ลบข้อมูลเก่า
-- ============================================================================
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS allowed_car_types JSONB NOT NULL
  DEFAULT '["motorcycle","eco","sedan","suv","pickup_van"]'::jsonb;


-- ============================================================================
-- 21) รองรับรอบเวลา 30/45/60/90/120 นาที + จำกัดคิวสูงสุดต่อวัน (max_bookings_per_day)
--     Non-Destructive ไม่ลบข้อมูลเก่า
-- ============================================================================
ALTER TABLE public.shop_settings
  ADD COLUMN IF NOT EXISTS max_bookings_per_day INTEGER NOT NULL DEFAULT 0
  CHECK (max_bookings_per_day >= 0 AND max_bookings_per_day <= 100);

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.shop_settings'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%slot_interval_minutes%'
  LOOP
    EXECUTE format('ALTER TABLE public.shop_settings DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.shop_settings
    ADD CONSTRAINT shop_settings_slot_interval_check
    CHECK (slot_interval_minutes IN (30, 45, 60, 90, 120));
END;
$$;

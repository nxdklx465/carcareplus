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
  ADD COLUMN IF NOT EXISTS loyalty_redeemed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS assigned_staff TEXT NOT NULL DEFAULT '';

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

-- Bookings (ลูกค้าจองใหม่/ดูคิว/ยกเลิกคิวรอของตัวเองได้ แต่แก้สถานะ/ช่องบริการ/โน้ตร้านได้เฉพาะเจ้าของร้าน)
DROP POLICY IF EXISTS "Allow app read bookings" ON public.bookings;
CREATE POLICY "Allow app read bookings"
  ON public.bookings FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert bookings" ON public.bookings;
CREATE POLICY "Allow app insert bookings"
  ON public.bookings FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow app update bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow owner update bookings" ON public.bookings;
DROP POLICY IF EXISTS "Allow customer cancel pending bookings" ON public.bookings;
CREATE POLICY "Allow owner update bookings"
  ON public.bookings FOR UPDATE TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

CREATE POLICY "Allow customer cancel pending bookings"
  ON public.bookings FOR UPDATE TO anon, authenticated
  USING (status = 'pending') WITH CHECK (status = 'cancelled');

DROP POLICY IF EXISTS "Allow customer submit payment slip" ON public.bookings;
CREATE POLICY "Allow customer submit payment slip"
  ON public.bookings FOR UPDATE TO anon, authenticated
  USING (status IN ('pending', 'washing') AND payment_status IN ('unpaid', 'rejected'))
  WITH CHECK (payment_method = 'promptpay' AND payment_status = 'slip_uploaded');

DROP POLICY IF EXISTS "Allow customer reschedule pending bookings" ON public.bookings;
CREATE POLICY "Allow customer reschedule pending bookings"
  ON public.bookings FOR UPDATE TO anon, authenticated
  USING (status = 'pending')
  WITH CHECK (status = 'pending');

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

-- ข้อมูลตัวอย่างรายการจองของวันนี้ (อิงเวลาประเทศไทย) เพื่อทดสอบหน้า /status และ /admin
INSERT INTO public.bookings (
  booking_code, customer_name, customer_phone, license_plate,
  car_type, service_id, service_ids, service_name, total_price, duration_minutes,
  booking_date, time_slot, status
)
VALUES
  (
    'CC-DEMO-001', 'คุณต้น', '0812345678', 'กข 1234 นครปฐม',
    'sedan', 'wash-wax', '["wash-wax"]'::jsonb, 'ล้างสี - ดูดฝุ่น + เคลือบสี', 420, 60,
    (NOW() AT TIME ZONE 'Asia/Bangkok')::date, '09:30', 'completed'
  ),
  (
    'CC-DEMO-002', 'คุณเมย์', '0898765432', 'ขค 5678 นครปฐม',
    'suv', 'full-detailing', '["full-detailing"]'::jsonb, 'แพ็กเกจดูแลครบวงจร', 1050, 120,
    (NOW() AT TIME ZONE 'Asia/Bangkok')::date, '10:30', 'washing'
  ),
  (
    'CC-DEMO-003', 'คุณบอย', '0812345678', '1กง 9900',
    'eco', 'acc-headlight-polish', '["acc-headlight-polish"]'::jsonb, 'ขัดโคมไฟหน้า + เคลือบใส', 500, 60,
    (NOW() AT TIME ZONE 'Asia/Bangkok')::date, '13:30', 'pending'
  )
ON CONFLICT (booking_code) DO NOTHING;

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

DROP POLICY IF EXISTS "Allow app read member_accounts" ON public.member_accounts;
CREATE POLICY "Allow app read member_accounts"
  ON public.member_accounts FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert member_accounts" ON public.member_accounts;
CREATE POLICY "Allow app insert member_accounts"
  ON public.member_accounts FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow app update member_accounts" ON public.member_accounts;
CREATE POLICY "Allow app update member_accounts"
  ON public.member_accounts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow owner delete member_accounts" ON public.member_accounts;
CREATE POLICY "Allow owner delete member_accounts"
  ON public.member_accounts FOR DELETE TO authenticated USING (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app read member_vehicles" ON public.member_vehicles;
CREATE POLICY "Allow app read member_vehicles"
  ON public.member_vehicles FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert member_vehicles" ON public.member_vehicles;
CREATE POLICY "Allow app insert member_vehicles"
  ON public.member_vehicles FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow app update member_vehicles" ON public.member_vehicles;
CREATE POLICY "Allow app update member_vehicles"
  ON public.member_vehicles FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow app delete member_vehicles" ON public.member_vehicles;
CREATE POLICY "Allow app delete member_vehicles"
  ON public.member_vehicles FOR DELETE TO anon, authenticated USING (true);

-- บัญชีสมาชิกตัวอย่างสำหรับทดสอบเข้าสู่ระบบ (เบอร์: 0812345678 / รหัสผ่าน: 123456)
INSERT INTO public.member_accounts (full_name, phone, email, password_hash, avatar_color)
VALUES (
  'คุณต้น (สมาชิกตัวอย่าง)',
  '0812345678',
  'demo@lekcarcare.local',
  '2a4d32d613178eb387b59e3f0ca4db4311181a6efac3c46a72d38eaf18d093f7',
  '#1D4ED8'
)
ON CONFLICT (phone) DO NOTHING;

INSERT INTO public.member_vehicles (member_id, label, car_type, car_model, license_plate, is_default)
SELECT m.id, 'รถคันหลัก', 'sedan', 'Honda Civic สีขาว', 'กข 1234 นครปฐม', true
FROM public.member_accounts m
WHERE m.phone = '0812345678'
  AND NOT EXISTS (SELECT 1 FROM public.member_vehicles v WHERE v.member_id = m.id);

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
-- 9) ตารางโค้ดส่วนลด / คูปองโปรโมชั่น (promo_codes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_spend INTEGER NOT NULL DEFAULT 0 CHECK (min_spend >= 0),
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read promo_codes" ON public.promo_codes;
CREATE POLICY "Allow public read promo_codes"
  ON public.promo_codes FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow owner insert promo_codes" ON public.promo_codes;
CREATE POLICY "Allow owner insert promo_codes"
  ON public.promo_codes FOR INSERT TO authenticated WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow owner update promo_codes" ON public.promo_codes;
CREATE POLICY "Allow owner update promo_codes"
  ON public.promo_codes FOR UPDATE TO authenticated USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

DROP POLICY IF EXISTS "Allow app increment promo_codes" ON public.promo_codes;
CREATE POLICY "Allow app increment promo_codes"
  ON public.promo_codes FOR UPDATE TO anon, authenticated USING (is_active = true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow owner delete promo_codes" ON public.promo_codes;
CREATE POLICY "Allow owner delete promo_codes"
  ON public.promo_codes FOR DELETE TO authenticated USING (public.is_shop_owner());

-- ตัวอย่างโค้ดโปรโมชั่นเริ่มต้น (ปิดไว้ก่อน เจ้าของร้านเปิดใช้งานได้ใน /admin)
INSERT INTO public.promo_codes (code, description, discount_type, discount_value, min_spend, is_active)
VALUES ('WELCOME50', 'ส่วนลดต้อนรับลูกค้าใหม่ 50 บาท (ขั้นต่ำ 250 บาท)', 'fixed', 50, 250, false)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 10) ตารางบันทึกการใช้สิทธิ์ล้างฟรีจากบัตรสะสมแต้ม (loyalty_redemptions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT NOT NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  booking_code TEXT NOT NULL DEFAULT '',
  redeemed_by TEXT NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_phone ON public.loyalty_redemptions (phone);

ALTER TABLE public.loyalty_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow public read loyalty_redemptions"
  ON public.loyalty_redemptions FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow app insert loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow app insert loyalty_redemptions"
  ON public.loyalty_redemptions FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow owner delete loyalty_redemptions" ON public.loyalty_redemptions;
CREATE POLICY "Allow owner delete loyalty_redemptions"
  ON public.loyalty_redemptions FOR DELETE TO authenticated USING (public.is_shop_owner());

-- ============================================================================
-- 11) ตารางบันทึกรายจ่ายร้าน เพื่อคำนวณกำไรสุทธิ (shop_expenses)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.shop_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Bangkok')::date,
  category TEXT NOT NULL DEFAULT 'ค่าน้ำยา/อุปกรณ์',
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_by TEXT NOT NULL DEFAULT 'เจ้าของร้าน',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shop_expenses_date ON public.shop_expenses (expense_date DESC);

ALTER TABLE public.shop_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow owner manage shop_expenses" ON public.shop_expenses;
CREATE POLICY "Allow owner manage shop_expenses"
  ON public.shop_expenses FOR ALL TO authenticated
  USING (public.is_shop_owner()) WITH CHECK (public.is_shop_owner());

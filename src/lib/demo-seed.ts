import type {
  Booking,
  ClosedDate,
  GalleryItem,
  ServicePackage,
  ShopSettings,
  StoreAnnouncement,
} from '@/types/booking';
import { getTodayBangkok } from './date-utils';
import { DEFAULT_ANNOUNCEMENT, DEFAULT_SHOP_SETTINGS } from './shop-info';

export interface DemoStoreState {
  services: ServicePackage[];
  shop_settings: ShopSettings;
  announcement: StoreAnnouncement;
  closed_dates: ClosedDate[];
  gallery_items: GalleryItem[];
  bookings: Booking[];
}

export const INITIAL_SERVICES: ServicePackage[] = [
  {
    id: 'wash-vacuum',
    category: 'carcare',
    name: 'ล้างสี - ดูดฝุ่น',
    description:
      'ล้างทำความสะอาดภายนอกด้วยโฟมถนอมสีรถ พร้อมดูดฝุ่นและเช็ดเบาะคอนโซลภายใน',
    duration_minutes: 45,
    features: [
      'ล้างโฟม pH Balance ไม่กัดสี',
      'เช็ดแห้งด้วยผ้าไมโครไฟเบอร์',
      'ดูดฝุ่นพรมและช่องเก็บของ',
      'ทายางดำเงางาม',
    ],
    price_eco: 180,
    price_sedan: 220,
    price_suv: 260,
    price_pickup_van: 300,
    is_active: true,
    sort_order: 1,
  },
  {
    id: 'wash-wax',
    category: 'carcare',
    name: 'ล้างสี - ดูดฝุ่น + เคลือบสี',
    description:
      'ล้างดูดฝุ่นครบชุด พร้อมลงแวกซ์เคลือบสีช่วยเพิ่มความเงาฉ่ำและลดการเกาะตัวของฝุ่น',
    duration_minutes: 60,
    features: [
      'รวมล้างสี - ดูดฝุ่นมาตรฐาน',
      'เคลือบสี Liquid Wax เกรดพรีเมียม',
      'เช็ดกระจกใสไร้คราบน้ำ',
      'บำรุงคอนโซลและพลาสติกภายใน',
    ],
    price_eco: 350,
    price_sedan: 420,
    price_suv: 490,
    price_pickup_van: 550,
    is_active: true,
    sort_order: 2,
  },
  {
    id: 'engine-bay',
    category: 'carcare',
    name: 'ล้างห้องเครื่อง',
    description:
      'ขจัดคราบน้ำมันและฝุ่นสะสมในห้องเครื่องอย่างปลอดภัย พร้อมเคลือบปกป้องสายไฟและท่อยาง',
    duration_minutes: 45,
    features: [
      'คลุมจุดสำคัญและกล่องไฟก่อนล้าง',
      'น้ำยาขจัดคราบน้ำมันเฉพาะทาง',
      'เป่าแห้งสนิททุกจุด',
      'เคลือบเงาพลาสติกและท่อยางห้องเครื่อง',
    ],
    price_eco: 300,
    price_sedan: 350,
    price_suv: 400,
    price_pickup_van: 450,
    is_active: true,
    sort_order: 3,
  },
  {
    id: 'interior-deep-clean',
    category: 'carcare',
    name: 'ซักเบาะพรม - ฟอกภายใน',
    description:
      'ฟื้นฟูห้องโดยสารล้ำลึก ขจัดคราบฝังแน่น กลิ่นอับ และฆ่าเชื้อแบคทีเรียด้วยเครื่องสกัดร้อน',
    duration_minutes: 150,
    features: [
      'ซักเบาะผ้า / ทำความสะอาดและบำรุงเบาะหนัง',
      'ฟอกพรมพื้นและแผงประตู',
      'ทำความสะอาดเพดานและช่องแอร์',
      'อบโอโซนฆ่าเชื้อและดับกลิ่นอับ',
    ],
    price_eco: 1200,
    price_sedan: 1400,
    price_suv: 1650,
    price_pickup_van: 1900,
    is_active: true,
    sort_order: 4,
  },
  {
    id: 'full-detailing',
    category: 'carcare',
    name: 'แพ็กเกจดูแลครบวงจร',
    description:
      'รวมล้างสี ดูดฝุ่น เคลือบสี และล้างห้องเครื่องในครั้งเดียว คุ้มค่าและดูแลรถได้ครบทุกจุด',
    duration_minutes: 120,
    features: [
      'ล้างสี - ดูดฝุ่นเต็มรูปแบบ',
      'เคลือบสีเงาฉ่ำปกป้องผิวสีรถ',
      'ล้างทำความสะอาดห้องเครื่องพร้อมเคลือบ',
      'อบโอโซนฆ่าเชื้อภายในห้องโดยสาร',
    ],
    price_eco: 790,
    price_sedan: 890,
    price_suv: 1050,
    price_pickup_van: 1190,
    is_active: true,
    sort_order: 5,
  },
  {
    id: 'acc-headlight-polish',
    category: 'accessories',
    name: 'ขัดโคมไฟหน้า + เคลือบใส',
    description:
      'แก้ไขปัญหาโคมไฟหน้าเหลือง ขุ่นมัว ให้กลับมาใสสว่าง เพิ่มทัศนวิสัยในการขับขี่เวลากลางคืน',
    duration_minutes: 60,
    features: [
      'ขัดลอกคราบเหลืองและความหมองคล้ำทั้ง 2 ข้าง',
      'ขัดเงาไล่ความละเอียดหลายขั้นตอน',
      'เคลือบน้ำยาป้องกันรังสี UV ลดการกลับมาเหลือง',
      'ตรวจเช็กความสว่างหลังทำเสร็จ',
    ],
    price_eco: 500,
    price_sedan: 550,
    price_suv: 600,
    price_pickup_van: 650,
    is_active: true,
    sort_order: 6,
  },
  {
    id: 'acc-install-check',
    category: 'accessories',
    name: 'ติดตั้ง / ตรวจเช็กอุปกรณ์ประดับยนต์',
    description:
      'จองคิวเข้าติดตั้งหรือตรวจเช็กอุปกรณ์ประดับยนต์ (ค่าบริการเริ่มต้น ตรวจเช็กและประเมินราคาหน้างาน)',
    duration_minutes: 60,
    features: [
      'ติดตั้งกล้องหน้ารถ-หลังรถ และเดินเก็บสายไฟเรียบร้อย',
      'เปลี่ยนหลอดไฟหน้า LED / ไฟตัดหมอก / แตรรถ',
      'ติดตั้งใบปัดน้ำฝน กันสาด พรมปูพื้น และอุปกรณ์เสริม',
      'ตรวจเช็กไฟสัญญาณและระบบอุปกรณ์ประดับยนต์',
    ],
    price_eco: 300,
    price_sedan: 300,
    price_suv: 350,
    price_pickup_van: 350,
    is_active: true,
    sort_order: 7,
  },
  {
    id: 'acc-glass-coating',
    category: 'accessories',
    name: 'ขจัดคราบน้ำกระจก + เคลือบกระจกกันน้ำ',
    description:
      'ขจัดคราบหินปูนและคราบน้ำฝังแน่นบนกระจกรถ พร้อมเคลือบสารไล่น้ำเพื่อทัศนวิสัยคมชัดขณะฝนตก',
    duration_minutes: 45,
    features: [
      'ขจัดคราบน้ำ คราบหินปูน และฟิล์มน้ำมันบนกระจก',
      'เคลือบกระจกกันน้ำเกาะ (Water Repellent) รอบคัน',
      'เช็ดทำความสะอาดใบปัดน้ำฝน',
      'ช่วยลดคราบฝุ่นและเพิ่มความปลอดภัยเวลาฝนตก',
    ],
    price_eco: 350,
    price_sedan: 400,
    price_suv: 450,
    price_pickup_van: 500,
    is_active: true,
    sort_order: 8,
  },
];

export function createInitialDemoState(): DemoStoreState {
  const today = getTodayBangkok();
  const nowIso = new Date().toISOString();

  return {
    services: INITIAL_SERVICES,
    shop_settings: {
      ...DEFAULT_SHOP_SETTINGS,
      telegram_enabled: false,
      telegram_bot_token: '',
      telegram_chat_id: '',
      admin_pin: null,
      updated_at: nowIso,
    },
    announcement: {
      ...DEFAULT_ANNOUNCEMENT,
      updated_at: nowIso,
    },
    closed_dates: [],
    gallery_items: [],
    bookings: [
      {
        id: 'demo-booking-1',
        booking_code: 'CC-DEMO-001',
        customer_name: 'คุณต้น',
        customer_phone: '0812345678',
        license_plate: 'กข 1234 นครปฐม',
        car_type: 'sedan',
        service_id: 'wash-wax',
        service_name: 'ล้างสี - ดูดฝุ่น + เคลือบสี',
        total_price: 420,
        duration_minutes: 60,
        booking_date: today,
        time_slot: '09:30',
        status: 'completed',
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'demo-booking-2',
        booking_code: 'CC-DEMO-002',
        customer_name: 'คุณเมย์',
        customer_phone: '0898765432',
        license_plate: 'ขค 5678 นครปฐม',
        car_type: 'suv',
        service_id: 'full-detailing',
        service_name: 'แพ็กเกจดูแลครบวงจร',
        total_price: 1050,
        duration_minutes: 120,
        booking_date: today,
        time_slot: '10:30',
        status: 'washing',
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'demo-booking-3',
        booking_code: 'CC-DEMO-003',
        customer_name: 'คุณบอย',
        customer_phone: '0812345678',
        license_plate: '1กง 9900',
        car_type: 'eco',
        service_id: 'acc-headlight-polish',
        service_name: 'ขัดโคมไฟหน้า + เคลือบใส',
        total_price: 500,
        duration_minutes: 60,
        booking_date: today,
        time_slot: '13:30',
        status: 'pending',
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
  };
}

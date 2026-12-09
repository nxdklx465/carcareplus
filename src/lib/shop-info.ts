import type { PublicShopSettings, StoreAnnouncement } from '@/types/booking';

export const SHOP_INFO = {
  name: 'ร้านเล็กคาร์แคร์และประดับยนต์',
  shortName: 'ร้านเล็กคาร์แคร์',
  tagline: 'คาร์แคร์และประดับยนต์ ครบวงจร • นครปฐม',
  address: '424 หมู่ 6 ต.สามควายเผือก อ.เมืองนครปฐม จ.นครปฐม 73000',
  phoneDisplay: '088-187-6998',
  phoneRaw: '0881876998',
  phoneHref: 'tel:0881876998',
  mapsUrl: 'https://maps.app.goo.gl/G9kRnF6ApuxXJ2as8',
  facebookPageUrl: 'https://www.facebook.com/profile.php?id=100063776431746',
  messengerUrl: 'https://www.facebook.com/profile.php?id=100063776431746',
  hoursRegular: '07:00 – 17:00 น.',
  hoursFull: 'เปิดบริการ 07:00 – 17:00 น. (หยุดทุกวันจันทร์)',
  bookingHoursLabel: 'รับจองคิว 07:30 – 16:30 น.',
} as const;

export const DEFAULT_SHOP_SETTINGS: PublicShopSettings = {
  id: 1,
  shop_name: SHOP_INFO.name,
  shop_address: SHOP_INFO.address,
  shop_phone: SHOP_INFO.phoneDisplay,
  google_maps_url: SHOP_INFO.mapsUrl,
  business_hours_text: SHOP_INFO.hoursFull,
  open_time: '07:00',
  close_time: '17:00',
  slot_start_time: '07:30',
  slot_end_time: '16:30',
  slot_interval_minutes: 60,
  capacity_per_slot: 2,
  max_bookings_per_day: 0,
  closed_weekdays: [1], // ปิดทุกวันจันทร์
  loyalty_enabled: false,
  loyalty_target: 10,
  promptpay_enabled: true,
  promptpay_id: SHOP_INFO.phoneRaw,
  promptpay_name: SHOP_INFO.name,
};

export const DEFAULT_ANNOUNCEMENT: StoreAnnouncement = {
  id: 1,
  message: '',
  is_active: false,
  theme: 'blue',
};

export function toTelHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `tel:${digits || SHOP_INFO.phoneRaw}`;
}

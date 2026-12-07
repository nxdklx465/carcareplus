import { CAR_TYPE_LABELS, type Booking } from '@/types/booking';
import { formatCurrency, formatPhoneDisplay, formatThaiDate } from './date-utils';

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<void> {
  const token = botToken.trim();
  const chat = chatId.trim();
  if (!token || !chat) {
    throw new Error('กรุณากรอก Bot Token และ Chat ID ของ Telegram ให้ครบถ้วน');
  }

  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chat,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`ส่งข้อความ Telegram ไม่สำเร็จ (${res.status}) ${errText}`);
  }
}

export function formatBookingTelegramMessage(booking: Booking, shopName: string): string {
  const sourceLabel = booking.booking_source === 'walkin' ? 'คิวหน้าร้าน / โทรจอง' : 'จองออนไลน์';
  const lines = [
    `🚗 คิวใหม่เข้ามา! (${sourceLabel})`,
    `ร้าน: ${shopName}`,
    `รหัสคิว: ${booking.booking_code}`,
    `วัน-เวลา: ${formatThaiDate(booking.booking_date, 'short')} เวลา ${booking.time_slot} น.`,
    `บริการ: ${booking.service_name} (~${booking.duration_minutes} นาที)`,
    `ประเภทรถ: ${CAR_TYPE_LABELS[booking.car_type]}${booking.license_plate ? ` (${booking.license_plate})` : ''}`,
    `ลูกค้า: ${booking.customer_name} • โทร ${formatPhoneDisplay(booking.customer_phone)}`,
    `ยอดประมาณการ: ฿${formatCurrency(booking.total_price)}`,
  ];

  if (booking.customer_note?.trim()) {
    lines.push(`หมายเหตุ: ${booking.customer_note.trim()}`);
  }

  return lines.join('\n');
}

export async function testTelegramConnection(
  botToken: string,
  chatId: string,
  shopName: string,
): Promise<void> {
  const text = [
    `✅ ทดสอบการเชื่อมต่อแจ้งเตือนสำเร็จ!`,
    `ระบบจองคิว ${shopName} พร้อมส่งแจ้งเตือนเข้า Telegram เมื่อมีคิวใหม่แล้วครับ`,
  ].join('\n');
  await sendTelegramMessage(botToken, chatId, text);
}

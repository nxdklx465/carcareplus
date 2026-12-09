// Supabase Edge Function (Free Tier - 0 Baht/month)
// Triggered by Supabase Database Webhook on `public.bookings` (INSERT & UPDATE)
// Sends:
//   1) Telegram Bot notification to shop owner/staff group (new booking, slip uploaded, cancelled, rescheduled)
//   2) Free Background Web Push (VAPID) notifications to subscribed customers & shop operators

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

interface BookingRecord {
  id: string;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  license_plate?: string;
  car_model?: string;
  car_type: string;
  service_name: string;
  total_price: number;
  duration_minutes: number;
  booking_date: string;
  time_slot: string;
  customer_note?: string;
  admin_note?: string;
  booking_source?: string;
  payment_method?: string;
  payment_status?: string;
  payment_slip_data?: string;
  promo_code?: string;
  status: string;
}

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema: string;
  record: BookingRecord | null;
  old_record: BookingRecord | null;
}

const CAR_TYPE_TH: Record<string, string> = {
  eco: 'รถเก๋งเล็ก / Eco Car',
  sedan: 'รถเก๋งใหญ่ / Sedan',
  suv: 'รถ SUV / PPV',
  pickup_van: 'รถกระบะ / รถตู้',
  motorcycle: 'รถมอเตอร์ไซค์ / บิ๊กไบค์',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
};

function formatBaht(n: number): string {
  return Number(n || 0).toLocaleString('th-TH');
}

function cleanPhone(p: string): string {
  return String(p || '').replace(/\D/g, '');
}

async function sendTelegramText(botToken: string, chatId: string, text: string): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: false,
    }),
  });
  if (!res.ok) {
    console.error('Telegram sendMessage failed:', res.status, await res.text().catch(() => ''));
  }
}

async function sendTelegramPhoto(
  botToken: string,
  chatId: string,
  photoUrl: string,
  caption: string,
): Promise<void> {
  if (!photoUrl.startsWith('https://')) {
    await sendTelegramText(botToken, chatId, caption);
    return;
  }
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      photo: photoUrl,
      caption: caption.slice(0, 1000),
    }),
  });
  if (!res.ok) {
    // Fallback to plain text if Telegram cannot fetch the photo URL
    await sendTelegramText(botToken, chatId, `${caption}\nสลิป: ${photoUrl}`);
  }
}

async function sendWebPushBatch(
  supabase: ReturnType<typeof createClient>,
  subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>,
  vapidPublic: string,
  vapidPrivate: string,
  vapidSubject: string,
  notification: { title: string; body: string; url: string; tag: string },
): Promise<number> {
  if (!vapidPublic || !vapidPrivate || subscriptions.length === 0) return 0;

  webpush.setVapidDetails(vapidSubject || 'mailto:admin@carcare.local', vapidPublic, vapidPrivate);
  const payload = JSON.stringify(notification);
  let sentCount = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 3600 },
        );
        sentCount += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        // 404 / 410 = browser revoked subscription -> mark inactive automatically
        if (statusCode === 404 || statusCode === 410) {
          await supabase
            .from('push_subscriptions')
            .update({ is_active: false })
            .eq('id', sub.id);
        } else {
          console.error('WebPush error:', statusCode, err);
        }
      }
    }),
  );

  return sentCount;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const webhookSecret = Deno.env.get('WEBHOOK_SECRET');
    if (webhookSecret && req.headers.get('x-webhook-secret') !== webhookSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized webhook' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Missing Supabase env vars' }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as WebhookPayload;
    const rec = body.record;
    const oldRec = body.old_record;
    if (!rec) {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const [{ data: shop }, { data: secrets }] = await Promise.all([
      supabase.from('shop_settings').select('shop_name').eq('id', 1).maybeSingle(),
      supabase.from('shop_secrets').select('*').eq('id', 1).maybeSingle(),
    ]);

    const shopName = String(shop?.shop_name ?? 'ร้านเล็กคาร์แคร์และประดับยนต์');
    const tgEnabled = Boolean(secrets?.telegram_enabled);
    const tgToken = String(secrets?.telegram_bot_token ?? '').trim();
    const tgChatId = String(secrets?.telegram_chat_id ?? '').trim();
    const vapidPublic = String(secrets?.vapid_public_key ?? '').trim();
    const vapidPrivate = String(secrets?.vapid_private_key ?? '').trim();
    const vapidSubject = String(secrets?.vapid_subject ?? 'mailto:admin@carcare.local').trim();

    const baseUrl = (Deno.env.get('PUBLIC_APP_URL') ?? '').replace(/\/+$/, '');
    const statusUrl = `${baseUrl}/status/?code=${encodeURIComponent(rec.booking_code)}`;
    const adminUrl = `${baseUrl}/admin/`;

    const actionsTaken: string[] = [];

    // =========================================================================
    // CASE 1: NEW BOOKING (INSERT)
    // =========================================================================
    if (body.type === 'INSERT') {
      const sourceLabel = rec.booking_source === 'walkin' ? 'คิวหน้าร้าน / Walk-in' : 'จองออนไลน์';
      const payLabel =
        rec.promo_code === 'WASH-PASS'
          ? 'ใช้สิทธิ์แพ็กเกจเหมา (฿0)'
          : rec.payment_method === 'promptpay'
            ? rec.payment_slip_data
              ? 'PromptPay (แนบสลิปแล้ว — รอตรวจ)'
              : 'PromptPay (ยังไม่แนบสลิป)'
            : 'ชำระหน้าร้าน';

      const tgLines = [
        `🚗 คิวใหม่เข้ามา! (${sourceLabel})`,
        `รหัสคิว: ${rec.booking_code}`,
        `วัน-เวลา: ${rec.booking_date} เวลา ${rec.time_slot} น.`,
        `บริการ: ${rec.service_name} (~${rec.duration_minutes} นาที)`,
        `รถ: ${CAR_TYPE_TH[rec.car_type] ?? rec.car_type}${rec.license_plate ? ` (${rec.license_plate})` : ''}${rec.car_model ? ` • ${rec.car_model}` : ''}`,
        `ลูกค้า: ${rec.customer_name} • โทร ${rec.customer_phone}`,
        `ยอดรวม: ฿${formatBaht(rec.total_price)} • ${payLabel}`,
      ];
      if (rec.customer_note?.trim()) {
        tgLines.push(`หมายเหตุ: ${rec.customer_note.trim()}`);
      }
      if (adminUrl && baseUrl) {
        tgLines.push(`เปิดดูคิว: ${adminUrl}`);
      }

      if (tgEnabled && tgToken && tgChatId) {
        if (rec.payment_slip_data?.startsWith('https://')) {
          await sendTelegramPhoto(tgToken, tgChatId, rec.payment_slip_data, tgLines.join('\n'));
        } else {
          await sendTelegramText(tgToken, tgChatId, tgLines.join('\n'));
        }
        actionsTaken.push('telegram_new_booking');
      }

      // Push notification to Owner & Staff devices
      if (vapidPublic && vapidPrivate) {
        const { data: opSubs } = await supabase
          .from('push_subscriptions')
          .select('id, endpoint, p256dh, auth')
          .in('role', ['owner', 'staff'])
          .eq('is_active', true);

        const count = await sendWebPushBatch(
          supabase,
          opSubs ?? [],
          vapidPublic,
          vapidPrivate,
          vapidSubject,
          {
            title: `🚗 คิวใหม่! ${rec.booking_code} (${rec.time_slot} น.)`,
            body: `${rec.customer_name} • ${rec.service_name} (฿${formatBaht(rec.total_price)})`,
            url: adminUrl || '/admin/',
            tag: `new-${rec.id}`,
          },
        );
        if (count > 0) actionsTaken.push(`push_operators:${count}`);
      }
    }

    // =========================================================================
    // CASE 2: BOOKING UPDATED (UPDATE)
    // =========================================================================
    if (body.type === 'UPDATE' && oldRec) {
      const statusChanged = oldRec.status !== rec.status;
      const slipNewlyUploaded =
        oldRec.payment_status !== 'slip_uploaded' && rec.payment_status === 'slip_uploaded';
      const rescheduled =
        oldRec.booking_date !== rec.booking_date || oldRec.time_slot !== rec.time_slot;
      const noteChanged =
        (oldRec.admin_note ?? '').trim() !== (rec.admin_note ?? '').trim() &&
        Boolean(rec.admin_note?.trim());

      // 2A) Telegram alerts to shop on slip upload / cancel / reschedule
      if (tgEnabled && tgToken && tgChatId) {
        if (slipNewlyUploaded) {
          const msg = [
            `💳 ลูกค้าแนบสลิปโอนเงินแล้ว!`,
            `รหัสคิว: ${rec.booking_code} • ${rec.customer_name}`,
            `ยอดคิว: ฿${formatBaht(rec.total_price)} (${rec.booking_date} ${rec.time_slot} น.)`,
            adminUrl && baseUrl ? `ตรวจสอบและกดอนุมัติ: ${adminUrl}` : '',
          ]
            .filter(Boolean)
            .join('\n');
          if (rec.payment_slip_data?.startsWith('https://')) {
            await sendTelegramPhoto(tgToken, tgChatId, rec.payment_slip_data, msg);
          } else {
            await sendTelegramText(tgToken, tgChatId, msg);
          }
          actionsTaken.push('telegram_slip');
        }

        if (statusChanged && rec.status === 'cancelled') {
          await sendTelegramText(
            tgToken,
            tgChatId,
            `❌ มีการยกเลิกคิว ${rec.booking_code}\nลูกค้า: ${rec.customer_name} (${rec.customer_phone})\nรอบเดิม: ${rec.booking_date} เวลา ${rec.time_slot} น.`,
          );
          actionsTaken.push('telegram_cancelled');
        }

        if (rescheduled && rec.status !== 'cancelled') {
          await sendTelegramText(
            tgToken,
            tgChatId,
            `📅 มีการเลื่อนเวลาคิว ${rec.booking_code}\nลูกค้า: ${rec.customer_name}\nเดิม: ${oldRec.booking_date} ${oldRec.time_slot} น.\nใหม่: ${rec.booking_date} ${rec.time_slot} น.`,
          );
          actionsTaken.push('telegram_rescheduled');
        }
      }

      // 2B) Background Web Push to Operator on slip upload
      if (slipNewlyUploaded && vapidPublic && vapidPrivate) {
        const { data: opSubs } = await supabase
          .from('push_subscriptions')
          .select('id, endpoint, p256dh, auth')
          .in('role', ['owner', 'staff'])
          .eq('is_active', true);

        const count = await sendWebPushBatch(
          supabase,
          opSubs ?? [],
          vapidPublic,
          vapidPrivate,
          vapidSubject,
          {
            title: `💳 ลูกค้าแนบสลิปแล้ว (${rec.booking_code})`,
            body: `${rec.customer_name} ยอด ฿${formatBaht(rec.total_price)} รอตรวจสอบ`,
            url: adminUrl || '/admin/',
            tag: `slip-${rec.id}`,
          },
        );
        if (count > 0) actionsTaken.push(`push_op_slip:${count}`);
      }

      // 2C) Background Web Push to Customer on status change or shop message!
      if (vapidPublic && vapidPrivate && (statusChanged || noteChanged)) {
        const phone = cleanPhone(rec.customer_phone);
        const { data: custSubs } = await supabase
          .from('push_subscriptions')
          .select('id, endpoint, p256dh, auth')
          .eq('role', 'customer')
          .eq('is_active', true)
          .or(`customer_phone.eq.${phone},booking_code.eq.${rec.booking_code}`);

        let pushTitle = '';
        let pushBody = '';

        if (statusChanged && rec.status === 'washing') {
          pushTitle = `🫧 รถของคุณกำลังเข้าล้างแล้ว — ${shopName}`;
          pushBody = `คิว ${rec.booking_code} (${rec.service_name}) ช่างกำลังดูแลรถของคุณอยู่ครับ`;
        } else if (statusChanged && rec.status === 'completed') {
          pushTitle = `✅ รถล้างเสร็จเรียบร้อย พร้อมรับรถ! — ${shopName}`;
          pushBody = `คิว ${rec.booking_code} เสร็จเรียบร้อยแล้ว สามารถมารับรถหน้าร้านได้เลยครับ`;
        } else if (statusChanged && rec.status === 'cancelled') {
          pushTitle = `❌ คิว ${rec.booking_code} ถูกยกเลิกแล้ว`;
          pushBody = `หากต้องการจองรอบใหม่สามารถจองผ่านหน้าเว็บได้ตลอด 24 ชม.`;
        } else if (noteChanged) {
          pushTitle = `💬 ข้อความจาก ${shopName} (${rec.booking_code})`;
          pushBody = rec.admin_note ?? '';
        }

        if (pushTitle && (custSubs?.length ?? 0) > 0) {
          const count = await sendWebPushBatch(
            supabase,
            custSubs ?? [],
            vapidPublic,
            vapidPrivate,
            vapidSubject,
            {
              title: pushTitle,
              body: pushBody,
              url: statusUrl || '/status/',
              tag: `cust-${rec.id}-${rec.status}`,
            },
          );
          if (count > 0) actionsTaken.push(`push_customer:${count}`);
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, actions: actionsTaken }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('booking-notify error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Unknown error' }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      },
    );
  }
});

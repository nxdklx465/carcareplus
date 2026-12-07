'use client';

import type { Booking } from '@/types/booking';
import { getTodayBangkok } from './date-utils';

const WEB_NOTIFY_PREF_KEY = 'lek_carcare_web_notify_enabled_v1';
const SENT_REMINDERS_KEY = 'lek_carcare_sent_reminders_v1';

export type WebNotificationPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getWebNotificationPermission(): WebNotificationPermission {
  if (!isWebNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function isWebNotificationEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (getWebNotificationPermission() !== 'granted') return false;
  const raw = window.localStorage.getItem(WEB_NOTIFY_PREF_KEY);
  return raw !== '0';
}

export function setWebNotificationEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WEB_NOTIFY_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export async function requestWebNotificationPermission(): Promise<WebNotificationPermission> {
  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setWebNotificationEnabled(true);
    }
    return result;
  } catch {
    return getWebNotificationPermission();
  }
}

export function playNotificationChime(tone: 'soft' | 'alert' = 'soft'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = tone === 'alert' ? [659.25, 880, 1046.5] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.3);
    });
  } catch {
    // audio may be blocked before user interaction
  }
}

export async function sendWebNotification(params: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  playSound?: boolean;
  tone?: 'soft' | 'alert';
}): Promise<boolean> {
  if (params.playSound !== false) {
    playNotificationChime(params.tone ?? 'soft');
  }

  if (!isWebNotificationSupported()) return false;
  if (Notification.permission !== 'granted' || !isWebNotificationEnabled()) {
    return false;
  }

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  const icon = `${basePath}/icon-192.png`;
  const targetUrl = params.url ?? `${basePath}/status/`;
  // Unique tag per event so Android/Chrome always shows a fresh heads-up popup & vibrates every time
  const uniqueTag = `${params.tag ?? 'lek-alert'}-${Date.now()}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          icon,
          badge: icon,
          tag: uniqueTag,
          data: { url: targetUrl },
        });
        return true;
      }
    }

    const n = new Notification(params.title, {
      body: params.body,
      icon,
      tag: uniqueTag,
    });
    n.onclick = () => {
      window.focus();
      if (targetUrl && typeof window !== 'undefined') {
        window.location.href = targetUrl;
      }
    };
    return true;
  } catch {
    return false;
  }
}

function getSentReminders(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SENT_REMINDERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function markReminderSent(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = getSentReminders();
    map[key] = Date.now();
    // prune older than 2 days
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const pruned = Object.fromEntries(Object.entries(map).filter(([, ts]) => ts > cutoff));
    window.localStorage.setItem(SENT_REMINDERS_KEY, JSON.stringify(pruned));
  } catch {
    // ignore
  }
}

/**
 * ตรวจสอบคิวของวันนี้และแจ้งเตือนผ่านเว็บล่วงหน้า 60 นาที และ 15 นาที
 */
export async function checkAndNotifyUpcomingBookings(
  bookings: Booking[],
  shopName: string,
): Promise<string[]> {
  if (typeof window === 'undefined') return [];
  const today = getTodayBangkok();
  const nowParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date())
    .split(':');
  const nowMinutes = Number(nowParts[0] ?? 0) * 60 + Number(nowParts[1] ?? 0);

  const sent = getSentReminders();
  const triggeredMessages: string[] = [];

  for (const b of bookings) {
    if (b.status !== 'pending' || b.booking_date !== today) continue;
    const [h, m] = b.time_slot.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
    const slotMinutes = h * 60 + m;
    const diff = slotMinutes - nowMinutes;

    if (diff > 0 && diff <= 60 && diff > 15) {
      const key = `${b.booking_code}:60m:${today}`;
      if (!sent[key]) {
        markReminderSent(key);
        const msg = `อีกประมาณ ${diff} นาที ถึงเวลานัดล้างรถรอบ ${b.time_slot} น. (${b.service_name})`;
        triggeredMessages.push(msg);
        await sendWebNotification({
          title: `⏰ ใกล้ถึงเวลานัด — ${shopName}`,
          body: `${b.booking_code}: ${msg}`,
          tag: key,
          url: `/status/?code=${encodeURIComponent(b.booking_code)}`,
        });
      }
    } else if (diff > 0 && diff <= 15) {
      const key = `${b.booking_code}:15m:${today}`;
      if (!sent[key]) {
        markReminderSent(key);
        const msg = `อีก ${diff} นาที ถึงคิวของคุณแล้ว! รอบ ${b.time_slot} น. (${b.booking_code})`;
        triggeredMessages.push(msg);
        await sendWebNotification({
          title: `🚗 เตรียมนำรถเข้าช่องล้าง — ${shopName}`,
          body: msg,
          tag: key,
          url: `/status/?code=${encodeURIComponent(b.booking_code)}`,
          tone: 'alert',
        });
      }
    }
  }

  return triggeredMessages;
}

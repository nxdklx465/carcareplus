'use client';

import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export const ADMIN_OWNER_EMAIL = (
  process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? 'supin.nak1@gmail.com'
)
  .trim()
  .toLowerCase();

export function isAllowedOwnerEmail(email: string): boolean {
  return email.trim().toLowerCase() === ADMIN_OWNER_EMAIL;
}

export function isVerifiedOwnerUser(user: User | null | undefined): boolean {
  if (!user?.email) return false;
  const emailMatches = isAllowedOwnerEmail(user.email);
  const confirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  return emailMatches && confirmed;
}

export function getAdminRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  return `${window.location.origin}${basePath}/admin/`;
}

export async function getVerifiedOwnerUser(): Promise<User | null> {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.getSession();
  if (error || !data.session?.user) return null;

  const user = data.session.user;
  if (!isVerifiedOwnerUser(user)) {
    // Immediately clear any non-owner or unverified auth session
    await sb.auth.signOut().catch(() => {});
    return null;
  }
  return user;
}

export function subscribeOwnerAuth(onUserChange: (user: User | null) => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const sb = getSupabaseClient();
  const {
    data: { subscription },
  } = sb.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    if (user && isVerifiedOwnerUser(user)) {
      onUserChange(user);
    } else {
      if (user && !isAllowedOwnerEmail(user.email ?? '')) {
        void sb.auth.signOut();
      }
      onUserChange(null);
    }
  });
  return () => subscription.unsubscribe();
}

export async function sendOwnerEmailOtp(emailInput: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth จึงไม่สามารถส่งอีเมลยืนยันได้');
  }
  const email = emailInput.trim().toLowerCase();
  if (!isAllowedOwnerEmail(email)) {
    throw new Error('อีเมลนี้ไม่ได้รับอนุญาตให้เข้าจัดการร้าน (อนุญาตเฉพาะอีเมลเจ้าของร้านเท่านั้น)');
  }

  const sb = getSupabaseClient();
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: getAdminRedirectUrl(),
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes('rate limit')) {
      throw new Error('ส่งอีเมลบ่อยเกินไป กรุณารอสักครู่ (ประมาณ 1 นาที) แล้วลองใหม่ครับ');
    }
    throw new Error(error.message);
  }
}

export async function verifyOwnerEmailOtp(emailInput: string, tokenInput: string): Promise<User> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  const email = emailInput.trim().toLowerCase();
  const token = tokenInput.replace(/\s+/g, '').trim();

  if (!isAllowedOwnerEmail(email)) {
    throw new Error('อีเมลนี้ไม่ได้รับอนุญาตให้เข้าจัดการร้าน');
  }
  if (token.length < 6) {
    throw new Error('กรุณากรอกรหัสยืนยันจากอีเมลให้ครบถ้วน');
  }

  const sb = getSupabaseClient();
  // Try 'email' OTP first, then 'magiclink' / 'signup' for maximum compatibility with Supabase templates
  let lastError: string | null = null;
  for (const otpType of ['email', 'magiclink', 'signup'] as const) {
    const { data, error } = await sb.auth.verifyOtp({
      email,
      token,
      type: otpType,
    });
    if (!error && data.user && isVerifiedOwnerUser(data.user)) {
      return data.user;
    }
    if (error) lastError = error.message;
  }

  throw new Error(
    lastError?.toLowerCase().includes('expired')
      ? 'รหัสยืนยันหมดอายุแล้ว กรุณากดส่งรหัสเข้าอีเมลใหม่อีกครั้ง'
      : 'รหัสยืนยันไม่ถูกต้อง กรุณาตรวจสอบจากอีเมลล่าสุดหรือกดลิงก์ยืนยันในอีเมล',
  );
}

export async function signInOwnerWithPassword(
  emailInput: string,
  passwordInput: string,
): Promise<User> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  const email = emailInput.trim().toLowerCase();
  const password = passwordInput.trim();

  if (!isAllowedOwnerEmail(email)) {
    throw new Error('อีเมลนี้ไม่ได้รับอนุญาตให้เข้าจัดการร้าน');
  }
  if (password.length < 6) {
    throw new Error('กรุณากรอกรหัสผ่านอย่างน้อย 6 ตัวอักษร');
  }

  const sb = getSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message.toLowerCase().includes('email not confirmed')) {
      throw new Error('อีเมลนี้ยังไม่ได้กดยืนยัน กรุณาตรวจสอบกล่องจดหมายและกดยืนยันอีเมลก่อน');
    }
    throw new Error('รหัสผ่านไม่ถูกต้อง หรือยังไม่ได้ตั้งรหัสผ่าน (กรุณาเข้าสู่ระบบด้วยลิงก์/รหัสทางอีเมลก่อน)');
  }
  if (!data.user || !isVerifiedOwnerUser(data.user)) {
    await sb.auth.signOut().catch(() => {});
    throw new Error('บัญชีนี้ยังไม่ได้รับการยืนยันอีเมล หรือไม่มีสิทธิ์เจ้าของร้าน');
  }
  return data.user;
}

export async function updateOwnerPassword(newPassword: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('ระบบยังไม่ได้เชื่อมต่อ Supabase Auth');
  }
  if (newPassword.trim().length < 6) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  const sb = getSupabaseClient();
  const user = await getVerifiedOwnerUser();
  if (!user) {
    throw new Error('เซสชันเจ้าของร้านหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  const { error } = await sb.auth.updateUser({ password: newPassword.trim() });
  if (error) throw new Error(error.message);
}

export async function signOutOwner(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabaseClient();
  await sb.auth.signOut().catch(() => {});
}

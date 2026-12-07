import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { getEffectiveAdminPin } from './data-store';

const COOKIE_NAME = 'carcare_admin_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

async function getSigningSecret(): Promise<string> {
  const pin = await getEffectiveAdminPin();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'local-carcare';
  return crypto.createHash('sha256').update(`carcare-secret|${pin}|${supabaseUrl}`).digest('hex');
}

async function signSessionToken(expiresAtMs: number): Promise<string> {
  const payload = String(expiresAtMs);
  const secret = await getSigningSecret();
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payload, sig] = parts;
  const expiresAtMs = Number(payload);
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
    return false;
  }

  const secret = await getSigningSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export async function verifyAdminPin(pinInput: string): Promise<boolean> {
  const currentPin = await getEffectiveAdminPin();
  const expected = Buffer.from(currentPin, 'utf8');
  const actual = Buffer.from(pinInput.trim(), 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function setAdminCookie(): Promise<void> {
  const cookieStore = await cookies();
  const headerList = await headers();
  const proto = headerList.get('x-forwarded-proto') ?? '';
  const isHttps = proto === 'https' || process.env.VERCEL === '1';

  const expiresAtMs = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const token = await signSessionToken(expiresAtMs);

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearAdminCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

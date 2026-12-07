import type { Metadata } from 'next';
import { LoginRegisterView } from '@/components/auth/LoginRegisterView';
import { SHOP_INFO } from '@/lib/shop-info';

export const metadata: Metadata = {
  title: `เข้าสู่ระบบสมาชิก | ${SHOP_INFO.name}`,
  description: `เข้าสู่ระบบหรือสมัครสมาชิก ${SHOP_INFO.name} เพื่อจำรถข้ามเครื่อง สะสมแต้ม และจองคิวไว`,
};

export default function LoginPage() {
  return <LoginRegisterView redirectTo="/account" />;
}

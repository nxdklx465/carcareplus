import type { Metadata } from 'next';
import { AccountHub } from '@/components/auth/AccountHub';
import { SHOP_INFO } from '@/lib/shop-info';

export const metadata: Metadata = {
  title: `บัญชีสมาชิก | ${SHOP_INFO.name}`,
  description: `จัดการโรงรถส่วนตัว ตรวจสอบแต้มสะสม และประวัติการจองคิวที่ ${SHOP_INFO.name}`,
};

export default function AccountPage() {
  return <AccountHub />;
}

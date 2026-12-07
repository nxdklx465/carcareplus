import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { StatusChecker } from '@/components/status/StatusChecker';

export default function StatusPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-2xl items-center justify-center px-4 py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
          กำลังโหลดหน้าตรวจสอบสถานะ...
        </div>
      }
    >
      <StatusChecker />
    </Suspense>
  );
}

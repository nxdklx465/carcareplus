import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { getPublicShopSettings, isSupabaseSchemaReady } from '@/lib/data-store';
import { DEFAULT_SHOP_SETTINGS } from '@/lib/shop-info';
import { getSupabaseSqlEditorUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const [shop, supabaseReady] = await Promise.all([
    getPublicShopSettings().catch(() => DEFAULT_SHOP_SETTINGS),
    isSupabaseSchemaReady(),
  ]);

  return (
    <AdminDashboard
      initialShopSettings={shop}
      supabaseReady={supabaseReady}
      sqlEditorUrl={getSupabaseSqlEditorUrl()}
    />
  );
}

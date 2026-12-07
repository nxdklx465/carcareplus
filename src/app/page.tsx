import { BookingFlow } from '@/components/booking/BookingFlow';
import {
  getAnnouncement,
  getDataMode,
  getPublicShopSettings,
  isSupabaseSchemaReady,
  listActiveServices,
  listClosedDates,
} from '@/lib/data-store';
import { getSupabaseSqlEditorUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [services, closedDates, shopSettings, announcement, supabaseReady] = await Promise.all([
    listActiveServices(),
    listClosedDates(),
    getPublicShopSettings(),
    getAnnouncement(),
    isSupabaseSchemaReady(),
  ]);

  return (
    <BookingFlow
      initialServices={services}
      initialClosedDates={closedDates}
      shopSettings={shopSettings}
      announcement={announcement}
      dataMode={getDataMode()}
      supabaseReady={supabaseReady}
      sqlEditorUrl={getSupabaseSqlEditorUrl()}
    />
  );
}

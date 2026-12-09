// Supabase Edge Function (Optional Free Proxy for SlipOK / EasySlip / Custom Slip API)
// Keeps API keys strictly server-side (read from `shop_secrets`) and avoids browser CORS issues.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

    // Verify caller is an authenticated shop operator
    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: roleInfo } = await userClient.rpc('get_admin_access_role');
    const role = (roleInfo as { role?: string } | null)?.role;
    if (role !== 'owner' && role !== 'staff') {
      return new Response(JSON.stringify({ error: 'เฉพาะเจ้าของร้านหรือพนักงานเท่านั้น' }), {
        status: 403,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const { slipSource, expectedAmount, bookingCode } = (await req.json()) as {
      slipSource?: string;
      expectedAmount?: number;
      bookingCode?: string;
    };

    if (!slipSource) {
      return new Response(JSON.stringify({ error: 'ไม่พบรูปสลิปสำหรับตรวจสอบ' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: secrets } = await adminClient
      .from('shop_secrets')
      .select('slip_verify_enabled, slip_verify_provider, slip_verify_endpoint, slip_verify_api_key')
      .eq('id', 1)
      .maybeSingle();

    if (
      !secrets?.slip_verify_enabled ||
      secrets.slip_verify_provider === 'local' ||
      !secrets.slip_verify_endpoint ||
      !secrets.slip_verify_api_key
    ) {
      return new Response(
        JSON.stringify({
          status: 'pending_manual',
          provider: 'local',
          message: 'โหมดฟรี: ตรวจสลิปซ้ำเรียบร้อย พร้อมให้แอดมินดูสลิปและกดอนุมัติ',
        }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    const provider = String(secrets.slip_verify_provider);
    const endpoint = String(secrets.slip_verify_endpoint).trim();
    const apiKey = String(secrets.slip_verify_api_key).trim();

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let payload: Record<string, unknown>;

    if (provider === 'slipok') {
      headers['x-authorization'] = apiKey;
      payload = {
        url: slipSource.startsWith('http') ? slipSource : undefined,
        data: slipSource.startsWith('data:') ? slipSource : undefined,
        amount: expectedAmount,
        log: true,
      };
    } else if (provider === 'easyslip') {
      headers.Authorization = `Bearer ${apiKey}`;
      payload = {
        url: slipSource.startsWith('http') ? slipSource : undefined,
        image: slipSource.startsWith('data:') ? slipSource : undefined,
      };
    } else {
      headers.Authorization = `Bearer ${apiKey}`;
      payload = {
        slip: slipSource,
        expected_amount: expectedAmount,
        booking_code: bookingCode,
      };
    }

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await upstream.json().catch(() => ({}));

    return new Response(
      JSON.stringify({ ok: upstream.ok, status: upstream.status, provider, data }),
      {
        status: upstream.ok ? 200 : 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy error' }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      },
    );
  }
});

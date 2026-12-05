/**
 * Retired Edge Function: kawrie-initiate-payment
 * Replaced by manual MTN Mobile Money & Airtel Money merchant payment verification.
 */

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function handleRetiredKawrieRequest(req: Request): Response {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  return new Response(
    JSON.stringify({
      ok: false,
      code: 'retired_kawrie_integration',
      error:
        'Automated Kawrie Pay payments have been retired. Use manual MTN Mobile Money or Airtel Money payment verification in your DWAYZ dashboard.',
    }),
    {
      status: 410,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}

const runtimeDeno = (globalThis as {
  Deno?: { serve?: (handler: (req: Request) => Response | Promise<Response>) => void };
}).Deno;

if (runtimeDeno?.serve) {
  runtimeDeno.serve((req: Request) => handleRetiredKawrieRequest(req));
}

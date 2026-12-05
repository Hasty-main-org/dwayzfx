/**
 * Retired Edge Function: kawrie-webhook
 * Replaced by manual MTN Mobile Money & Airtel Money merchant payment verification.
 */

export function handleRetiredKawrieWebhookRequest(): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      code: 'retired_kawrie_integration',
      error: 'Automated Kawrie Pay webhook endpoint is retired.',
    }),
    {
      status: 410,
      headers: {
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
  runtimeDeno.serve(() => handleRetiredKawrieWebhookRequest());
}

/**
 * DWAYZ Forex Academy — LworxPay Payment Status Edge Function
 *
 * File: supabase/functions/lworxpay-payment-status/index.ts
 *
 * Security & Integrity Guarantees:
 *   - Verifies authenticated user via Bearer JWT and restricts reads strictly
 *     to the caller's own `provider = 'lworxpay'` payment record.
 *   - Optionally polls LworxPay status endpoint server-side when pending, and
 *     reconciles terminal states exclusively via migration 0012 RPCs
 *     (`lworxpay_finalize_payment_and_activate` with `p_provider_status: 'completed'`,
 *     `lworxpay_mark_payment_failed`, or `lworxpay_reverse_payment_and_revoke_membership`).
 *   - Never exposes raw gateway payloads or API credentials to the browser.
 */

import { createClient } from '@supabase/supabase-js';
import {
  asRecord,
  classifyLworxPayStatusResponse,
  DEFAULT_LWORXPAY_API_BASE_URL,
  evaluateLworxPayPollingFallback,
  extractBearerToken,
  isValidUuid,
  LWORXPAY_CORS_HEADERS,
  lworxJsonResponse,
  parsePositiveIntAmount,
  pickFirstString,
} from '../_shared/lworxpay.ts';

interface StatusRequestBody {
  paymentRecordId?: unknown;
}

async function markPollFailureWithFallback(
  adminClient: ReturnType<typeof createClient>,
  params: {
    reference: string;
    providerStatus: 'failed' | 'cancelled' | 'expired';
    failureReason: string;
    providerPayload: Record<string, unknown>;
    merchantReference: string | null;
  }
) {
  const { error } = await adminClient.rpc('lworxpay_mark_payment_failed', {
    p_reference: params.reference,
    p_provider_status: params.providerStatus,
    p_failure_reason: params.failureReason,
    p_provider_payload: params.providerPayload,
    p_merchant_reference: params.merchantReference,
    p_fallback_triggered: true,
  });

  if (error) {
    await adminClient.rpc('lworxpay_mark_payment_failed', {
      p_reference: params.reference,
      p_provider_status: params.providerStatus,
      p_failure_reason: params.failureReason,
      p_provider_payload: params.providerPayload,
      p_merchant_reference: params.merchantReference,
    });
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: LWORXPAY_CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return lworxJsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const lworxApiKey = Deno.env.get('LWORXPAY_API_KEY')?.trim() ?? '';
  const lworxBaseUrl = (
    Deno.env.get('LWORXPAY_API_BASE_URL')?.trim() || DEFAULT_LWORXPAY_API_BASE_URL
  ).replace(/\/+$/, '');

  if (!supabaseUrl || !serviceRoleKey) {
    return lworxJsonResponse(503, {
      ok: false,
      error: 'Payment status service is not configured.',
    });
  }

  const jwt = extractBearerToken(req);
  if (!jwt) {
    return lworxJsonResponse(401, { ok: false, error: 'Authentication required.' });
  }

  let body: StatusRequestBody;
  try {
    body = (await req.json()) as StatusRequestBody;
  } catch {
    return lworxJsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  if (!isValidUuid(body.paymentRecordId)) {
    return lworxJsonResponse(400, { ok: false, error: 'Valid paymentRecordId is required.' });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: authError } = await adminClient.auth.getUser(jwt);
  const authUser = userData?.user;
  if (authError || !authUser) {
    return lworxJsonResponse(401, { ok: false, error: 'Invalid or expired user session.' });
  }

  const { data: payment, error: fetchError } = await adminClient
    .from('payment_records')
    .select(
      'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, provider, merchant_reference, lworxpay_reference, verification_status, provider_status, paid_at, verified_at, created_at'
    )
    .eq('id', body.paymentRecordId.trim())
    .eq('user_id', authUser.id)
    .eq('provider', 'lworxpay')
    .maybeSingle();

  if (fetchError || !payment) {
    return lworxJsonResponse(404, { ok: false, error: 'LworxPay payment record not found.' });
  }

  // If still pending and LworxPay API key is available, perform an authoritative backend status check
  if (payment.verification_status === 'pending' && lworxApiKey) {
    const lookupRefs = Array.from(
      new Set(
        [payment.lworxpay_reference, payment.merchant_reference].filter(
          (val): val is string => typeof val === 'string' && val.trim().length > 0
        )
      )
    );
    const lookupRef = lookupRefs[0] ?? '';
    if (lookupRefs.length > 0) {
      const candidateUrls = lookupRefs.flatMap((ref) => [
        `${lworxBaseUrl}/status?reference=${encodeURIComponent(ref)}`,
        `${lworxBaseUrl}/collect-relworx/status?reference=${encodeURIComponent(ref)}`,
        `${lworxBaseUrl}/transactions/${encodeURIComponent(ref)}`,
      ]);

      for (const statusUrl of candidateUrls) {
        try {
          const resp = await fetch(statusUrl, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${lworxApiKey}`,
              Accept: 'application/json',
            },
          });

          if (resp.status === 404 || resp.status === 405) {
            continue;
          }

          if (!resp.ok) {
            break;
          }

          const rawText = await resp.text();
          let statusPayload: Record<string, unknown> = {};
          try {
            statusPayload = asRecord(JSON.parse(rawText));
          } catch {
            break;
          }

          const data = asRecord(statusPayload.data);
          const classification = classifyLworxPayStatusResponse(statusPayload);

          if (classification.kind === 'completed') {
            const amount = parsePositiveIntAmount(
              data.amount ?? statusPayload.amount ?? data.paid_amount ?? statusPayload.paid_amount
            );
            const currency =
              pickFirstString(data.currency, statusPayload.currency) || 'UGX';

            if (amount) {
              await adminClient.rpc('lworxpay_finalize_payment_and_activate', {
                p_lworxpay_reference: payment.lworxpay_reference || lookupRef,
                p_verified_amount_ugx: amount,
                p_verified_currency: currency,
                p_provider_status: 'completed',
                p_provider_payload: statusPayload,
                p_event_source: 'status_poll',
                p_merchant_reference: payment.merchant_reference || null,
              });
            }
          } else if (classification.kind === 'failed') {
            const reason =
              pickFirstString(
                data.failure_reason,
                data.message,
                statusPayload.failure_reason,
                statusPayload.message
              ) || `LworxPay reported status: ${classification.providerStatus}.`;

            await markPollFailureWithFallback(adminClient, {
              reference: payment.lworxpay_reference || payment.id,
              providerStatus: classification.providerStatus,
              failureReason: reason,
              providerPayload: statusPayload,
              merchantReference: payment.merchant_reference || null,
            });
          } else if (classification.kind === 'reversed') {
            const reason =
              pickFirstString(
                data.reversal_reason,
                data.reason,
                data.message,
                statusPayload.reversal_reason,
                statusPayload.reason,
                statusPayload.message
              ) || `LworxPay reported status: ${classification.providerStatus}.`;

            await adminClient.rpc('lworxpay_reverse_payment_and_revoke_membership', {
              p_lworxpay_reference: payment.lworxpay_reference || lookupRef,
              p_provider_status: classification.providerStatus,
              p_reversal_reason: reason,
              p_provider_payload: statusPayload,
              p_merchant_reference: payment.merchant_reference || null,
            });
          }

          break;
        } catch {
          break;
        }
      }
    }
  }

  const { data: latest } = await adminClient
    .from('payment_records')
    .select(
      'id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, merchant_reference, lworxpay_reference, verification_status, provider_status, paid_at, verified_at'
    )
    .eq('id', payment.id)
    .eq('user_id', authUser.id)
    .single();

  const resolvedRecord = latest ?? payment;
  const fallbackDecision = evaluateLworxPayPollingFallback(
    resolvedRecord.verification_status,
    resolvedRecord.provider_status
  );

  // If webhook already transitioned the row to failed/cancelled before this poll, stamp fallback_triggered internally
  if (fallbackDecision.fallbackToManual) {
    await adminClient
      .from('payment_records')
      .update({
        fallback_triggered: true,
        fallback_triggered_at: new Date().toISOString(),
      })
      .eq('id', payment.id)
      .eq('fallback_triggered', false);
  }

  // Never expose raw LworxPay technical failure strings to learners
  const sanitizedPayment = {
    id: resolvedRecord.id,
    package_id: resolvedRecord.package_id,
    upgrade_request_id: resolvedRecord.upgrade_request_id,
    amount_ugx: resolvedRecord.amount_ugx,
    currency: resolvedRecord.currency,
    payment_method: resolvedRecord.payment_method,
    merchant_reference: resolvedRecord.merchant_reference,
    lworxpay_reference: resolvedRecord.lworxpay_reference,
    verification_status: resolvedRecord.verification_status,
    provider_status: resolvedRecord.provider_status,
    failure_reason: null,
    paid_at: resolvedRecord.paid_at,
    verified_at: resolvedRecord.verified_at,
  };

  return lworxJsonResponse(200, {
    ok: true,
    payment: sanitizedPayment,
    fallback_to_manual: fallbackDecision.fallbackToManual,
    fallback_category: fallbackDecision.category ?? null,
    safe_title: fallbackDecision.safeTitle ?? null,
    safe_message: fallbackDecision.safeMessage ?? null,
  });
});

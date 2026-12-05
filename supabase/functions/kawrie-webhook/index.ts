/**
 * DWAYZ Forex Academy — Kawrie Pay Webhook Endpoint Edge Function
 *
 * File: supabase/functions/kawrie-webhook/index.ts
 *
 * Security & Processing Guarantees:
 *   1. Verifies `Kawrie-Signature: t=<timestamp>,v1=<signature>` BEFORE acting on payload
 *      using `HMAC-SHA256(KAWRIE_WEBHOOK_SECRET, timestamp + event + kawrie_reference)`.
 *   2. Rejects missing/malformed signatures, timestamps > 5 minutes old, future
 *      timestamps beyond clock skew, and constant-time signature mismatches.
 *   3. Records and deduplicates webhook deliveries in `public.payment_webhook_events`.
 *   4. On `collection.completed`, confirms final transaction status, reference,
 *      amount, and `UGX` currency via `GET https://api.kawrie.com/v1/transactions/:reference`
 *      before executing transactional, idempotent membership activation.
 *   5. On `collection.failed`, marks payment failed and preserves existing membership.
 *   6. On `collection.reversed`, marks payment reversed and safely revokes paid
 *      membership access funded by that payment without deleting history.
 */

import { createClient } from '@supabase/supabase-js';
import {
  fetchKawrieTransactionStatus,
  KAWRIE_API_BASE_URL,
  verifyAndParseKawrieWebhook,
  verifyTransactionMatchesExpectedPayment,
} from '../_shared/kawrie.ts';

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const webhookSecret = Deno.env.get('KAWRIE_WEBHOOK_SECRET')?.trim() ?? '';
  const kawrieApiKey = Deno.env.get('KAWRIE_API_KEY')?.trim() ?? '';
  const kawrieBaseUrl =
    Deno.env.get('KAWRIE_API_BASE_URL')?.trim() || KAWRIE_API_BASE_URL;

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret || !kawrieApiKey) {
    return jsonResponse(503, {
      ok: false,
      error: 'Webhook handler secrets are not fully configured.',
    });
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get('Kawrie-Signature');

  // Step 1: Cryptographic signature & timestamp verification before processing
  const verified = await verifyAndParseKawrieWebhook({
    signatureHeader,
    rawBody,
    webhookSecret,
  });

  if (!verified.ok) {
    return jsonResponse(verified.status, {
      ok: false,
      code: verified.code,
      error: verified.error,
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const dedupeKey = `kawrie:${verified.event}:${verified.kawrieReference}`;

  // Step 2: Deduplicate webhook delivery atomically
  const { data: existingEvent } = await adminClient
    .from('payment_webhook_events')
    .select('id, processing_status')
    .eq('dedupe_key', dedupeKey)
    .maybeSingle();

  if (existingEvent && existingEvent.processing_status === 'processed') {
    return jsonResponse(200, {
      ok: true,
      duplicate: true,
      event: verified.event,
      kawrieReference: verified.kawrieReference,
    });
  }

  let webhookEventId: string | null = existingEvent?.id ?? null;

  if (!webhookEventId) {
    const { data: insertedEvent, error: insertEventErr } = await adminClient
      .from('payment_webhook_events')
      .insert({
        provider: 'kawrie',
        event_type: verified.event,
        kawrie_reference: verified.kawrieReference,
        merchant_reference: verified.merchantReference,
        dedupe_key: dedupeKey,
        signature_timestamp: verified.timestamp,
        payload_sha256: verified.payloadHash,
        processing_status: 'processing',
        raw_payload: verified.payload,
      })
      .select('id')
      .single();

    if (insertEventErr) {
      if (insertEventErr.code === '23505') {
        return jsonResponse(200, {
          ok: true,
          duplicate: true,
          event: verified.event,
          kawrieReference: verified.kawrieReference,
        });
      }
      return jsonResponse(500, {
        ok: false,
        error: 'Failed to persist webhook audit record.',
      });
    }
    webhookEventId = insertedEvent.id;
  }

  const finalizeWebhookEvent = async (
    status: 'processed' | 'ignored' | 'failed',
    paymentRecordId: string | null = null,
    errorMessage = ''
  ) => {
    if (!webhookEventId) return;
    await adminClient
      .from('payment_webhook_events')
      .update({
        processing_status: status,
        payment_record_id: paymentRecordId,
        error_message: errorMessage,
        processed_at: new Date().toISOString(),
      })
      .eq('id', webhookEventId);
  };

  try {
    // 1. Primary lookup by already-attached kawrie_reference (safe parameterized .eq query)
    let { data: paymentRow, error: paymentLookupError } = await adminClient
      .from('payment_records')
      .select(
        'id, user_id, package_id, amount_ugx, currency, kawrie_reference, merchant_reference, verification_status'
      )
      .eq('provider', 'kawrie')
      .eq('kawrie_reference', verified.kawrieReference)
      .maybeSingle();

    if (paymentLookupError) {
      await finalizeWebhookEvent('failed', null, paymentLookupError.message);
      return jsonResponse(500, { ok: false, error: 'Failed to query payment ledger.' });
    }

    // 2. Always consult Kawrie's authoritative transaction endpoint for completed events
    //    AND whenever paymentRow wasn't found yet (webhook-before-reference-attachment race).
    //    We NEVER correlate by an unverified webhook-body merchant_reference; we only
    //    correlate using the authoritative merchant_reference returned by Kawrie's API.
    let authoritativeLookup: Awaited<ReturnType<typeof fetchKawrieTransactionStatus>> | null = null;
    if (!paymentRow || verified.event === 'collection.completed') {
      authoritativeLookup = await fetchKawrieTransactionStatus({
        apiKey: kawrieApiKey,
        kawrieReference: verified.kawrieReference,
        baseUrl: kawrieBaseUrl,
      });
    }

    if (!paymentRow && authoritativeLookup?.ok) {
      const authMerchantRef = authoritativeLookup.tx.merchantReference.trim();
      if (authMerchantRef) {
        if (
          verified.merchantReference &&
          verified.merchantReference !== authMerchantRef
        ) {
          const msg = `Webhook merchant_reference (${verified.merchantReference}) contradicts authoritative Kawrie merchant_reference (${authMerchantRef}).`;
          await finalizeWebhookEvent('failed', null, msg);
          return jsonResponse(400, { ok: false, error: msg });
        }

        const fallbackRes = await adminClient
          .from('payment_records')
          .select(
            'id, user_id, package_id, amount_ugx, currency, kawrie_reference, merchant_reference, verification_status'
          )
          .eq('provider', 'kawrie')
          .eq('merchant_reference', authMerchantRef)
          .is('kawrie_reference', null)
          .maybeSingle();

        if (fallbackRes.error) {
          await finalizeWebhookEvent('failed', null, fallbackRes.error.message);
          return jsonResponse(500, { ok: false, error: 'Failed to correlate payment ledger.' });
        }
        paymentRow = fallbackRes.data;
      }
    }

    if (!paymentRow) {
      if (authoritativeLookup && !authoritativeLookup.ok && authoritativeLookup.status >= 500) {
        await finalizeWebhookEvent('failed', null, authoritativeLookup.error);
        return jsonResponse(502, { ok: false, error: authoritativeLookup.error });
      }
      await finalizeWebhookEvent(
        'ignored',
        null,
        `No matching Kawrie payment record found for ${verified.kawrieReference}.`
      );
      return jsonResponse(200, {
        ok: true,
        ignored: true,
        reason: 'Payment record not found.',
      });
    }

    const correlatedMerchantRef =
      authoritativeLookup?.ok && authoritativeLookup.tx.merchantReference
        ? authoritativeLookup.tx.merchantReference
        : paymentRow.merchant_reference || null;

    if (verified.event === 'collection.completed') {
      // Optional early check on webhook payload amount/currency if supplied
      if (verified.tx?.currency && verified.tx.currency !== 'UGX') {
        const msg = `Webhook currency mismatch: ${verified.tx.currency}`;
        await finalizeWebhookEvent('failed', paymentRow.id, msg);
        return jsonResponse(400, { ok: false, error: msg });
      }
      if (
        verified.tx?.amount !== null &&
        verified.tx?.amount !== undefined &&
        verified.tx.amount !== paymentRow.amount_ugx
      ) {
        const msg = `Webhook amount mismatch: expected ${paymentRow.amount_ugx}, got ${verified.tx.amount}`;
        await finalizeWebhookEvent('failed', paymentRow.id, msg);
        return jsonResponse(400, { ok: false, error: msg });
      }

      const lookup =
        authoritativeLookup ??
        (await fetchKawrieTransactionStatus({
          apiKey: kawrieApiKey,
          kawrieReference: verified.kawrieReference,
          baseUrl: kawrieBaseUrl,
        }));

      if (!lookup.ok) {
        await finalizeWebhookEvent('failed', paymentRow.id, lookup.error);
        return jsonResponse(502, { ok: false, error: lookup.error });
      }

      const matchCheck = verifyTransactionMatchesExpectedPayment({
        tx: lookup.tx,
        expectedKawrieReference: verified.kawrieReference,
        expectedAmountUgx: paymentRow.amount_ugx,
        expectedCurrency: 'UGX',
        expectedMerchantReference: paymentRow.merchant_reference,
        expectedPaymentRecordId: paymentRow.id,
        expectedUserId: paymentRow.user_id,
        expectedPackageId: paymentRow.package_id,
      });

      if (!matchCheck.ok) {
        await finalizeWebhookEvent('failed', paymentRow.id, matchCheck.error);
        return jsonResponse(400, { ok: false, error: matchCheck.error });
      }

      if (lookup.tx.normalizedStatus === 'reversed') {
        await adminClient.rpc('kawrie_reverse_payment_and_revoke_membership', {
          p_kawrie_reference: verified.kawrieReference,
          p_provider_status: lookup.tx.rawStatus,
          p_reversal_reason:
            lookup.tx.failureReason || 'Authoritative lookup returned reversed.',
          p_provider_payload: lookup.tx.rawPayload,
          p_merchant_reference: correlatedMerchantRef,
        });
        await finalizeWebhookEvent('processed', paymentRow.id);
        return jsonResponse(200, { ok: true, status: 'reversed' });
      }

      if (lookup.tx.normalizedStatus === 'failed') {
        await adminClient.rpc('kawrie_mark_payment_failed', {
          p_reference: verified.kawrieReference,
          p_provider_status: lookup.tx.rawStatus,
          p_failure_reason:
            lookup.tx.failureReason || 'Authoritative lookup returned failed.',
          p_provider_payload: lookup.tx.rawPayload,
          p_merchant_reference: correlatedMerchantRef,
        });
        await finalizeWebhookEvent('processed', paymentRow.id);
        return jsonResponse(200, { ok: true, status: 'failed' });
      }

      if (lookup.tx.normalizedStatus !== 'completed') {
        await finalizeWebhookEvent(
          'ignored',
          paymentRow.id,
          `Authoritative Kawrie status is still ${lookup.tx.rawStatus}.`
        );
        return jsonResponse(202, {
          ok: true,
          pending: true,
          providerStatus: lookup.tx.rawStatus,
        });
      }

      const { data: activation, error: activateErr } = await adminClient.rpc(
        'kawrie_finalize_payment_and_activate',
        {
          p_kawrie_reference: verified.kawrieReference,
          p_verified_amount_ugx: lookup.tx.amount ?? paymentRow.amount_ugx,
          p_verified_currency: lookup.tx.currency || 'UGX',
          p_provider_status: lookup.tx.rawStatus,
          p_provider_payload: lookup.tx.rawPayload,
          p_event_source: 'webhook',
          p_merchant_reference: correlatedMerchantRef,
        }
      );

      if (activateErr) {
        const msg = activateErr.message || 'Activation rejected.';
        const permanentlyIneligible =
          /cancelled|rejected|superseded|reversed|already failed/i.test(msg);
        await finalizeWebhookEvent(
          permanentlyIneligible ? 'ignored' : 'failed',
          paymentRow.id,
          msg
        );
        return jsonResponse(permanentlyIneligible ? 200 : 400, {
          ok: permanentlyIneligible,
          ignored: permanentlyIneligible,
          error: msg,
        });
      }

      await finalizeWebhookEvent('processed', paymentRow.id);
      return jsonResponse(200, {
        ok: true,
        event: verified.event,
        result: activation,
      });
    }

    if (verified.event === 'collection.failed') {
      const reason =
        verified.tx?.failureReason ||
        'Mobile Money collection failed or was cancelled.';
      const { error: failErr } = await adminClient.rpc('kawrie_mark_payment_failed', {
        p_reference: verified.kawrieReference,
        p_provider_status: verified.tx?.rawStatus || 'failed',
        p_failure_reason: reason,
        p_provider_payload: verified.payload,
        p_merchant_reference: correlatedMerchantRef,
      });

      if (failErr) {
        await finalizeWebhookEvent('failed', paymentRow.id, failErr.message);
        return jsonResponse(500, { ok: false, error: failErr.message });
      }

      await finalizeWebhookEvent('processed', paymentRow.id);
      return jsonResponse(200, { ok: true, event: verified.event, status: 'failed' });
    }

    if (verified.event === 'collection.reversed') {
      const reason =
        verified.tx?.failureReason || 'Kawrie Pay collection was reversed.';
      const { data: revocation, error: revErr } = await adminClient.rpc(
        'kawrie_reverse_payment_and_revoke_membership',
        {
          p_kawrie_reference: verified.kawrieReference,
          p_provider_status: verified.tx?.rawStatus || 'reversed',
          p_reversal_reason: reason,
          p_provider_payload: verified.payload,
          p_merchant_reference: correlatedMerchantRef,
        }
      );

      if (revErr) {
        await finalizeWebhookEvent('failed', paymentRow.id, revErr.message);
        return jsonResponse(500, { ok: false, error: revErr.message });
      }

      await finalizeWebhookEvent('processed', paymentRow.id);
      return jsonResponse(200, {
        ok: true,
        event: verified.event,
        status: 'reversed',
        result: revocation,
      });
    }

    await finalizeWebhookEvent(
      'ignored',
      paymentRow.id,
      `Unhandled event type: ${verified.event}`
    );
    return jsonResponse(200, { ok: true, ignored: true, event: verified.event });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected webhook error.';
    await finalizeWebhookEvent('failed', null, message);
    return jsonResponse(500, { ok: false, error: message });
  }
});

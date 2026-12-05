/**
 * DWAYZ Forex Academy — LworxPay Webhook Edge Function
 *
 * File: supabase/functions/lworxpay-webhook/index.ts
 *
 * Security & Integrity Guarantees:
 *   - Verifies incoming webhook signature in constant time against
 *     `LWORXPAY_WEBHOOK_SECRET` using raw request bytes before JSON parsing.
 *   - Logs every delivery into `public.payment_webhook_events` for replay safety.
 *   - Calls migration 0012 RPCs strictly with `SUPABASE_SERVICE_ROLE_KEY`:
 *       - `lworxpay_finalize_payment_and_activate(..., p_provider_status: 'completed', ...)`
 *       - `lworxpay_mark_payment_failed(...)`
 *       - `lworxpay_reverse_payment_and_revoke_membership(...)`
 */

import { createClient } from '@supabase/supabase-js';
import {
  asRecord,
  classifyLworxPayWebhookEvent,
  lworxJsonResponse,
  parsePositiveIntAmount,
  pickFirstString,
  sha256Hex,
  verifyLworxPayWebhookAuth,
} from '../_shared/lworxpay.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return lworxJsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' }, false);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const webhookSecret = Deno.env.get('LWORXPAY_WEBHOOK_SECRET')?.trim() ?? '';

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    return lworxJsonResponse(
      503,
      { ok: false, error: 'LworxPay webhook configuration is incomplete.' },
      false
    );
  }

  const rawBytes = new Uint8Array(await req.arrayBuffer());
  if (rawBytes.byteLength === 0) {
    return lworxJsonResponse(400, { ok: false, error: 'Empty webhook payload.' }, false);
  }

  const sigCheck = await verifyLworxPayWebhookAuth(req, rawBytes, webhookSecret);
  if (!sigCheck.ok) {
    return lworxJsonResponse(401, { ok: false, error: sigCheck.error }, false);
  }

  let rawText = '';
  let payload: Record<string, unknown> = {};
  try {
    rawText = new TextDecoder().decode(rawBytes);
    payload = asRecord(JSON.parse(rawText));
  } catch {
    return lworxJsonResponse(400, { ok: false, error: 'Invalid JSON webhook payload.' }, false);
  }

  const data = asRecord(payload.data);
  const headerEvent =
    req.headers.get('x-lworxpay-event')?.trim() ||
    req.headers.get('X-LworxPay-Event')?.trim() ||
    '';
  const headerDelivery =
    req.headers.get('x-lworxpay-delivery')?.trim() ||
    req.headers.get('X-LworxPay-Delivery')?.trim() ||
    '';
  const signatureTimestamp =
    req.headers.get('x-lworxpay-timestamp')?.trim() || new Date().toISOString();

  const eventType =
    pickFirstString(headerEvent, payload.event, payload.type, data.status, payload.status) ||
    'lworxpay.webhook';

  const merchantReference = pickFirstString(
    data.customer_reference,
    payload.customer_reference,
    data.merchant_reference,
    payload.merchant_reference,
    data.merchant_ref,
    payload.merchant_ref,
    data.client_reference,
    payload.client_reference,
    data.external_reference,
    payload.external_reference
  );

  const lworxpayReference = pickFirstString(
    data.internal_reference,
    payload.internal_reference,
    data.transaction_reference,
    payload.transaction_reference,
    data.reference,
    payload.reference,
    data.transaction_id,
    payload.transaction_id
  );

  const resolvedMerchantRef =
    merchantReference ||
    (lworxpayReference.startsWith('DWAYZ-LWX-') ? lworxpayReference : '') ||
    null;

  const primaryRef = lworxpayReference || merchantReference;
  if (primaryRef.length < 2) {
    return lworxJsonResponse(
      400,
      { ok: false, error: 'Webhook payload missing transaction or merchant reference.' },
      false
    );
  }

  const externalEventId = pickFirstString(
    headerDelivery,
    payload.event_id,
    payload.delivery_id,
    payload.id
  );
  const payloadSha = await sha256Hex(rawBytes);
  const dedupeKey = externalEventId
    ? `lworxpay:evt:${externalEventId}`
    : `lworxpay:${eventType}:${primaryRef}:${payloadSha}`;

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: webhookRow, error: insertError } = await adminClient
    .from('payment_webhook_events')
    .insert({
      provider: 'lworxpay',
      event_type: eventType.slice(0, 100),
      kawrie_reference: '',
      provider_reference: primaryRef.slice(0, 160),
      external_event_id: externalEventId.slice(0, 160),
      merchant_reference: merchantReference.slice(0, 160),
      dedupe_key: dedupeKey,
      signature_timestamp: signatureTimestamp,
      payload_sha256: payloadSha,
      processing_status: 'processing',
      raw_payload: payload,
      error_message: '',
    })
    .select('id')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      return lworxJsonResponse(200, { ok: true, duplicate: true }, false);
    }
    return lworxJsonResponse(
      500,
      { ok: false, error: insertError.message || 'Unable to log webhook delivery.' },
      false
    );
  }

  const webhookEventId = webhookRow.id as string;
  const classification = classifyLworxPayWebhookEvent(headerEvent, payload);

  const finalizeWebhookRow = async (
    status: 'processed' | 'ignored' | 'failed',
    paymentRecordId: string | null,
    errorMessage = ''
  ) => {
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
    if (classification.kind === 'pending' || classification.kind === 'unknown') {
      await finalizeWebhookRow(
        'ignored',
        null,
        `Non-terminal LworxPay event (${classification.providerStatus}) acknowledged.`
      );
      return lworxJsonResponse(200, { ok: true, received: true, ignored: true }, false);
    }

    if (classification.kind === 'completed') {
      const verifiedAmount = parsePositiveIntAmount(
        data.amount ?? payload.amount ?? data.paid_amount ?? payload.paid_amount
      );
      const verifiedCurrency =
        pickFirstString(data.currency, payload.currency) || 'UGX';

      if (!verifiedAmount) {
        const msg = 'Missing or invalid settled amount in LworxPay confirmation webhook.';
        await finalizeWebhookRow('failed', null, msg);
        return lworxJsonResponse(422, { ok: false, error: msg }, false);
      }

      const { data: resultRaw, error: rpcError } = await adminClient.rpc(
        'lworxpay_finalize_payment_and_activate',
        {
          p_lworxpay_reference: lworxpayReference || merchantReference,
          p_verified_amount_ugx: verifiedAmount,
          p_verified_currency: verifiedCurrency,
          p_provider_status: 'completed',
          p_provider_payload: payload,
          p_event_source: 'webhook',
          p_merchant_reference: resolvedMerchantRef,
        }
      );

      if (rpcError) {
        await finalizeWebhookRow('failed', null, rpcError.message);
        const msgLower = rpcError.message.toLowerCase();
        const isTerminalBusinessIgnore =
          msgLower.includes('cancelled') ||
          msgLower.includes('rejected') ||
          msgLower.includes('superseded') ||
          msgLower.includes('already');
        return lworxJsonResponse(isTerminalBusinessIgnore ? 200 : 500, {
          ok: isTerminalBusinessIgnore,
          error: rpcError.message,
        }, false);
      }

      const result = asRecord(resultRaw);
      const paymentRecordId = pickFirstString(result.payment_record_id) || null;
      await finalizeWebhookRow('processed', paymentRecordId);
      return lworxJsonResponse(200, { ok: true, received: true, ...result }, false);
    }

    if (classification.kind === 'failed') {
      const failureReason =
        pickFirstString(
          data.failure_reason,
          data.reason,
          data.message,
          payload.failure_reason,
          payload.reason,
          payload.message
        ) || `LworxPay reported status: ${classification.providerStatus}.`;

      const { data: resultRaw, error: rpcError } = await adminClient.rpc(
        'lworxpay_mark_payment_failed',
        {
          p_reference: lworxpayReference || merchantReference,
          p_provider_status: classification.providerStatus,
          p_failure_reason: failureReason,
          p_provider_payload: payload,
          p_merchant_reference: resolvedMerchantRef,
        }
      );

      if (rpcError) {
        await finalizeWebhookRow('failed', null, rpcError.message);
        return lworxJsonResponse(500, { ok: false, error: rpcError.message }, false);
      }

      const result = asRecord(resultRaw);
      const paymentRecordId = pickFirstString(result.payment_record_id) || null;
      await finalizeWebhookRow('processed', paymentRecordId);
      return lworxJsonResponse(200, { ok: true, received: true, ...result }, false);
    }

    // Reversed or refunded settlement
    const reversalReason =
      pickFirstString(
        data.reversal_reason,
        data.reason,
        data.message,
        payload.reversal_reason,
        payload.reason,
        payload.message
      ) || `LworxPay reported status: ${classification.providerStatus}.`;

    const { data: resultRaw, error: rpcError } = await adminClient.rpc(
      'lworxpay_reverse_payment_and_revoke_membership',
      {
        p_lworxpay_reference: lworxpayReference || merchantReference,
        p_provider_status: classification.providerStatus,
        p_reversal_reason: reversalReason,
        p_provider_payload: payload,
        p_merchant_reference: resolvedMerchantRef,
      }
    );

    if (rpcError) {
      await finalizeWebhookRow('failed', null, rpcError.message);
      const isNonVerifiedReversal = rpcError.message
        .toLowerCase()
        .includes('only a previously verified payment');
      return lworxJsonResponse(isNonVerifiedReversal ? 200 : 500, {
        ok: isNonVerifiedReversal,
        error: rpcError.message,
      }, false);
    }

    const result = asRecord(resultRaw);
    const paymentRecordId = pickFirstString(result.payment_record_id) || null;
    await finalizeWebhookRow('processed', paymentRecordId);
    return lworxJsonResponse(200, { ok: true, received: true, ...result }, false);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected webhook processing error.';
    await finalizeWebhookRow('failed', null, msg);
    return lworxJsonResponse(500, { ok: false, error: msg }, false);
  }
});

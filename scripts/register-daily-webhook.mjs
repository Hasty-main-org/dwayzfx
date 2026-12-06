#!/usr/bin/env node
/**
 * DWAYZ Forex Academy — Idempotent Daily.co Webhook Registration Script
 *
 * Registers or updates Daily's REST API webhook pointing to:
 *   https://dmqkxvxybclbrlpjsrwh.supabase.co/functions/v1/live-classroom-webhook
 *
 * Subscribed events:
 *   - meeting.started
 *   - meeting.ended
 *   - participant.joined
 *   - participant.left
 *
 * Security:
 *   - Never prints, logs, or writes DAILY_API_KEY or DAILY_WEBHOOK_SECRET.
 *   - Uses DAILY_API_KEY from process.env (never hardcoded).
 *   - If DAILY_WEBHOOK_SECRET is omitted from process.env, generates a 32-byte
 *     cryptographically random Base64 secret and—when SUPABASE_ACCESS_TOKEN is
 *     provided—sets DAILY_WEBHOOK_SECRET in Supabase Secrets via Management API
 *     BEFORE calling Daily's POST /v1/webhooks (which sends an immediate signed
 *     {"test":"test"} verification POST to live-classroom-webhook).
 */

import crypto from 'node:crypto';

const PROJECT_REF = 'dmqkxvxybclbrlpjsrwh';
const WEBHOOK_URL = `https://${PROJECT_REF}.supabase.co/functions/v1/live-classroom-webhook`;
const REQUIRED_EVENTS = [
  'meeting.started',
  'meeting.ended',
  'participant.joined',
  'participant.left',
];
const DAILY_API_BASE = 'https://api.daily.co/v1';

function isValidBase64(value) {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const decoded = Buffer.from(trimmed, 'base64');
  return decoded.length >= 16 && decoded.toString('base64') === trimmed;
}

async function ensureSupabaseWebhookSecret(secretBase64, supabaseAccessToken) {
  const resp = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/secrets`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${supabaseAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        {
          name: 'DAILY_WEBHOOK_SECRET',
          value: secretBase64,
        },
      ]),
    }
  );

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(
      `Failed to set DAILY_WEBHOOK_SECRET in Supabase Secrets (HTTP ${resp.status}): ${text.slice(0, 200)}`
    );
  }
}

async function checkSupabaseWebhookSecretExists(supabaseAccessToken) {
  const resp = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/secrets`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${supabaseAccessToken}`,
        Accept: 'application/json',
      },
    }
  );
  if (!resp.ok) return false;
  const rows = await resp.json();
  return (
    Array.isArray(rows) &&
    rows.some((row) => row && row.name === 'DAILY_WEBHOOK_SECRET')
  );
}

async function dailyRequest(path, method, dailyApiKey, body) {
  const resp = await fetch(`${DAILY_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${dailyApiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await resp.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (!resp.ok) {
    const info =
      (parsed && (parsed.info || parsed.error)) ||
      `Daily API error (HTTP ${resp.status})`;
    throw new Error(String(info));
  }

  return parsed;
}

async function main() {
  const dailyApiKey = (process.env.DAILY_API_KEY || '').trim();
  const supabaseAccessToken = (process.env.SUPABASE_ACCESS_TOKEN || '').trim();
  let webhookSecret = (process.env.DAILY_WEBHOOK_SECRET || '').trim();

  if (!dailyApiKey) {
    console.error(
      'Missing DAILY_API_KEY in environment. If DAILY_API_KEY is stored only in Supabase Secrets, configure DAILY_WEBHOOK_SECRET in Supabase first and trigger "Register Daily Webhook" from the Admin Live Classroom Control Room.'
    );
    process.exit(1);
  }

  if (webhookSecret && !isValidBase64(webhookSecret)) {
    console.error(
      'DAILY_WEBHOOK_SECRET must be a valid Base64-encoded secret (at least 16 decoded bytes).'
    );
    process.exit(1);
  }

  if (!webhookSecret) {
    if (!supabaseAccessToken) {
      console.error(
        'DAILY_WEBHOOK_SECRET is not set and SUPABASE_ACCESS_TOKEN is missing, so this script cannot push a newly generated secret to Supabase Secrets. Provide DAILY_WEBHOOK_SECRET or SUPABASE_ACCESS_TOKEN.'
      );
      process.exit(1);
    }

    const alreadyExistsInSupabase =
      await checkSupabaseWebhookSecretExists(supabaseAccessToken);
    if (alreadyExistsInSupabase) {
      console.error(
        'DAILY_WEBHOOK_SECRET already exists in Supabase Secrets, and Supabase does not allow reading existing secret values. Either provide the matching DAILY_WEBHOOK_SECRET in env or register via the Admin Live Classroom Control Room.'
      );
      process.exit(1);
    }

    webhookSecret = crypto.randomBytes(32).toString('base64');
    await ensureSupabaseWebhookSecret(webhookSecret, supabaseAccessToken);
    console.log(
      'Generated a fresh 32-byte Base64 DAILY_WEBHOOK_SECRET and saved it to Supabase Edge Function Secrets.'
    );
  } else if (supabaseAccessToken) {
    await ensureSupabaseWebhookSecret(webhookSecret, supabaseAccessToken);
    console.log(
      'Synchronized DAILY_WEBHOOK_SECRET with Supabase Edge Function Secrets.'
    );
  }

  const listPayload = await dailyRequest('/webhooks', 'GET', dailyApiKey);
  const existingList = Array.isArray(listPayload)
    ? listPayload
    : Array.isArray(listPayload?.data)
      ? listPayload.data
      : [];

  const existing = existingList.find(
    (item) =>
      typeof item?.url === 'string' &&
      item.url.trim().replace(/\/+$/, '') === WEBHOOK_URL
  );

  let result;
  let actionTaken;

  if (existing && existing.uuid) {
    const currentEvents = Array.isArray(existing.eventTypes)
      ? existing.eventTypes
      : [];
    const eventsMatch =
      REQUIRED_EVENTS.every((ev) => currentEvents.includes(ev)) &&
      currentEvents.length === REQUIRED_EVENTS.length;
    const hmacMatches =
      typeof existing.hmac === 'string' &&
      existing.hmac.trim() === webhookSecret;
    const isActive =
      typeof existing.state === 'string' &&
      existing.state.toUpperCase() === 'ACTIVE';

    if (eventsMatch && hmacMatches && isActive) {
      result = existing;
      actionTaken = 'already_configured';
    } else {
      result = await dailyRequest(
        `/webhooks/${encodeURIComponent(existing.uuid)}`,
        'POST',
        dailyApiKey,
        {
          url: WEBHOOK_URL,
          eventTypes: REQUIRED_EVENTS,
          hmac: webhookSecret,
        }
      );
      actionTaken = 'updated';
    }
  } else {
    result = await dailyRequest('/webhooks', 'POST', dailyApiKey, {
      url: WEBHOOK_URL,
      eventTypes: REQUIRED_EVENTS,
      hmac: webhookSecret,
    });
    actionTaken = 'created';
  }

  // Strictly report non-secret metadata only
  console.log(
    JSON.stringify(
      {
        ok: true,
        actionTaken,
        uuid: result?.uuid ?? null,
        state: result?.state ?? null,
        url: result?.url ?? WEBHOOK_URL,
        eventTypes: result?.eventTypes ?? REQUIRED_EVENTS,
        failedCount: result?.failedCount ?? 0,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(
    'Daily webhook registration failed:',
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});

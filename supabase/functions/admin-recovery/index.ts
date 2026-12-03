/**
 * DWAYZ Forex Academy — Secure First-Administrator Password Recovery Edge Function
 *
 * File: supabase/functions/admin-recovery/index.ts
 *
 * Security Guarantees:
 *   1. Uses SUPABASE_SERVICE_ROLE_KEY strictly server-side from Edge Function secrets.
 *   2. Requires a dedicated server-side secret header (`x-admin-recovery-secret`)
 *      verified in constant time against `ADMIN_RECOVERY_SECRET`.
 *   3. Accepts recovery requests ONLY for the predefined initial administrator email
 *      (`INITIAL_ADMIN_EMAIL`, defaulting to `hasty0joel@gmail.com`).
 *   4. Verifies in PostgreSQL (`public.profiles`) that the target account already holds
 *      `role = 'admin'` and `approval_status = 'approved'`, without modifying role,
 *      approval status, or global email-confirmation rules.
 *   5. Initiates password recovery via Supabase Auth email delivery (`resetPasswordForEmail`)
 *      and NEVER returns or logs `SUPABASE_SERVICE_ROLE_KEY`, recovery tokens, or action links.
 *   6. Never provides an unauthenticated password-setting endpoint.
 *
 * Required Edge Function Secrets:
 *   - SUPABASE_URL                  (provided automatically by Supabase runtime)
 *   - SUPABASE_SERVICE_ROLE_KEY     (Edge Function secret — NEVER expose to browser)
 *   - ADMIN_RECOVERY_SECRET         (strong random secret >= 24 chars, e.g. `openssl rand -hex 32`)
 *   - INITIAL_ADMIN_EMAIL           (optional; defaults to `hasty0joel@gmail.com`)
 *   - ALLOWED_RECOVERY_ORIGINS      (comma-separated allowed app origins for `/reset-password`)
 */

import { createClient } from '@supabase/supabase-js';

const DEFAULT_INITIAL_ADMIN_EMAIL = 'hasty0joel@gmail.com';
const MIN_RECOVERY_SECRET_LENGTH = 24;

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

function timingSafeEqualString(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);

  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    const x = i < aBytes.length ? aBytes[i] : 0;
    const y = i < bBytes.length ? bBytes[i] : 0;
    diff |= x ^ y;
  }
  return diff === 0;
}

function resolveSafeRedirectUrl(
  requestedRedirect: unknown,
  allowedOriginsRaw: string
): { ok: true; redirectTo?: string } | { ok: false; error: string } {
  const allowedOrigins = allowedOriginsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (typeof requestedRedirect !== 'string' || requestedRedirect.trim() === '') {
    if (allowedOrigins.length > 0) {
      return { ok: true, redirectTo: `${allowedOrigins[0]}/reset-password` };
    }
    return { ok: true, redirectTo: undefined };
  }

  let parsed: URL;
  try {
    parsed = new URL(requestedRedirect.trim());
  } catch {
    return { ok: false, error: 'Invalid redirectTo URL.' };
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return { ok: false, error: 'redirectTo must use HTTPS.' };
  }

  if (allowedOrigins.length === 0) {
    return {
      ok: false,
      error:
        'ALLOWED_RECOVERY_ORIGINS secret must be configured before specifying redirectTo.',
    };
  }

  if (!allowedOrigins.includes(parsed.origin)) {
    return { ok: false, error: 'redirectTo origin is not in ALLOWED_RECOVERY_ORIGINS.' };
  }

  return { ok: true, redirectTo: `${parsed.origin}/reset-password` };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const expectedSecret = Deno.env.get('ADMIN_RECOVERY_SECRET')?.trim() ?? '';
  const initialAdminEmail = (
    Deno.env.get('INITIAL_ADMIN_EMAIL')?.trim() || DEFAULT_INITIAL_ADMIN_EMAIL
  ).toLowerCase();
  const allowedOriginsRaw = Deno.env.get('ALLOWED_RECOVERY_ORIGINS')?.trim() ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(503, {
      ok: false,
      error: 'Server recovery configuration is incomplete.',
    });
  }

  if (expectedSecret.length < MIN_RECOVERY_SECRET_LENGTH) {
    return jsonResponse(503, {
      ok: false,
      error: 'ADMIN_RECOVERY_SECRET is not configured with sufficient length.',
    });
  }

  const providedSecret = req.headers.get('x-admin-recovery-secret')?.trim() ?? '';
  if (!providedSecret || !timingSafeEqualString(providedSecret, expectedSecret)) {
    return jsonResponse(401, {
      ok: false,
      error: 'Unauthorized recovery request.',
    });
  }

  let payload: { email?: unknown; redirectTo?: unknown };
  try {
    payload = (await req.json()) as { email?: unknown; redirectTo?: unknown };
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  const requestedEmail =
    typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';

  if (!requestedEmail || requestedEmail !== initialAdminEmail) {
    return jsonResponse(403, {
      ok: false,
      error:
        'Password recovery via this endpoint is restricted strictly to the predefined initial administrator email.',
    });
  }

  const redirectCheck = resolveSafeRedirectUrl(payload.redirectTo, allowedOriginsRaw);
  if (!redirectCheck.ok) {
    return jsonResponse(400, { ok: false, error: redirectCheck.error });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Verify the account already holds approved admin status without altering DB state.
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('id, email, role, approval_status')
    .ilike('email', initialAdminEmail)
    .maybeSingle();

  if (profileError || !profile) {
    return jsonResponse(404, {
      ok: false,
      error: 'Initial administrator profile was not found.',
    });
  }

  if (profile.role !== 'admin' || profile.approval_status !== 'approved') {
    return jsonResponse(403, {
      ok: false,
      error: 'Target profile is not an approved administrator.',
    });
  }

  const { data: authUserData, error: authUserError } =
    await adminClient.auth.admin.getUserById(profile.id);

  if (authUserError || !authUserData?.user) {
    return jsonResponse(404, {
      ok: false,
      error: 'Corresponding Supabase Auth user was not found.',
    });
  }

  if (!authUserData.user.email_confirmed_at) {
    return jsonResponse(409, {
      ok: false,
      error:
        'Administrator email address is not confirmed yet. Complete email verification before requesting recovery.',
    });
  }

  // Initiate standard Supabase Auth password recovery email delivery.
  // Never returns or logs recovery tokens or action links.
  const { error: resetError } = await adminClient.auth.resetPasswordForEmail(
    authUserData.user.email ?? initialAdminEmail,
    redirectCheck.redirectTo
      ? { redirectTo: redirectCheck.redirectTo }
      : undefined
  );

  if (resetError) {
    return jsonResponse(502, {
      ok: false,
      error: resetError.message || 'Failed to initiate Supabase password recovery email.',
    });
  }

  return jsonResponse(200, {
    ok: true,
    message:
      'Password recovery email initiated for the initial administrator account. Check the administrator inbox to continue at /reset-password.',
  });
});

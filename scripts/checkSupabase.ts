import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

// Load `.env.local` first (matching Vite local precedence), then `.env`
const localEnvPath = path.resolve(process.cwd(), '.env.local');
const baseEnvPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(localEnvPath)) {
  config({ path: localEnvPath });
}
if (fs.existsSync(baseEnvPath)) {
  config({ path: baseEnvPath });
}

const rawUrl = process.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawKey =
  (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_ANON_KEY
  )?.trim() ?? '';

function isValidUrl(val: string): boolean {
  if (!val) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isUsableKey(val: string): boolean {
  if (!val) return false;
  if (val.startsWith('[') && val.endsWith(']')) return false;
  return val.length >= 16;
}

async function runConnectionCheck(): Promise<void> {
  const urlConfigured = isValidUrl(rawUrl);
  const keyConfigured = isUsableKey(rawKey);

  if (!urlConfigured || !keyConfigured) {
    console.log(
      JSON.stringify(
        {
          status: 'unconfigured',
          urlConfigured,
          keyConfigured,
          reachable: false,
          message:
            'Add a valid VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local (or Vercel environment variables) to verify live connectivity.',
        },
        null,
        2
      )
    );
    return;
  }

  try {
    const client = createClient(rawUrl, rawKey, {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.getSession();
    if (error) {
      console.log(
        JSON.stringify(
          {
            status: 'unreachable',
            urlConfigured: true,
            keyConfigured: true,
            reachable: false,
            message: 'Client initialized, but Auth session check returned an error.',
          },
          null,
          2
        )
      );
      process.exitCode = 1;
      return;
    }

    const healthEndpoint = new URL('/auth/v1/health', rawUrl).toString();
    const res = await fetch(healthEndpoint, {
      method: 'GET',
      headers: { apikey: rawKey },
      signal: AbortSignal.timeout(6000),
    });

    console.log(
      JSON.stringify(
        {
          status: res.ok ? 'connected' : 'unreachable',
          urlConfigured: true,
          keyConfigured: true,
          reachable: res.ok,
          httpStatus: res.status,
          message: res.ok
            ? 'Supabase project Auth endpoint is reachable and accepted the configured publishable key.'
            : 'Supabase project responded unexpectedly. Check publishable key.',
        },
        null,
        2
      )
    );
    if (!res.ok) process.exitCode = 1;
  } catch {
    console.log(
      JSON.stringify(
        {
          status: 'unreachable',
          urlConfigured: true,
          keyConfigured: true,
          reachable: false,
          message: 'Network error while checking Supabase Auth health endpoint.',
        },
        null,
        2
      )
    );
    process.exitCode = 1;
  }
}

void runConnectionCheck();

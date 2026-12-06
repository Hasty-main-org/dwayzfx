/**
 * DWAYZ Forex Academy — Live Classroom Shared Security & Google Meet Helpers
 */

export interface ValidatedGoogleMeetUrl {
  normalizedUrl: string;
  meetCode: string;
}

const STANDARD_MEET_CODE_REGEX = /^\/([a-z]{3,4}-[a-z]{3,5}-[a-z]{3,4})$/i;
const LOOKUP_MEET_CODE_REGEX = /^\/lookup\/([a-z0-9][a-z0-9_-]{2,63})$/i;
const RESERVED_MEET_PATHS = new Set([
  '',
  '/',
  '/new',
  '/landing',
  '/calling',
  '/about',
  '/pricing',
  '/support',
]);

export function validateGoogleMeetUrl(
  rawInput: unknown
): { ok: true; value: ValidatedGoogleMeetUrl } | { ok: false; error: string } {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Google Meet link is required.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a valid Google Meet link.' };
  }

  if (trimmed.length > 500 || /\s/.test(trimmed)) {
    return { ok: false, error: 'Google Meet link contains invalid whitespace or length.' };
  }

  // Reject dangerous or non-HTTPS schemes explicitly
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https:\/\//i.test(trimmed)) {
    return {
      ok: false,
      error: 'Google Meet link must start with https://meet.google.com/.',
    };
  }

  const candidate = /^https:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Enter a valid Google Meet URL (e.g. https://meet.google.com/abc-defg-hij).' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Google Meet link must use HTTPS.' };
  }

  if (parsed.hostname.toLowerCase() !== 'meet.google.com') {
    return {
      ok: false,
      error: 'Only official meet.google.com meeting URLs are allowed.',
    };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return {
      ok: false,
      error: 'Google Meet URL cannot include credentials or a custom port.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (RESERVED_MEET_PATHS.has(cleanPath.toLowerCase())) {
    return {
      ok: false,
      error: 'Enter the full Google Meet session link including the meeting code (e.g. https://meet.google.com/abc-defg-hij).',
    };
  }

  const standardMatch = cleanPath.match(STANDARD_MEET_CODE_REGEX);
  if (standardMatch) {
    const meetCode = standardMatch[1].toLowerCase();
    return {
      ok: true,
      value: {
        normalizedUrl: `https://meet.google.com/${meetCode}`,
        meetCode,
      },
    };
  }

  const lookupMatch = cleanPath.match(LOOKUP_MEET_CODE_REGEX);
  if (lookupMatch) {
    const meetCode = lookupMatch[1];
    return {
      ok: true,
      value: {
        normalizedUrl: `https://meet.google.com/lookup/${meetCode}`,
        meetCode: `lookup/${meetCode}`,
      },
    };
  }

  return {
    ok: false,
    error: 'Invalid Google Meet link format. Use a link like https://meet.google.com/abc-defg-hij.',
  };
}

const DEFAULT_ALLOWED_ORIGIN_PATTERNS: RegExp[] = [
  /^https:\/\/(?:[a-z0-9-]+\.)?dwayzfx\.com$/i,
  /^http:\/\/localhost(?::\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/i,
  /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i,
  /^https:\/\/[a-z0-9-]+\.aistudio\.google\.com$/i,
  /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/i,
  /^https:\/\/[a-z0-9-]+\.usercontent\.goog$/i,
];

function isAllowedOrigin(origin: string): boolean {
  const customRaw = Deno.env.get('ALLOWED_CLASSROOM_ORIGINS')?.trim() ?? '';
  if (customRaw) {
    const allowedSet = customRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowedSet.includes(origin.toLowerCase())) {
      return true;
    }
  }
  return DEFAULT_ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin));
}

export function buildClassroomCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin')?.trim() ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };

  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

export function classroomJsonResponse(
  req: Request,
  status: number,
  body: Record<string, unknown>,
  withCors = true
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...(withCors ? buildClassroomCorsHeaders(req) : {}),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function extractBearerToken(req: Request): string {
  const authHeader =
    req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

export function isValidUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.trim()
    )
  );
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function sanitizeSlugSegment(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'class'
  );
}

export function buildClassroomSessionKey(packageCode: string, meetCode: string): string {
  const pkgSlug = sanitizeSlugSegment(packageCode.replace(/_/g, '-'));
  const meetSlug = sanitizeSlugSegment(meetCode);
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `gmeet-${pkgSlug}-${meetSlug}-${suffix}`.slice(0, 110);
}

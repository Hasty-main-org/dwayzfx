/**
 * DWAYZ Forex Academy — Live Classroom Shared Security Helpers
 */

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

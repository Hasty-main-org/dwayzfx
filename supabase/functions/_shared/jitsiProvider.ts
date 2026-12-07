/**
 * DWAYZ Forex Academy — Replaceable Jitsi Meet Video Provider
 *
 * Isolates room generation and join credential issuance behind a clean
 * interface so public meet.jit.si testing can be replaced by a self-hosted
 * JWT-authenticated Jitsi deployment or Jitsi as a Service (JaaS / 8x8.vc)
 * in production without modifying Edge Function handlers or frontend UI.
 */

export interface CreatedLiveRoom {
  provider: 'jitsi';
  domain: string;
  roomName: string;
  roomUrl: string;
  expiresAtEpoch: number;
}

export interface JoinStageCredentials {
  provider: 'jitsi';
  domain: string;
  roomName: string;
  jwt: string | null;
  expiresAtEpoch: number;
}

export interface LiveClassroomVideoProvider {
  readonly providerName: 'jitsi';
  createRoom(params: {
    packageCode: string;
    expiresAtEpoch: number;
  }): CreatedLiveRoom;
  issueJoinCredentials(params: {
    roomName: string;
    domain?: string;
    userId: string;
    userName: string;
    isModerator: boolean;
    expiresAtEpoch: number;
  }): Promise<JoinStageCredentials>;
}

const DEFAULT_PUBLIC_JITSI_DOMAIN = 'meet.jit.si';
const VALID_HOSTNAME_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function resolveConfiguredJitsiDomain(): string {
  const configured = Deno.env.get('JITSI_DOMAIN')?.trim().toLowerCase() ?? '';
  if (configured && VALID_HOSTNAME_REGEX.test(configured)) {
    return configured;
  }
  return DEFAULT_PUBLIC_JITSI_DOMAIN;
}

function sanitizePackageSlug(packageCode: string): string {
  return (
    packageCode
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'class'
  );
}

export function extractJitsiEndpointDetails(
  roomUrl: string,
  providerRoomId?: string | null,
  fallbackRoomName?: string | null
): { domain: string; roomName: string } | null {
  try {
    const parsed = new URL(roomUrl);
    if (parsed.protocol !== 'https:' || !VALID_HOSTNAME_REGEX.test(parsed.hostname)) {
      return null;
    }
    const cleanRoom = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!cleanRoom || !/^[a-z0-9_-]{8,120}$/i.test(cleanRoom)) {
      return null;
    }
    const domain =
      providerRoomId && VALID_HOSTNAME_REGEX.test(providerRoomId.trim())
        ? providerRoomId.trim().toLowerCase()
        : parsed.hostname.toLowerCase();
    return {
      domain,
      roomName: cleanRoom,
    };
  } catch {
    if (fallbackRoomName && /^[a-z0-9_-]{8,120}$/i.test(fallbackRoomName.trim())) {
      return {
        domain: resolveConfiguredJitsiDomain(),
        roomName: fallbackRoomName.trim(),
      };
    }
    return null;
  }
}

export class JitsiVideoProvider implements LiveClassroomVideoProvider {
  readonly providerName = 'jitsi' as const;
  private readonly domain: string;

  constructor(domain: string) {
    this.domain = domain;
  }

  createRoom(params: {
    packageCode: string;
    expiresAtEpoch: number;
  }): CreatedLiveRoom {
    const pkgSlug = sanitizePackageSlug(params.packageCode.replace(/_/g, '-'));
    const entropy = crypto.randomUUID().replace(/-/g, '');
    const roomName = `dwayz-${pkgSlug}-${entropy}`.slice(0, 96);
    const roomUrl = `https://${this.domain}/${roomName}`;

    return {
      provider: 'jitsi',
      domain: this.domain,
      roomName,
      roomUrl,
      expiresAtEpoch: params.expiresAtEpoch,
    };
  }

  async issueJoinCredentials(params: {
    roomName: string;
    domain?: string;
    userId: string;
    userName: string;
    isModerator: boolean;
    expiresAtEpoch: number;
  }): Promise<JoinStageCredentials> {
    const targetDomain =
      params.domain && VALID_HOSTNAME_REGEX.test(params.domain)
        ? params.domain
        : this.domain;

    // Public meet.jit.si does not accept client-verified custom JWTs.
    // To enable production JWT enforcement (self-hosted Jitsi / JaaS 8x8.vc),
    // sign and return an RS256/HS256 token here using server-side secrets.
    return {
      provider: 'jitsi',
      domain: targetDomain,
      roomName: params.roomName,
      jwt: null,
      expiresAtEpoch: params.expiresAtEpoch,
    };
  }
}

export function createJitsiVideoProvider(): LiveClassroomVideoProvider {
  return new JitsiVideoProvider(resolveConfiguredJitsiDomain());
}

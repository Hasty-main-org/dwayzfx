const SENDER_COLOR_CLASSES = [
  'text-[#53BDEB]',
  'text-[#34D399]',
  'text-[#F472B6]',
  'text-[#FBBF24]',
  'text-[#A78BFA]',
  'text-[#FB923C]',
] as const;

export function getSenderColorClass(senderId: string, isAdmin: boolean): string {
  if (isAdmin) return 'text-[#F4BE2C]';
  let hash = 0;
  for (let i = 0; i < senderId.length; i += 1) {
    hash = (hash * 31 + senderId.charCodeAt(i)) >>> 0;
  }
  return SENDER_COLOR_CLASSES[hash % SENDER_COLOR_CLASSES.length];
}

export function parseSafeTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  let normalized = iso.trim();
  if (!normalized) return 0;

  let ms = Date.parse(normalized);
  if (!Number.isNaN(ms)) return ms;

  // Normalize PostgreSQL space-separated timestamps & microsecond offsets for older mobile WebViews/Safari
  normalized = normalized
    .replace(' ', 'T')
    .replace(/\.(\d{3})\d+/, '.$1')
    .replace(/\+00(:00)?$/, 'Z');
  ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatWhatsAppTime(iso: string | null | undefined): string {
  const ms = parseSafeTimestampMs(iso);
  if (!ms) return '--:--';
  const d = new Date(ms);
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function getMessageDayKey(iso: string | null | undefined): string {
  const ms = parseSafeTimestampMs(iso);
  if (!ms) return 'unknown';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatWhatsAppDateLabel(iso: string | null | undefined): string {
  const ms = parseSafeTimestampMs(iso);
  if (!ms) return 'Recent';
  const d = new Date(ms);

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const msgKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  if (msgKey === todayKey) return 'Today';
  if (msgKey === yesterdayKey) return 'Yesterday';

  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function getRoomInitials(name: string | null | undefined): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'DW';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export interface ChatMessageComparable {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  moderation_status?: string;
}

export function mergeChatMessagesChronologically<T extends ChatMessageComparable>(
  current: T[],
  incoming: T[],
  options?: { visibleOnly?: boolean; replaceFromServer?: boolean }
): T[] {
  const visibleOnly = Boolean(options?.visibleOnly);
  const replaceFromServer = Boolean(options?.replaceFromServer);
  const byId = new Map<string, T>();

  if (!replaceFromServer) {
    for (const msg of current) {
      if (!visibleOnly || msg.moderation_status === 'visible') {
        byId.set(msg.id, msg);
      }
    }
  } else {
    // Keep any still-pending optimistic local messages until confirmed on server
    for (const msg of current) {
      if (msg.id.startsWith('optimistic-') || msg.id.startsWith('opt-')) {
        byId.set(msg.id, msg);
      }
    }
  }

  for (const msg of incoming) {
    if (visibleOnly && msg.moderation_status !== 'visible') {
      byId.delete(msg.id);
      continue;
    }

    // Deduplicate against optimistic temporary row for the same sender + text
    for (const [existingId, existing] of byId.entries()) {
      if (
        (existingId.startsWith('optimistic-') || existingId.startsWith('opt-')) &&
        existing.sender_id === msg.sender_id &&
        existing.body === msg.body
      ) {
        byId.delete(existingId);
      }
    }

    byId.set(msg.id, msg);
  }

  return Array.from(byId.values()).sort((a, b) => {
    const diff = parseSafeTimestampMs(a.created_at) - parseSafeTimestampMs(b.created_at);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

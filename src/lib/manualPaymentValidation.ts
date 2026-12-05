export type ManualMobileMoneyNetwork = 'mtn_momo' | 'airtel_money';

export function inspectUgandaPhoneInput(rawPhone: string): {
  valid: boolean;
  normalized: string;
  carrierLabel: string | null;
  inferredNetwork: ManualMobileMoneyNetwork | null;
  error: string | null;
} {
  const compact = String(rawPhone ?? '').replace(/[\s\-()]/g, '').trim();
  if (!compact) {
    return {
      valid: false,
      normalized: '',
      carrierLabel: null,
      inferredNetwork: null,
      error: 'Enter your MTN or Airtel Uganda mobile money number.',
    };
  }

  let normalized = compact;
  if (compact.startsWith('07') && compact.length === 10) {
    normalized = `+256${compact.slice(1)}`;
  } else if (compact.startsWith('2567') && compact.length === 12) {
    normalized = `+${compact}`;
  } else if (compact.startsWith('+25607') && compact.length === 14) {
    normalized = `+256${compact.slice(5)}`;
  }

  if (!/^\+2567\d{8}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      carrierLabel: null,
      inferredNetwork: null,
      error: 'Use a valid Ugandan mobile money number (+2567XXXXXXXX or 07XXXXXXXX).',
    };
  }

  const prefix = normalized.slice(4, 6);
  const inferredNetwork: ManualMobileMoneyNetwork | null = ['76', '77', '78', '79'].includes(prefix)
    ? 'mtn_momo'
    : ['70', '74', '75'].includes(prefix)
      ? 'airtel_money'
      : null;
  const carrierLabel =
    inferredNetwork === 'mtn_momo'
      ? 'MTN Mobile Money'
      : inferredNetwork === 'airtel_money'
        ? 'Airtel Money'
        : 'Mobile Money (UG)';

  return { valid: true, normalized, carrierLabel, inferredNetwork, error: null };
}

export function normalizeManualTransactionId(rawTxId: string): {
  valid: boolean;
  normalized: string;
  error: string | null;
} {
  const cleaned = String(rawTxId ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();

  if (!cleaned || cleaned.length < 4 || cleaned.length > 80) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Transaction ID must be 4 to 80 characters from your MTN or Airtel SMS confirmation.',
    };
  }

  if (!/^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Transaction ID may only contain letters, numbers, dots, hyphens, or underscores.',
    };
  }

  return { valid: true, normalized: cleaned, error: null };
}

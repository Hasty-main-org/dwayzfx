/**
 * Shared validation and normalization helpers for DWAYZ Forex Academy
 * manual MTN Mobile Money & Airtel Money merchant payments.
 */

export type ManualPaymentNetwork = 'mtn_momo' | 'airtel_money';

export function normalizeUgandaPhone(rawPhone: string):
  | { ok: true; phone: string; inferredNetwork: ManualPaymentNetwork | null }
  | { ok: false; error: string } {
  const compact = String(rawPhone ?? '').replace(/[\s\-()]/g, '').trim();
  if (!compact) {
    return {
      ok: false,
      error: 'Enter the MTN or Airtel Uganda phone number used for payment.',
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
      ok: false,
      error:
        'Use a valid Ugandan phone number (e.g. 077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX).',
    };
  }

  const prefix = normalized.slice(4, 6);
  const inferredNetwork: ManualPaymentNetwork | null = ['76', '77', '78', '79'].includes(prefix)
    ? 'mtn_momo'
    : ['70', '74', '75'].includes(prefix)
      ? 'airtel_money'
      : null;

  return { ok: true, phone: normalized, inferredNetwork };
}

export function normalizeManualTransactionId(rawTxId: string):
  | { ok: true; transactionId: string }
  | { ok: false; error: string } {
  const cleaned = String(rawTxId ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();

  if (!cleaned || cleaned.length < 4 || cleaned.length > 80) {
    return {
      ok: false,
      error: 'Transaction ID must be 4 to 80 characters from your MTN/Airtel SMS confirmation.',
    };
  }

  if (!/^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Transaction ID may only contain letters, numbers, dots, hyphens, or underscores.',
    };
  }

  return { ok: true, transactionId: cleaned };
}

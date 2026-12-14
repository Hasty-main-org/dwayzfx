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
      error:
        'Use a valid Ugandan phone number (e.g. 077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX).',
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

export interface ExtractedSmsPaymentDetails {
  transactionId: string | null;
  payerPhone: string | null;
  detectedNetwork: ManualMobileMoneyNetwork | null;
}

export function extractMobileMoneySmsDetails(
  rawText: string,
  expectedMerchantCode?: string
): ExtractedSmsPaymentDetails {
  const text = String(rawText ?? '').trim();
  if (!text) {
    return { transactionId: null, payerPhone: null, detectedNetwork: null };
  }

  const merchantNormalized = (expectedMerchantCode ?? '')
    .replace(/[\s\-()]/g, '')
    .toUpperCase();
  const merchantPhoneCheck = merchantNormalized
    ? inspectUgandaPhoneInput(merchantNormalized)
    : null;

  // 1. Extract Ugandan payer phone number (excluding merchant code if it resembles a phone number)
  let payerPhone: string | null = null;
  let detectedNetwork: ManualMobileMoneyNetwork | null = null;

  const phoneRegex =
    /(?:\+?256[\s-]?0?7\d{2}[\s-]?\d{3}[\s-]?\d{3}|\b07\d{2}[\s-]?\d{3}[\s-]?\d{3})\b/g;
  const phoneMatches: Array<{ value: string; index: number; network: ManualMobileMoneyNetwork | null }> = [];
  for (const match of text.matchAll(phoneRegex)) {
    const inspected = inspectUgandaPhoneInput(match[0]);
    if (!inspected.valid) continue;
    if (
      merchantPhoneCheck?.valid &&
      inspected.normalized === merchantPhoneCheck.normalized
    ) {
      continue;
    }
    phoneMatches.push({
      value: inspected.normalized,
      index: match.index ?? 0,
      network: inspected.inferredNetwork,
    });
  }

  if (phoneMatches.length > 0) {
    // Prefer a match preceded by "from", "by", or "sender" over "to"
    const preferred =
      phoneMatches.find((m) => {
        const before = text.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
        return /\b(from|by|sender|payer)\b/.test(before);
      }) ?? phoneMatches[0];
    payerPhone = preferred.value;
    detectedNetwork = preferred.network;
  }

  // 2. Extract Transaction ID
  let transactionId: string | null = null;
  const isNotMerchantOrPhone = (candidate: string): boolean => {
    if (!candidate) return false;
    if (merchantNormalized && candidate === merchantNormalized) return false;
    const phoneAttempt = inspectUgandaPhoneInput(candidate);
    if (phoneAttempt.valid) return false;
    return true;
  };

  // Priority A: Explicit labeled Transaction ID in MTN/Airtel SMS
  const labeledTxPatterns = [
    /(?:financial\s+transaction\s+id|transaction\s+id|trans(?:action)?\s*id|txn\s*id|tid|tx\s*id|receipt\s*(?:no|id|#)|ref(?:erence)?\s*(?:no|id|#)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9._-]{3,78}[A-Z0-9])/gi,
    /\bID\s*[:#-]\s*([A-Z0-9][A-Z0-9._-]{3,78}[A-Z0-9])/gi,
  ];

  for (const pattern of labeledTxPatterns) {
    for (const match of text.matchAll(pattern)) {
      const check = normalizeManualTransactionId(match[1]);
      if (check.valid && isNotMerchantOrPhone(check.normalized)) {
        transactionId = check.normalized;
        break;
      }
    }
    if (transactionId) break;
  }

  // Priority B: Airtel dotted TX ID (e.g. MP261205.1422.A81920)
  if (!transactionId) {
    const airtelMatch = text.match(/\b([A-Z]{2}\d{6}\.\d{4}\.[A-Z0-9]+)\b/i);
    if (airtelMatch) {
      const check = normalizeManualTransactionId(airtelMatch[1]);
      if (check.valid && isNotMerchantOrPhone(check.normalized)) {
        transactionId = check.normalized;
        detectedNetwork = detectedNetwork ?? 'airtel_money';
      }
    }
  }

  // Priority C: Standalone numeric/alphanumeric TX token (excluding UGX amounts & phone numbers)
  if (!transactionId) {
    const tokenRegex = /\b([A-Z0-9][A-Z0-9._-]{5,30}[A-Z0-9])\b/gi;
    for (const match of text.matchAll(tokenRegex)) {
      const idx = match.index ?? 0;
      const before = text.slice(Math.max(0, idx - 12), idx).toLowerCase();
      if (/\b(ugx|ush|amount|bal|balance|fee|charge)\b/.test(before)) continue;
      if (!/\d/.test(match[1])) continue;
      const check = normalizeManualTransactionId(match[1]);
      if (check.valid && isNotMerchantOrPhone(check.normalized)) {
        transactionId = check.normalized;
        break;
      }
    }
  }

  if (!detectedNetwork) {
    const lower = text.toLowerCase();
    if (lower.includes('mtn') || lower.includes("y'ello") || lower.includes('momo')) {
      detectedNetwork = 'mtn_momo';
    } else if (lower.includes('airtel')) {
      detectedNetwork = 'airtel_money';
    }
  }

  return { transactionId, payerPhone, detectedNetwork };
}

export function getLearnerSafePaymentIssueSummary(payment: {
  provider?: string;
  verification_status: string;
  rejection_reason?: string;
  failure_reason?: string;
}): string | null {
  if (payment.provider === 'lworxpay') {
    if (payment.verification_status === 'reversed') {
      return 'This payment was reversed and course access was revoked.';
    }
    if (payment.verification_status === 'cancelled') {
      return 'Mobile money checkout was cancelled before completion. You can pay using our merchant code anytime.';
    }
    if (payment.verification_status === 'failed' || payment.verification_status === 'rejected') {
      return "We're unable to complete your mobile money payment automatically. You can continue securely using our merchant-code payment option.";
    }
    return null;
  }

  return payment.rejection_reason || payment.failure_reason || null;
}



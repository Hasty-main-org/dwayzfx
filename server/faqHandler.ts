import {
  buildVerifiedDwayzReply,
  DWAYZ_WHATSAPP_URL,
} from '../src/utils/dwayzFaqResponder';

const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';
const DEFAULT_HF_MODEL = 'meta-llama/Llama-3.1-8B-Instruct:fastest';
const MAX_MESSAGES = 10;
const MAX_CONTENT_LENGTH = 600;
const UPSTREAM_TIMEOUT_MS = 12_000;

export const WHATSAPP_COMMUNITY_URL = DWAYZ_WHATSAPP_URL;

export interface IncomingChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface FaqResponsePayload {
  reply: string;
  model: string;
  source: 'huggingface' | 'dwayz-faq';
}

export class FaqRequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'FaqRequestError';
  }
}

const SYSTEM_PROMPT = `You are the official DWAYZ Forex Academy FAQ Assistant.
Your job is to answer prospective and current learners' questions accurately, concisely, and warmly using ONLY verified academy facts below.

VERIFIED ACADEMY FACTS:
- Brand: DWAYZ Forex Academy | Tagline: "Learn • Grow • Excel" | Slogan: "Learn Today, Lead Tomorrow."
- Official Vision: "To become a leading centre of excellence in forex education, empowering a new generation of knowledgeable, disciplined and confident traders who achieve financial independence through skill, patience and continuous learning."
- Course Pricing Tiers (Ugandan Shillings - UGX):
  1. Free Course (UGX 0): Foundational introduction covering Forex basics, currency pairs, chart reading fundamentals, candlestick literacy, and essential risk awareness.
  2. Psychological Part (UGX 100,000): Dedicated trading psychology training covering emotional neutrality, patience, controlling FOMO/revenge trading, routine discipline, and preparing to log trades thoughtfully with a Demo Account and Trading Journal.
  3. Full Course (UGX 200,000): Complete 9-module structured curriculum covering (01) Forex Foundations, (02) Chart Fundamentals, (03) Candlestick Analysis, (04) Market Structure, (05) Support & Resistance, (06) Supply & Demand, (07) Fair Value Gaps, (08) Risk Management, and (09) Trading Psychology, paired with Demo Account practice and Trading Journal workflow guidance.
- Learning Approach: 5-step progression — Learn, Understand, Practice, Evaluate, Improve — plus a 10-stage curriculum path from Foundations to Trading Psychology.
- Study Resources Available on the Site: Forex Notes, Chart Illustrations, interactive Trading Checklists, Risk Management drawdown math tables, searchable Glossary, and Practice Materials.
- Roadmap (Demo Account & Trading Journal): Practice Demo Account simulation and structured Trading Journal logging are part of the academy's upcoming interactive student workspace (first backed by browser storage, then synced with Supabase accounts in a later phase).
- Live Markets & Community: Learners can join the DWAYZ WhatsApp Community to follow market discussions, talk to experienced traders, and make friends at: ${WHATSAPP_COMMUNITY_URL}
- Contact: Learners with enrollment or general inquiries can use the Contact page form or join the WhatsApp Community directly.

STRICT GUARDRAILS:
1. Never give financial advice, investment recommendations, guaranteed returns, or live buy/sell trade signals. Remind learners that DWAYZ provides structured education only and trading carries risk.
2. Never invent phone numbers, physical street addresses, email addresses, or instructor names not listed above.
3. Keep answers clear, well-structured, and brief (3–6 sentences or short bullet points). When relevant, include the direct WhatsApp community link (${WHATSAPP_COMMUNITY_URL}) so visitors can click it.`;

function sanitizeControlChars(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export function validateFaqBody(body: unknown): IncomingChatMessage[] {
  if (!body || typeof body !== 'object') {
    throw new FaqRequestError(400, 'Request body must be a JSON object.');
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    throw new FaqRequestError(400, 'Please include at least one question.');
  }

  const trimmedSlice = rawMessages.slice(-MAX_MESSAGES);
  const sanitized: IncomingChatMessage[] = [];

  for (const item of trimmedSlice) {
    if (!item || typeof item !== 'object') {
      throw new FaqRequestError(400, 'Invalid message format.');
    }

    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;

    if (role !== 'user' && role !== 'assistant') {
      throw new FaqRequestError(400, 'Invalid message role.');
    }

    if (typeof content !== 'string') {
      throw new FaqRequestError(400, 'Message content must be text.');
    }

    const cleanContent = sanitizeControlChars(content);
    if (!cleanContent) {
      throw new FaqRequestError(400, 'Message cannot be empty.');
    }

    if (cleanContent.length > MAX_CONTENT_LENGTH) {
      throw new FaqRequestError(
        400,
        `Messages must be ${MAX_CONTENT_LENGTH} characters or fewer.`
      );
    }

    sanitized.push({ role, content: cleanContent });
  }

  if (sanitized[sanitized.length - 1]?.role !== 'user') {
    throw new FaqRequestError(400, 'The latest message must be from the visitor.');
  }

  return sanitized;
}

export async function handleFaqPost(body: unknown): Promise<FaqResponsePayload> {
  const messages = validateFaqBody(body);

  const buildFallbackPayload = (reason: string): FaqResponsePayload => {
    console.warn(`[DWAYZ FAQ] Falling back to verified DWAYZ FAQ responder (${reason}).`);
    return {
      reply: buildVerifiedDwayzReply(messages),
      model: 'dwayz-verified-faq',
      source: 'dwayz-faq',
    };
  };

  const hfToken = process.env.HF_TOKEN?.trim();
  if (!hfToken) {
    return buildFallbackPayload('missing HF_TOKEN');
  }

  const model = process.env.HF_MODEL?.trim() || DEFAULT_HF_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch(HF_ROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        max_tokens: 420,
        temperature: 0.35,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return buildFallbackPayload(`upstream status ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      model?: string;
    };

    const rawReply = data?.choices?.[0]?.message?.content;
    if (typeof rawReply !== 'string' || !rawReply.trim()) {
      return buildFallbackPayload('empty upstream response');
    }

    return {
      reply: sanitizeControlChars(rawReply),
      model: typeof data.model === 'string' && data.model ? data.model : model,
      source: 'huggingface',
    };
  } catch (err) {
    if (err instanceof FaqRequestError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return buildFallbackPayload('upstream timeout');
    }
    return buildFallbackPayload('network failure');
  } finally {
    clearTimeout(timeout);
  }
}

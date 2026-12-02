import type { IncomingMessage, ServerResponse } from 'node:http';
import { FaqRequestError, handleFaqPost } from '../server/faqHandler';

const MAX_BODY_BYTES = 32 * 1024;

type VercelRequestLike = IncomingMessage & {
  body?: unknown;
  method?: string;
};

async function readJsonBody(req: VercelRequestLike): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        throw new FaqRequestError(400, 'Invalid JSON payload.');
      }
    }
    return req.body;
  }

  return await new Promise<unknown>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new FaqRequestError(413, 'Request payload is too large.'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        reject(new FaqRequestError(400, 'Empty request body.'));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new FaqRequestError(400, 'Invalid JSON payload.'));
      }
    });

    req.on('error', () => {
      reject(new FaqRequestError(400, 'Failed to read request body.'));
    });
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: VercelRequestLike,
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await handleFaqPost(body);
    sendJson(res, 200, result);
  } catch (err) {
    if (err instanceof FaqRequestError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    sendJson(res, 500, {
      error: 'Unexpected server error while processing FAQ request.',
    });
  }
}

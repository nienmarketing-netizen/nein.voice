import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_TIMESTAMP_DRIFT_SECONDS = 300;
const MAX_EXCERPT_LENGTH = 250;
const FETCH_TIMEOUT_MS = 8000;

interface VercelCompatibleResponse extends ServerResponse {
  status?: (code: number) => VercelCompatibleResponse;
  json?: (body: unknown) => void;
}

export interface ResendAttachment {
  id?: string;
  filename?: string;
  content_type?: string;
}

export interface ResendInboundEmailData {
  email_id?: string;
  created_at?: string;
  from?: string;
  to?: string | string[];
  subject?: string;
  attachments?: ResendAttachment[];
}

export interface ResendWebhookEvent {
  type?: string;
  created_at?: string;
  data?: ResendInboundEmailData;
}

function sendJson(
  res: VercelCompatibleResponse,
  statusCode: number,
  payload: Record<string, unknown>
): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const nextRes = res.status(statusCode);
    if (typeof nextRes.json === 'function') {
      nextRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getHeader(req: IncomingMessage, name: string): string {
  const target = name.toLowerCase();
  const headers = req.headers || {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(value)) {
        return String(value[0] || '').trim();
      }
      return String(value || '').trim();
    }
  }
  return '';
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body too large');
  }
}

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  return new Promise<string>((resolve, reject) => {
    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.pause();
        reject(new PayloadTooLargeError());
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function verifySvixSignature(params: {
  rawBody: string;
  svixId: string;
  svixTimestamp: string;
  svixSignature: string;
  webhookSecret: string;
  nowSeconds?: number;
}): boolean {
  const { rawBody, svixId, svixTimestamp, svixSignature, webhookSecret } = params;

  if (!svixId || !svixTimestamp || !svixSignature || !webhookSecret) {
    return false;
  }

  if (!/^\d+$/.test(svixTimestamp)) {
    return false;
  }

  const timestampSeconds = Number(svixTimestamp);
  const currentSeconds =
    typeof params.nowSeconds === 'number'
      ? params.nowSeconds
      : Math.floor(Date.now() / 1000);

  if (
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(currentSeconds - timestampSeconds) > MAX_TIMESTAMP_DRIFT_SECONDS
  ) {
    return false;
  }

  const trimmedSecret = webhookSecret.trim();
  const base64Secret = trimmedSecret.startsWith('whsec_')
    ? trimmedSecret.slice('whsec_'.length)
    : trimmedSecret;

  if (!base64Secret) {
    return false;
  }

  const secretBytes = Buffer.from(base64Secret, 'base64');
  if (secretBytes.length === 0) {
    return false;
  }

  const signedPayload = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedSignature = createHmac('sha256', secretBytes)
    .update(signedPayload, 'utf8')
    .digest('base64');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  const signatureEntries = svixSignature.trim().split(/\s+/).filter(Boolean);
  for (const entry of signatureEntries) {
    const commaIndex = entry.indexOf(',');
    if (commaIndex <= 0) continue;

    const version = entry.slice(0, commaIndex);
    const candidateSignature = entry.slice(commaIndex + 1);
    if (version !== 'v1' || !candidateSignature) continue;

    const candidateBuf = Buffer.from(candidateSignature, 'utf8');
    if (
      candidateBuf.length === expectedBuf.length &&
      timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}

export function extractTextExcerpt(rawText: unknown): string {
  if (typeof rawText !== 'string') return '';
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  if (normalized.length <= MAX_EXCERPT_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_EXCERPT_LENGTH - 1).trimEnd()}…`;
}

async function fetchReceivedEmailDetail(
  emailId: string,
  resendApiKey: string
): Promise<{ excerpt: string; attachments?: ResendAttachment[] }> {
  const trimmedKey = resendApiKey.trim();
  const trimmedId = emailId.trim();
  if (!trimmedKey || !trimmedId || /[/?#\\]/.test(trimmedId)) {
    return { excerpt: '' };
  }

  try {
    const response = await fetch(
      `https://api.resend.com/emails/receiving/${encodeURIComponent(trimmedId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );

    if (!response.ok) {
      return { excerpt: '' };
    }

    const detail = (await response.json()) as {
      text?: unknown;
      attachments?: unknown;
      data?: { text?: unknown; attachments?: unknown };
    };

    const rawText = detail?.text ?? detail?.data?.text;
    const rawAttachments = detail?.attachments ?? detail?.data?.attachments;

    return {
      excerpt: extractTextExcerpt(rawText),
      attachments: Array.isArray(rawAttachments)
        ? (rawAttachments as ResendAttachment[])
        : undefined,
    };
  } catch {
    return { excerpt: '' };
  }
}

export function formatTelegramEmailMessage(params: {
  to?: string | string[];
  from?: string;
  subject?: string;
  attachments?: ResendAttachment[];
  excerpt?: string;
}): string {
  const toList = Array.isArray(params.to)
    ? params.to.map((addr) => String(addr || '').trim()).filter(Boolean)
    : typeof params.to === 'string' && params.to.trim()
      ? [params.to.trim()]
      : [];

  const toDisplay = toList.length > 0 ? toList.join(', ') : '(không rõ)';
  const fromDisplay = String(params.from || '').trim() || '(không rõ)';
  const subjectDisplay = String(params.subject || '').trim() || '(không có tiêu đề)';

  const attachments = Array.isArray(params.attachments) ? params.attachments : [];

  const lines: string[] = [
    `📩 <b>EMAIL MỚI TỚI ${escapeHtml(toDisplay)}</b>`,
    `• <b>Từ:</b> ${escapeHtml(fromDisplay)}`,
    `• <b>Tiêu đề:</b> ${escapeHtml(subjectDisplay)}`,
  ];

  if (attachments.length > 0) {
    const fileNames = attachments
      .map((item) => String(item?.filename || '').trim())
      .filter(Boolean);
    const attachmentText =
      fileNames.length > 0
        ? `${attachments.length} tệp (${fileNames.join(', ')})`
        : `${attachments.length} tệp`;
    lines.push(`• <b>Đính kèm:</b> ${escapeHtml(attachmentText)}`);
  }

  const cleanExcerpt = String(params.excerpt || '').trim();
  if (cleanExcerpt) {
    lines.push(`• <b>Trích đoạn:</b>\n${escapeHtml(cleanExcerpt)}`);
  }

  lines.push(
    '',
    '<a href="https://resend.com/inboxes">Mở Resend Inboxes để xem &amp; trả lời</a>'
  );

  return lines.join('\n');
}

async function sendTelegramNotification(
  htmlMessage: string,
  botToken: string,
  chatId: string
): Promise<boolean> {
  if (!botToken || !chatId || !htmlMessage) {
    return false;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );
    return response.ok;
  } catch {
    return false;
  }
}

export default async function handler(
  req: IncomingMessage,
  res: VercelCompatibleResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    return;
  }

  let rawBody = '';
  try {
    rawBody = await readRawBody(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendJson(res, 413, { ok: false, error: 'Payload Too Large' });
      return;
    }
    sendJson(res, 400, { ok: false, error: 'Failed to read request body' });
    return;
  }

  const webhookSecret = String(process.env.RESEND_WEBHOOK_SECRET || '').trim();
  const svixId = getHeader(req, 'svix-id');
  const svixTimestamp = getHeader(req, 'svix-timestamp');
  const svixSignature = getHeader(req, 'svix-signature');

  const isValidSignature = verifySvixSignature({
    rawBody,
    svixId,
    svixTimestamp,
    svixSignature,
    webhookSecret,
  });

  if (!isValidSignature) {
    sendJson(res, 401, { ok: false, error: 'Invalid webhook signature' });
    return;
  }

  let event: ResendWebhookEvent;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
      return;
    }
    event = parsed as ResendWebhookEvent;
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
    return;
  }

  const emailId =
    typeof event.data?.email_id === 'string' ? event.data.email_id.trim() : '';

  if (event.type !== 'email.received' || !emailId) {
    sendJson(res, 200, { ok: true, ignored: true });
    return;
  }

  const resendApiKey = String(process.env.RESEND_API_KEY || '').trim();
  const detail = resendApiKey
    ? await fetchReceivedEmailDetail(emailId, resendApiKey)
    : { excerpt: '' };

  const webhookAttachments = Array.isArray(event.data?.attachments)
    ? event.data.attachments
    : [];
  const attachments =
    webhookAttachments.length > 0
      ? webhookAttachments
      : Array.isArray(detail.attachments)
        ? detail.attachments
        : [];

  const htmlMessage = formatTelegramEmailMessage({
    to: event.data?.to,
    from: event.data?.from,
    subject: event.data?.subject,
    attachments,
    excerpt: detail.excerpt,
  });

  const telegramToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const telegramChatId = String(
    process.env.TELEGRAM_EMAIL_CHAT_ID || process.env.TELEGRAM_CHAT_ID || ''
  ).trim();

  if (!telegramToken || !telegramChatId) {
    sendJson(res, 500, { ok: false, error: 'Telegram credentials not configured' });
    return;
  }

  const sent = await sendTelegramNotification(
    htmlMessage,
    telegramToken,
    telegramChatId
  );

  if (!sent) {
    sendJson(res, 502, { ok: false, error: 'Failed to send Telegram notification' });
    return;
  }

  sendJson(res, 200, { ok: true, notified: true });
}

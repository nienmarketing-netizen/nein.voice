import { createHash, timingSafeEqual } from 'node:crypto';

export interface ApiRequest {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: {
    remoteAddress?: string;
  };
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string | string[]) => void;
  end?: (body?: string) => void;
}

export type ServerPackageId = 'GOI_CO_BAN' | 'GOI_TRON_GOI';

export const PACKAGE_PRICES: Record<
  ServerPackageId,
  { id: ServerPackageId; amount: number; name: string }
> = {
  GOI_CO_BAN: {
    id: 'GOI_CO_BAN',
    amount: 368000,
    name: 'Đặt cọc duyệt mẫu',
  },
  GOI_TRON_GOI: {
    id: 'GOI_TRON_GOI',
    amount: 1368000,
    name: 'Thanh toán trọn gói 1 lần',
  },
};

export function isValidPackageId(value: unknown): value is ServerPackageId {
  return value === 'GOI_CO_BAN' || value === 'GOI_TRON_GOI';
}

export function getHeader(req: ApiRequest, name: string): string {
  const target = name.toLowerCase();
  const headers = req.headers || {};
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(val)) return String(val[0] || '').trim();
      return String(val || '').trim();
    }
  }
  return '';
}

export function getQueryParam(req: ApiRequest, name: string): string {
  if (req.query && Object.prototype.hasOwnProperty.call(req.query, name)) {
    const val = req.query[name];
    if (Array.isArray(val)) return String(val[0] || '').trim();
    if (val !== undefined) return String(val).trim();
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://voice.nein.vn');
      return (parsed.searchParams.get(name) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

export function readJsonBody(req: ApiRequest): Record<string, unknown> {
  const raw = req.body;
  if (!raw) return {};

  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  if (Buffer.isBuffer(raw)) {
    try {
      const parsed: unknown = JSON.parse(raw.toString('utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }

  return {};
}

export function getClientIp(req: ApiRequest): string {
  const xff = getHeader(req, 'x-forwarded-for');
  if (xff) {
    const firstIp = xff.split(',')[0]?.trim() || '';
    if (firstIp) return firstIp.replace(/^::ffff:/i, '');
  }

  const realIp = getHeader(req, 'x-real-ip');
  if (realIp) {
    return realIp.replace(/^::ffff:/i, '');
  }

  const remote = String(req.socket?.remoteAddress || '').trim();
  return remote.replace(/^::ffff:/i, '');
}

export function isExcludedIp(ip: string): boolean {
  const cleanIp = String(ip || '').trim().toLowerCase();
  if (!cleanIp) return false;

  const rawList = String(process.env.EXCLUDED_IPS || '').trim();
  if (!rawList) return false;

  const excluded = rawList
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return excluded.includes(cleanIp);
}

export function safeEqual(a: string, b: string): boolean {
  const strA = String(a || '');
  const strB = String(b || '');
  if (!strA || !strB) return false;

  const bufA = Buffer.from(strA, 'utf8');
  const bufB = Buffer.from(strB, 'utf8');
  if (bufA.length !== bufB.length) return false;

  return timingSafeEqual(bufA, bufB);
}

export function sha256Hex(val: string): string {
  const normalized = String(val || '').trim().toLowerCase();
  if (!normalized) return '';
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function normalizePhoneVN(raw: string): string {
  const digitsOnly = String(raw || '').replace(/[\s.\-()]/g, '');
  if (digitsOnly.startsWith('+84')) {
    return '0' + digitsOnly.slice(3);
  }
  if (digitsOnly.startsWith('84') && digitsOnly.length === 11) {
    return '0' + digitsOnly.slice(2);
  }
  return digitsOnly;
}

export function validatePhoneVN(raw: string): boolean {
  const normalized = normalizePhoneVN(String(raw || '').trim());
  return /^0(3|5|7|8|9)\d{8}$/.test(normalized);
}

export function validateEmailAddress(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || '').trim());
}

export function toIntlPhone84(raw: string): string {
  const normalized = normalizePhoneVN(raw).replace(/\D/g, '');
  if (!normalized) return '';
  if (normalized.startsWith('0')) {
    return '84' + normalized.slice(1);
  }
  if (normalized.startsWith('84')) {
    return normalized;
  }
  return normalized;
}

export function splitNameVN(fullName: string): { ln: string; fn: string } {
  const parts = String(fullName || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return { ln: '', fn: '' };
  }
  if (parts.length === 1) {
    return { ln: '', fn: parts[0] };
  }
  return {
    ln: parts[0],
    fn: parts.slice(1).join(' '),
  };
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatVnd(amount: number): string {
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  return `${safeAmount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function sanitizeEventSourceUrl(rawUrl?: string): string {
  const fallback = 'https://voice.nein.vn/ldp';
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function sendTelegram(htmlMessage: string): Promise<boolean> {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId || !htmlMessage) {
    return false;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }
    );
    return response.ok;
  } catch {
    return false;
  }
}

export interface MetaCapiEventParams {
  eventName: string;
  eventId: string;
  eventSourceUrl?: string;
  eventTime?: number;
  email?: string;
  phone?: string;
  fullName?: string;
  externalId?: string;
  clientIp?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
  customData?: Record<string, unknown>;
}

export async function sendMetaCapiEvent(
  params: MetaCapiEventParams
): Promise<boolean> {
  const pixelId = String(process.env.META_PIXEL_ID || '').trim();
  const accessToken = String(process.env.META_CAPI_TOKEN || '').trim();
  if (!pixelId || !accessToken || !params.eventName) {
    return false;
  }

  try {
    const userData: Record<string, unknown> = {};

    const hashedEmail = sha256Hex(params.email || '');
    if (hashedEmail) userData.em = [hashedEmail];

    const intlPhone = toIntlPhone84(params.phone || '');
    const hashedPhone = sha256Hex(intlPhone);
    if (hashedPhone) userData.ph = [hashedPhone];

    if (params.fullName) {
      const { fn, ln } = splitNameVN(params.fullName);
      const hashedFn = sha256Hex(fn);
      const hashedLn = sha256Hex(ln);
      if (hashedFn) userData.fn = [hashedFn];
      if (hashedLn) userData.ln = [hashedLn];
    }

    const hashedExternalId = sha256Hex(params.externalId || '');
    if (hashedExternalId) userData.external_id = [hashedExternalId];

    if (params.clientIp) userData.client_ip_address = params.clientIp;
    if (params.userAgent) userData.client_user_agent = params.userAgent;
    if (params.fbp) userData.fbp = params.fbp;
    if (params.fbc) userData.fbc = params.fbc;

    const eventEntry: Record<string, unknown> = {
      event_name: params.eventName,
      event_time: params.eventTime || Math.floor(Date.now() / 1000),
      event_id: params.eventId,
      action_source: 'website',
      event_source_url: sanitizeEventSourceUrl(params.eventSourceUrl),
      user_data: userData,
    };

    if (params.customData && Object.keys(params.customData).length > 0) {
      eventEntry.custom_data = params.customData;
    }

    const bodyPayload: Record<string, unknown> = {
      data: [eventEntry],
    };

    const testEventCode = String(process.env.META_TEST_EVENT_CODE || '').trim();
    if (testEventCode) {
      bodyPayload.test_event_code = testEventCode;
    }

    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(
      pixelId
    )}/events?access_token=${encodeURIComponent(accessToken)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });

    return response.ok;
  } catch {
    return false;
  }
}

function getAppsScriptConfig(): { url: string; secret: string } {
  const url = String(process.env.APPS_SCRIPT_URL || '').trim();
  const secret = String(process.env.APPS_SCRIPT_SHARED_SECRET || '').trim();
  if (!url || !url.startsWith('https://')) {
    throw new Error('APPS_SCRIPT_URL chưa được cấu hình hợp lệ trên máy chủ.');
  }
  return { url, secret };
}

async function parseSafeJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) {
    return { ok: false, error: `Máy chủ phản hồi rỗng (HTTP ${response.status}).` };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { ok: false, error: 'Định dạng phản hồi không hợp lệ.' };
  } catch {
    return {
      ok: false,
      error: `Máy chủ phản hồi không phải JSON (HTTP ${response.status}).`,
    };
  }
}

export async function callAppsScriptGet(
  params: Record<string, string>,
  options?: { timeoutMs?: number }
): Promise<Record<string, unknown>> {
  const { url, secret } = getAppsScriptConfig();
  const target = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      target.searchParams.set(k, v);
    }
  }
  if (secret) {
    target.searchParams.set('secret', secret);
  }

  const timeoutMs =
    typeof options?.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 0;

  if (!timeoutMs) {
    const response = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
    });
    return parseSafeJson(response);
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const fetchPromise = fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    }).then((response) => parseSafeJson(response));
    // Suppress late AbortError rejection if timeoutPromise settles first
    fetchPromise.catch(() => undefined);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`Apps Script request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function callAppsScriptPost(
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const { url, secret } = getAppsScriptConfig();
  const outgoing = {
    ...payload,
    secret,
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(outgoing),
    redirect: 'follow',
  });

  return parseSafeJson(response);
}

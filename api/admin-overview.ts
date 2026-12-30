import {
  STUDIO_COOKIE_NAME,
  extractCookieValue,
  verifyStudioSessionToken,
} from './auth-google.js';
import {
  ApiRequest,
  ApiResponse,
  getHeader,
  getQueryParam,
} from './_lib/serverUtils.js';

const PRIMARY_ADMIN_EMAIL = 'nien.marketing@gmail.com';
const DEFAULT_UPSTREAM_TIMEOUT_MS = 20_000;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function getUpstreamTimeoutMs(): number {
  const raw = Number(process.env.ADMIN_OVERVIEW_TIMEOUT_MS || '');
  if (Number.isFinite(raw) && raw >= 50 && raw <= 60_000) {
    return raw;
  }
  return DEFAULT_UPSTREAM_TIMEOUT_MS;
}

function isAuthorizedAdminEmail(email: string): boolean {
  return String(email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

function sanitizeErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  const secretCandidates = [
    String(process.env.APPS_SCRIPT_SHARED_SECRET || '').trim(),
    String(process.env.STUDIO_SESSION_SECRET || '').trim(),
  ].filter((s) => s.length >= 4);

  for (const secretVal of secretCandidates) {
    if (trimmed.includes(secretVal)) {
      return fallback;
    }
  }

  // Never leak secrets, bearer tokens, or query strings containing secrets
  if (
    /secret=/i.test(trimmed) ||
    /bearer\s+/i.test(trimmed) ||
    /script\.google\.com/i.test(trimmed) ||
    /https?:\/\//i.test(trimmed)
  ) {
    return fallback;
  }

  return trimmed.slice(0, 240);
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  sourceLabel: string
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const fetchPromise = fetch(url, {
      ...init,
      signal: controller.signal,
    }).then(async (response) => {
      const text = await response.text();
      if (!response.ok) {
        let serverDetail = '';
        try {
          const parsedErr = JSON.parse(text) as Record<string, unknown>;
          if (parsedErr && typeof parsedErr.error === 'string') {
            serverDetail = ` — ${parsedErr.error}`;
          } else if (parsedErr && typeof parsedErr.detail === 'string') {
            serverDetail = ` — ${parsedErr.detail}`;
          }
        } catch {
          // Non-JSON error body
        }
        throw new Error(`${sourceLabel} trả về HTTP ${response.status}${serverDetail}.`);
      }

      if (!text) {
        throw new Error(`${sourceLabel} phản hồi rỗng.`);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`${sourceLabel} trả về dữ liệu không phải JSON hợp lệ.`);
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`${sourceLabel} trả về định dạng không hợp lệ.`);
      }

      const record = parsed as Record<string, unknown>;
      if (record.ok === false) {
        const msg =
          typeof record.error === 'string' && record.error.trim()
            ? record.error.trim()
            : `${sourceLabel} báo lỗi xử lý.`;
        throw new Error(msg);
      }

      return record;
    });

    // Prevent unhandled rejection if timeout settles first
    fetchPromise.catch(() => undefined);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(
          new Error(
            `${sourceLabel} quá thời gian phản hồi (${Math.round(timeoutMs / 1000)}s).`
          )
        );
      }, timeoutMs);
    });

    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function fetchSheetOverview(
  month: string,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const appsScriptUrl = String(process.env.APPS_SCRIPT_URL || '').trim();
  const sharedSecret = String(process.env.APPS_SCRIPT_SHARED_SECRET || '').trim();

  if (!appsScriptUrl || !appsScriptUrl.startsWith('https://')) {
    throw new Error('APPS_SCRIPT_URL chưa được cấu hình hợp lệ trên máy chủ.');
  }
  if (!sharedSecret) {
    throw new Error('APPS_SCRIPT_SHARED_SECRET chưa được cấu hình trên máy chủ.');
  }

  let target: URL;
  try {
    target = new URL(appsScriptUrl);
  } catch {
    throw new Error('APPS_SCRIPT_URL không đúng định dạng URL.');
  }

  target.searchParams.set('action', 'admin_overview');
  target.searchParams.set('secret', sharedSecret);
  target.searchParams.set('month', month);

  return fetchJsonWithTimeout(
    target.toString(),
    {
      method: 'GET',
      redirect: 'follow',
    },
    timeoutMs,
    'Google Apps Script'
  );
}

async function fetchModalR2Stats(timeoutMs: number): Promise<Record<string, unknown>> {
  const rawBaseUrl = String(process.env.MODAL_ADMIN_API_URL || '').trim();
  const cleanBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  const sessionSecret = String(process.env.STUDIO_SESSION_SECRET || '').trim();

  if (!cleanBaseUrl || !cleanBaseUrl.startsWith('https://')) {
    throw new Error('MODAL_ADMIN_API_URL chưa được cấu hình hợp lệ trên máy chủ.');
  }
  if (!sessionSecret) {
    throw new Error('STUDIO_SESSION_SECRET chưa được cấu hình trên máy chủ.');
  }

  let target: URL;
  try {
    target = new URL(`${cleanBaseUrl}/r2-stats`);
  } catch {
    throw new Error('MODAL_ADMIN_API_URL không đúng định dạng URL.');
  }

  return fetchJsonWithTimeout(
    target.toString(),
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${sessionSecret}`,
        Accept: 'application/json',
      },
      redirect: 'follow',
    },
    timeoutMs,
    'Modal R2 Admin API'
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader?.('Cache-Control', 'no-store, private');

  const method = String(req.method || '').toUpperCase();
  if (method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  // Mandatory HttpOnly cookie session verification (no server-side bypass)
  const cookieHeader = getHeader(req, 'cookie');
  const cookieToken = extractCookieValue(cookieHeader, STUDIO_COOKIE_NAME);
  if (!cookieToken) {
    res.status(401).json({ ok: false, error: 'Chưa đăng nhập.' });
    return;
  }

  const session = verifyStudioSessionToken(cookieToken);
  if (!session) {
    res.status(401).json({ ok: false, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  const isAdmin = session.isAdmin === true || isAuthorizedAdminEmail(session.email);
  if (!isAdmin) {
    res.status(403).json({ ok: false, error: 'Không có quyền truy cập trang quản trị.' });
    return;
  }

  const month = getQueryParam(req, 'month');
  if (month && !MONTH_PATTERN.test(month)) {
    res.status(400).json({
      ok: false,
      error: 'Tham số month không hợp lệ (cần định dạng YYYY-MM).',
    });
    return;
  }

  const timeoutMs = getUpstreamTimeoutMs();

  const [sheetResult, r2Result] = await Promise.allSettled([
    fetchSheetOverview(month, timeoutMs),
    fetchModalR2Stats(timeoutMs),
  ]);

  const errors: { sheet?: string; r2?: string } = {};

  const sheet =
    sheetResult.status === 'fulfilled'
      ? sheetResult.value
      : ((errors.sheet = sanitizeErrorMessage(
          sheetResult.reason,
          'Không thể tải dữ liệu Google Sheets lúc này.'
        )),
        null);

  const r2 =
    r2Result.status === 'fulfilled'
      ? r2Result.value
      : ((errors.r2 = sanitizeErrorMessage(
          r2Result.reason,
          'Không thể tải thống kê Cloudflare R2 từ Modal lúc này.'
        )),
        null);

  res.status(200).json({
    ok: true,
    sheet,
    r2,
    errors,
  });
}

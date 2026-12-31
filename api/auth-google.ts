import { createHmac, randomBytes } from 'node:crypto';
import {
  ApiRequest,
  ApiResponse,
  callAppsScriptGet,
  getHeader,
  readJsonBody,
  safeEqual,
} from './_lib/serverUtils.js';

export const STUDIO_COOKIE_NAME = 'nein_studio_session';
export const STUDIO_SESSION_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
export const STUDIO_GET_LOOKUP_TIMEOUT_MS = 4500;

const ALLOWED_ORDER_STATUSES = new Set(['PAID', 'UPLOADED', 'TRAINING', 'DELIVERED']);

export type AuthStudioStatus = 'PAID' | 'UPLOADED' | 'TRAINING' | 'DELIVERED';
export type AuthPackageTier = 'CO_BAN' | 'TRON_GOI';

export interface StudioSessionPayload {
  email: string;
  fullName: string;
  avatarUrl: string;
  orderCode: string;
  clientId: string;
  packageName: string;
  packageTier: AuthPackageTier;
  status: AuthStudioStatus;
  usedMinutes: number;
  isAdmin: boolean;
  exp: number;
}

export interface StudioAuthSessionResponse extends Omit<StudioSessionPayload, 'exp'> {
  voiceReady: boolean;
  signedToken: string;
}

let ephemeralFallbackSecret = '';

function getSessionSecret(): string {
  const configured = String(process.env.STUDIO_SESSION_SECRET || '').trim();
  if (configured) {
    return configured;
  }
  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = randomBytes(32).toString('hex');
  }
  return ephemeralFallbackSecret;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signStudioSessionToken(payload: StudioSessionPayload): string {
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signature = createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyStudioSessionToken(token: string): StudioSessionPayload | null {
  const trimmed = String(token || '').trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) {
    return null;
  }

  const encodedPayload = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  const expectedSig = createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(encodedPayload)) as Partial<StudioSessionPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    if (!parsed.email || !parsed.orderCode || !parsed.status) return null;
    if (!ALLOWED_ORDER_STATUSES.has(String(parsed.status).toUpperCase())) return null;

    return {
      email: String(parsed.email).trim().toLowerCase(),
      fullName: String(parsed.fullName || 'Khách hàng nein. Voice').trim(),
      avatarUrl: sanitizeHttpsUrl(parsed.avatarUrl),
      orderCode: String(parsed.orderCode).trim().toUpperCase(),
      clientId: String(parsed.clientId || '').trim(),
      packageName: String(parsed.packageName || 'Đặt cọc duyệt mẫu').trim(),
      packageTier: parsed.packageTier === 'TRON_GOI' ? 'TRON_GOI' : 'CO_BAN',
      status: String(parsed.status).toUpperCase() as AuthStudioStatus,
      usedMinutes:
        typeof parsed.usedMinutes === 'number' && Number.isFinite(parsed.usedMinutes)
          ? Math.max(0, parsed.usedMinutes)
          : 0,
      isAdmin: Boolean(parsed.isAdmin),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function buildSessionCookie(token: string): string {
  return `${STUDIO_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${STUDIO_SESSION_TTL_SECONDS}`;
}

function buildClearSessionCookie(): string {
  return `${STUDIO_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function extractCookieValue(cookieHeader: string, cookieName: string): string {
  if (!cookieHeader) return '';
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === cookieName) {
      const rawVal = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return '';
}

function sanitizeHttpsUrl(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function inferTier(packageName: string, amount?: number): AuthPackageTier {
  const lower = String(packageName || '').toLowerCase();
  if (
    lower.includes('trọn gói') ||
    lower.includes('tron goi') ||
    lower.includes('1.368') ||
    (typeof amount === 'number' && amount >= 1_000_000)
  ) {
    return 'TRON_GOI';
  }
  return 'CO_BAN';
}

function parseAdminEmails(): Set<string> {
  const raw = String(process.env.STUDIO_ADMIN_EMAILS || '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isSameOriginOrCustomHeader(req: ApiRequest): boolean {
  const requestedWith = getHeader(req, 'x-requested-with');
  if (requestedWith) return true;

  const origin = getHeader(req, 'origin');
  if (!origin) return true;

  const host = (getHeader(req, 'x-forwarded-host') || getHeader(req, 'host')).toLowerCase();
  if (!host) return false;

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function toClientSession(
  payload: StudioSessionPayload,
  signedToken: string
): StudioAuthSessionResponse {
  const { exp: _exp, ...rest } = payload;
  return {
    ...rest,
    voiceReady: payload.isAdmin === true || payload.status === 'DELIVERED',
    signedToken,
  };
}

interface GoogleTokenInfo {
  aud?: string;
  email?: string;
  email_verified?: string | boolean;
  exp?: string | number;
  iss?: string;
  name?: string;
  picture?: string;
}

interface GasLookupOrder {
  orderCode?: string;
  clientId?: string;
  fullName?: string;
  email?: string;
  packageName?: string;
  amount?: number;
  sourceType?: string;
  status?: string;
  usedMinutes?: number;
}

function getLookupTimeoutMs(): number {
  const envRaw = Number(process.env.STUDIO_GET_LOOKUP_TIMEOUT_MS || '');
  if (Number.isFinite(envRaw) && envRaw >= 50 && envRaw <= 15000) {
    return envRaw;
  }
  return STUDIO_GET_LOOKUP_TIMEOUT_MS;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = String(req.method || '').toUpperCase();

  // 1. GET /api/auth-google — restore & refresh session from HttpOnly cookie
  if (method === 'GET') {
    res.setHeader?.('Cache-Control', 'no-store, private');

    const cookieHeader = getHeader(req, 'cookie');
    const cookieToken = extractCookieValue(cookieHeader, STUDIO_COOKIE_NAME);
    if (!cookieToken) {
      res.status(200).json({ ok: true, authenticated: false });
      return;
    }

    const payload = verifyStudioSessionToken(cookieToken);
    if (!payload) {
      res.setHeader?.('Set-Cookie', buildClearSessionCookie());
      res.status(200).json({ ok: true, authenticated: false });
      return;
    }

    // Admin fast-path: return directly from signed cookie
    if (payload.isAdmin) {
      res.status(200).json({
        ok: true,
        authenticated: true,
        session: toClientSession(payload, cookieToken),
      });
      return;
    }

    // Non-admin: refresh latest usedMinutes, status, and packageTier from Apps Script (with 4.5s timeout)
    let gasRes: Record<string, unknown>;
    try {
      gasRes = await callAppsScriptGet(
        {
          action: 'lookup_by_email',
          email: payload.email,
        },
        { timeoutMs: getLookupTimeoutMs() }
      );
    } catch {
      res.status(200).json({
        ok: true,
        authenticated: true,
        staleFallback: true,
        session: toClientSession(payload, cookieToken),
      });
      return;
    }

    if (gasRes.ok !== true) {
      res.status(200).json({
        ok: true,
        authenticated: true,
        staleFallback: true,
        session: toClientSession(payload, cookieToken),
      });
      return;
    }

    const found = gasRes.found === true;
    const gasValid = gasRes.valid !== false;
    const gasReason = String(gasRes.reason || '').trim().toLowerCase();
    const rawOrder =
      gasRes.order && typeof gasRes.order === 'object'
        ? (gasRes.order as GasLookupOrder)
        : null;

    const orderStatus = String(rawOrder?.status || '').trim().toUpperCase();
    const isAuthorizedOrder =
      found &&
      Boolean(rawOrder) &&
      gasValid &&
      gasReason !== 'unpaid' &&
      ALLOWED_ORDER_STATUSES.has(orderStatus);

    if (!isAuthorizedOrder || !rawOrder) {
      res.setHeader?.('Set-Cookie', buildClearSessionCookie());
      res.status(200).json({ ok: true, authenticated: false });
      return;
    }

    const orderCode =
      String(rawOrder.orderCode || '').trim().toUpperCase() || payload.orderCode || 'STUDIO';
    const clientId = String(rawOrder.clientId ?? payload.clientId ?? '').trim();
    const packageName =
      String(rawOrder.packageName || '').trim() || payload.packageName || 'Đặt cọc duyệt mẫu';
    const amount =
      typeof rawOrder.amount === 'number' ? rawOrder.amount : Number(rawOrder.amount || 0);
    const usedMinutes =
      typeof rawOrder.usedMinutes === 'number' && Number.isFinite(rawOrder.usedMinutes)
        ? Math.max(0, rawOrder.usedMinutes)
        : Math.max(0, Number(rawOrder.usedMinutes || 0) || 0);

    const refreshedPayload: StudioSessionPayload = {
      email: payload.email,
      fullName: String(rawOrder.fullName || '').trim() || payload.fullName,
      avatarUrl: payload.avatarUrl,
      orderCode,
      clientId,
      packageName,
      packageTier: inferTier(packageName, amount),
      status: orderStatus as AuthStudioStatus,
      usedMinutes,
      isAdmin: false,
      exp: Date.now() + STUDIO_SESSION_TTL_SECONDS * 1000,
    };

    const refreshedToken = signStudioSessionToken(refreshedPayload);
    res.setHeader?.('Set-Cookie', buildSessionCookie(refreshedToken));
    res.status(200).json({
      ok: true,
      authenticated: true,
      session: toClientSession(refreshedPayload, refreshedToken),
    });
    return;
  }

  // 2. DELETE /api/auth-google — clear HttpOnly cookie on sign out
  if (method === 'DELETE') {
    if (!isSameOriginOrCustomHeader(req)) {
      res.status(403).json({ ok: false, error: 'Forbidden origin' });
      return;
    }
    res.setHeader?.('Set-Cookie', buildClearSessionCookie());
    res.status(200).json({ ok: true, authenticated: false });
    return;
  }

  // 3. POST /api/auth-google — verify Google ID Token and issue HttpOnly session cookie
  if (method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  if (!isSameOriginOrCustomHeader(req)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const expectedClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!expectedClientId) {
    res.status(503).json({
      ok: false,
      error: 'GOOGLE_CLIENT_ID chưa được cấu hình trên máy chủ.',
    });
    return;
  }

  const body = readJsonBody(req);
  const credential = typeof body.credential === 'string' ? body.credential.trim() : '';
  if (!credential || credential.length < 20 || credential.length > 8192) {
    res.status(400).json({
      ok: false,
      error: 'Thiếu mã xác thực Google (credential) hợp lệ.',
    });
    return;
  }

  // Verify Google ID Token directly via Google tokeninfo endpoint
  let tokenInfo: GoogleTokenInfo;
  try {
    const tokenRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { method: 'GET' }
    );
    if (!tokenRes.ok) {
      res.status(401).json({
        ok: false,
        error: 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
      });
      return;
    }
    tokenInfo = (await tokenRes.json()) as GoogleTokenInfo;
  } catch {
    res.status(502).json({
      ok: false,
      error: 'Không thể kết nối máy chủ xác thực Google lúc này. Vui lòng thử lại.',
    });
    return;
  }

  const aud = String(tokenInfo.aud || '').trim();
  const emailVerified = String(tokenInfo.email_verified || '').toLowerCase() === 'true';
  const expSeconds = Number(tokenInfo.exp || 0);
  const iss = String(tokenInfo.iss || '').trim();
  const email = String(tokenInfo.email || '').trim().toLowerCase();

  const validIssuer = !iss || iss === 'https://accounts.google.com' || iss === 'accounts.google.com';

  if (
    !safeEqual(aud, expectedClientId) ||
    !emailVerified ||
    !Number.isFinite(expSeconds) ||
    expSeconds * 1000 <= Date.now() ||
    !validIssuer ||
    !email
  ) {
    res.status(401).json({
      ok: false,
      error: 'Tài khoản Google chưa được xác minh hợp lệ hoặc phiên đã hết hạn.',
    });
    return;
  }

  const fullName = String(tokenInfo.name || '').trim() || email;
  const avatarUrl = sanitizeHttpsUrl(tokenInfo.picture);
  const expMs = Date.now() + STUDIO_SESSION_TTL_SECONDS * 1000;

  // Branch A: Admin email allowlist bypasses Apps Script lookup
  const adminEmails = parseAdminEmails();
  if (adminEmails.has(email)) {
    const payload: StudioSessionPayload = {
      email,
      fullName,
      avatarUrl,
      orderCode: 'ADMIN',
      clientId: 'admin_studio',
      packageName: 'Quản trị viên · Trọn gói',
      packageTier: 'TRON_GOI',
      status: 'DELIVERED',
      usedMinutes: 0,
      isAdmin: true,
      exp: expMs,
    };
    const signedToken = signStudioSessionToken(payload);
    res.setHeader?.('Set-Cookie', buildSessionCookie(signedToken));
    res.status(200).json({
      ok: true,
      authorized: true,
      session: toClientSession(payload, signedToken),
    });
    return;
  }

  // Branch B: Lookup customer order by email via Google Apps Script
  let gasRes: Record<string, unknown>;
  try {
    gasRes = await callAppsScriptGet({
      action: 'lookup_by_email',
      email,
    });
  } catch {
    res.status(200).json({
      ok: false,
      syncPending: true,
      error:
        'Hệ thống tra cứu tài khoản đang được đồng bộ. Vui lòng thử lại sau ít phút hoặc nhắn Zalo hỗ trợ.',
      email,
      fullName,
      avatarUrl,
    });
    return;
  }

  if (gasRes.ok === false) {
    res.status(200).json({
      ok: false,
      syncPending: true,
      error:
        'Hệ thống tra cứu tài khoản đang được đồng bộ. Vui lòng thử lại sau ít phút hoặc nhắn Zalo hỗ trợ.',
      email,
      fullName,
      avatarUrl,
    });
    return;
  }

  const found = gasRes.found === true;
  const gasValid = gasRes.valid !== false;
  const gasReason = String(gasRes.reason || '').trim().toLowerCase();
  const rawOrder =
    gasRes.order && typeof gasRes.order === 'object'
      ? (gasRes.order as GasLookupOrder)
      : null;

  const orderStatus = String(rawOrder?.status || '').trim().toUpperCase();
  const isAuthorizedOrder =
    found &&
    Boolean(rawOrder) &&
    gasValid &&
    gasReason !== 'unpaid' &&
    ALLOWED_ORDER_STATUSES.has(orderStatus);

  if (!isAuthorizedOrder || !rawOrder) {
    const reason: 'no_order' | 'unpaid' =
      gasReason === 'unpaid' || found ? 'unpaid' : 'no_order';
    res.status(200).json({
      ok: true,
      authorized: false,
      reason,
      email,
      fullName,
      avatarUrl,
    });
    return;
  }

  const orderCode = String(rawOrder.orderCode || '').trim().toUpperCase() || 'STUDIO';
  const clientId = String(rawOrder.clientId || '').trim();
  const packageName = String(rawOrder.packageName || 'Đặt cọc duyệt mẫu').trim();
  const amount = typeof rawOrder.amount === 'number' ? rawOrder.amount : Number(rawOrder.amount || 0);
  const usedMinutes =
    typeof rawOrder.usedMinutes === 'number' && Number.isFinite(rawOrder.usedMinutes)
      ? Math.max(0, rawOrder.usedMinutes)
      : Math.max(0, Number(rawOrder.usedMinutes || 0) || 0);

  const payload: StudioSessionPayload = {
    email,
    fullName: String(rawOrder.fullName || '').trim() || fullName,
    avatarUrl,
    orderCode,
    clientId,
    packageName,
    packageTier: inferTier(packageName, amount),
    status: orderStatus as AuthStudioStatus,
    usedMinutes,
    isAdmin: false,
    exp: expMs,
  };

  const signedToken = signStudioSessionToken(payload);
  res.setHeader?.('Set-Cookie', buildSessionCookie(signedToken));
  res.status(200).json({
    ok: true,
    authorized: true,
    session: toClientSession(payload, signedToken),
  });
}

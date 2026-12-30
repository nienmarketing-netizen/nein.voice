import test from 'node:test';
import assert from 'node:assert/strict';
import adminOverviewHandler from '../admin-overview.js';
import { STUDIO_COOKIE_NAME, signStudioSessionToken } from '../auth-google.js';
import { ApiResponse } from './serverUtils.js';

function createMockRes(): {
  res: ApiResponse;
  getStatus: () => number;
  getBody: () => Record<string, unknown>;
  getHeaders: () => Record<string, string | string[]>;
} {
  let statusCode = 200;
  let jsonBody: Record<string, unknown> = {};
  const headers: Record<string, string | string[]> = {};
  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = (body || {}) as Record<string, unknown>;
    },
    setHeader(name: string, value: string | string[]) {
      headers[name.toLowerCase()] = value;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
    getHeaders: () => headers,
  };
}

test('/api/admin-overview enforces GET-only, 401 unauthenticated, and 403 non-admin', async () => {
  process.env.STUDIO_SESSION_SECRET = 'test-admin-session-secret-2026';

  try {
    // 1. Non-GET -> 405
    const postRes = createMockRes();
    await adminOverviewHandler({ method: 'POST', headers: {} }, postRes.res);
    assert.equal(postRes.getStatus(), 405);
    assert.equal(postRes.getHeaders()['cache-control'], 'no-store, private');

    // 2. Missing cookie -> 401
    const noAuthRes = createMockRes();
    await adminOverviewHandler({ method: 'GET', headers: {} }, noAuthRes.res);
    assert.equal(noAuthRes.getStatus(), 401);

    // 3. Invalid cookie -> 401
    const badAuthRes = createMockRes();
    await adminOverviewHandler(
      { method: 'GET', headers: { cookie: `${STUDIO_COOKIE_NAME}=tampered.sig` } },
      badAuthRes.res
    );
    assert.equal(badAuthRes.getStatus(), 401);

    // 4. Authenticated non-admin -> 403
    const customerToken = signStudioSessionToken({
      email: 'khach@example.com',
      fullName: 'Khách Thường',
      avatarUrl: '',
      orderCode: 'VC111222',
      clientId: 'vc111222_khach',
      packageName: 'Đặt cọc duyệt mẫu',
      packageTier: 'CO_BAN',
      status: 'DELIVERED',
      usedMinutes: 5,
      isAdmin: false,
      exp: Date.now() + 60_000,
    });
    const forbiddenRes = createMockRes();
    await adminOverviewHandler(
      {
        method: 'GET',
        headers: { cookie: `${STUDIO_COOKIE_NAME}=${encodeURIComponent(customerToken)}` },
      },
      forbiddenRes.res
    );
    assert.equal(forbiddenRes.getStatus(), 403);
  } finally {
    delete process.env.STUDIO_SESSION_SECRET;
  }
});

test('/api/admin-overview fetches sheet + R2 in parallel, strips trailing slash, allows primary admin email, and handles partial failures without leaking secrets', async () => {
  const originalFetch = globalThis.fetch;
  process.env.STUDIO_SESSION_SECRET = 'super-secret-bearer-token-999';
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test-deploy/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'gas-shared-secret-xyz';
  process.env.MODAL_ADMIN_API_URL = 'https://nien-marketing--admin-api.modal.run///';
  process.env.ADMIN_OVERVIEW_TIMEOUT_MS = '120';

  const capturedRequests: Array<{ url: string; authHeader: string }> = [];
  let failR2 = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers || {}) as Record<string, string>;
    capturedRequests.push({
      url,
      authHeader: headers.Authorization || headers.authorization || '',
    });

    if (url.includes('script.google.com')) {
      return new Response(
        JSON.stringify({
          month: '2026-12',
          availableMonths: ['2026-12', '2026-11'],
          ordersSummary: { paidOrders: 10 },
        }),
        { status: 200 }
      );
    }

    if (url.includes('modal.run/r2-stats')) {
      if (failR2) {
        return new Response(
          JSON.stringify({ error: 'Failed with super-secret-bearer-token-999' }),
          { status: 502 }
        );
      }
      return new Response(
        JSON.stringify({
          bucket: 'nein-voice-clients',
          clientCount: 4,
          clients: [],
        }),
        { status: 200 }
      );
    }

    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  try {
    // Allow primary admin email even when isAdmin flag is false
    const primaryAdminToken = signStudioSessionToken({
      email: 'nien.marketing@gmail.com',
      fullName: 'Trần Tất Niên',
      avatarUrl: '',
      orderCode: 'ADMIN',
      clientId: 'admin_studio',
      packageName: 'Quản trị viên',
      packageTier: 'TRON_GOI',
      status: 'DELIVERED',
      usedMinutes: 0,
      isAdmin: false,
      exp: Date.now() + 60_000,
    });
    const cookieHeader = `${STUDIO_COOKIE_NAME}=${encodeURIComponent(primaryAdminToken)}`;

    // 1. Both sources succeed
    const okRes = createMockRes();
    await adminOverviewHandler(
      {
        method: 'GET',
        headers: { cookie: cookieHeader },
        query: { month: '2026-12' },
      },
      okRes.res
    );

    assert.equal(okRes.getStatus(), 200);
    const body1 = okRes.getBody();
    assert.equal(body1.ok, true);
    assert.equal((body1.sheet as Record<string, unknown>).month, '2026-12');
    assert.equal((body1.r2 as Record<string, unknown>).bucket, 'nein-voice-clients');
    assert.deepEqual(body1.errors, {});

    const sheetReq = capturedRequests.find((r) => r.url.includes('script.google.com'));
    const r2Req = capturedRequests.find((r) => r.url.includes('modal.run'));
    assert.ok(sheetReq);
    assert.ok(sheetReq.url.includes('action=admin_overview'));
    assert.ok(sheetReq.url.includes('secret=gas-shared-secret-xyz'));
    assert.ok(sheetReq.url.includes('month=2026-12'));
    assert.ok(r2Req);
    assert.equal(r2Req.url, 'https://nien-marketing--admin-api.modal.run/r2-stats');
    assert.equal(r2Req.authHeader, 'Bearer super-secret-bearer-token-999');

    // 2. Partial failure (R2 fails, sheet still succeeds, secret never leaked)
    failR2 = true;
    const partialRes = createMockRes();
    await adminOverviewHandler(
      {
        method: 'GET',
        headers: { cookie: cookieHeader },
      },
      partialRes.res
    );
    assert.equal(partialRes.getStatus(), 200);
    const body2 = partialRes.getBody();
    assert.equal(body2.ok, true);
    assert.ok(body2.sheet);
    assert.equal(body2.r2, null);
    const errors2 = body2.errors as Record<string, string>;
    assert.equal(errors2.sheet, undefined);
    assert.ok(typeof errors2.r2 === 'string' && errors2.r2.length > 0);
    assert.ok(!errors2.r2.includes('super-secret-bearer-token-999'));

    // 3. Invalid month format -> 400
    const badMonthRes = createMockRes();
    await adminOverviewHandler(
      {
        method: 'GET',
        headers: { cookie: cookieHeader },
        query: { month: '2026/13' },
      },
      badMonthRes.res
    );
    assert.equal(badMonthRes.getStatus(), 400);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.STUDIO_SESSION_SECRET;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
    delete process.env.MODAL_ADMIN_API_URL;
    delete process.env.ADMIN_OVERVIEW_TIMEOUT_MS;
  }
});

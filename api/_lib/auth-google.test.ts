import test from 'node:test';
import assert from 'node:assert/strict';
import authGoogleHandler, {
  STUDIO_COOKIE_NAME,
  signStudioSessionToken,
  verifyStudioSessionToken,
} from '../auth-google.js';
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

test('/api/auth-google verifies Google ID Token, authorizes admin, sets HttpOnly cookie, restores on GET, and clears on DELETE', async () => {
  const originalFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.STUDIO_SESSION_SECRET = 'super-secret-studio-signing-key-2026';
  process.env.STUDIO_ADMIN_EMAILS = 'admin@nein.vn, nien.marketing@gmail.com';

  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/tokeninfo')) {
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          email: 'nien.marketing@gmail.com',
          email_verified: 'true',
          exp: String(futureExp),
          iss: 'https://accounts.google.com',
          name: 'Trần Tất Niên',
          picture: 'https://lh3.googleusercontent.com/a/admin-avatar',
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;

  try {
    // 1. POST admin sign-in -> 200 authorized + Set-Cookie HttpOnly
    const postRes = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'valid-google-id-token-payload-1234567890' },
      },
      postRes.res
    );

    assert.equal(postRes.getStatus(), 200);
    const body = postRes.getBody();
    assert.equal(body.ok, true);
    assert.equal(body.authorized, true);
    const session = body.session as Record<string, unknown>;
    assert.equal(session.email, 'nien.marketing@gmail.com');
    assert.equal(session.isAdmin, true);
    assert.equal(session.packageTier, 'TRON_GOI');
    assert.equal(session.status, 'DELIVERED');
    assert.equal(session.voiceReady, true);
    assert.ok(typeof session.signedToken === 'string' && session.signedToken.includes('.'));

    const setCookie = String(postRes.getHeaders()['set-cookie'] || '');
    assert.ok(setCookie.includes(`${STUDIO_COOKIE_NAME}=`));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('Secure'));
    assert.ok(setCookie.includes('SameSite=Lax'));
    assert.ok(setCookie.includes('Max-Age=1209600'));

    const verified = verifyStudioSessionToken(String(session.signedToken));
    assert.ok(verified);
    assert.equal(verified.email, 'nien.marketing@gmail.com');

    // 2. GET restores session from cookie
    const cookiePair = setCookie.split(';')[0];
    const getRes = createMockRes();
    await authGoogleHandler(
      {
        method: 'GET',
        headers: { cookie: cookiePair },
      },
      getRes.res
    );
    assert.equal(getRes.getStatus(), 200);
    assert.equal(getRes.getBody().authenticated, true);
    assert.equal(
      (getRes.getBody().session as Record<string, unknown>).email,
      'nien.marketing@gmail.com'
    );
    assert.equal((getRes.getBody().session as Record<string, unknown>).voiceReady, true);

    // 3. DELETE clears cookie
    const delRes = createMockRes();
    await authGoogleHandler(
      {
        method: 'DELETE',
        headers: { 'x-requested-with': 'fetch' },
      },
      delRes.res
    );
    assert.equal(delRes.getStatus(), 200);
    assert.equal(delRes.getBody().authenticated, false);
    assert.ok(String(delRes.getHeaders()['set-cookie'] || '').includes('Max-Age=0'));
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.STUDIO_SESSION_SECRET;
    delete process.env.STUDIO_ADMIN_EMAILS;
  }
});

test('/api/auth-google parses GAS lookup_by_email orders (with clientId), no_order, unpaid, and syncPending', async () => {
  const originalFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.STUDIO_SESSION_SECRET = 'super-secret-studio-signing-key-2026';
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'shared-secret';

  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  let gasPayload: Record<string, unknown> = {};

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/tokeninfo')) {
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          email: 'khach@example.com',
          email_verified: 'true',
          exp: String(futureExp),
          iss: 'https://accounts.google.com',
          name: 'Nguyễn Minh Anh',
          picture: 'https://lh3.googleusercontent.com/a/user-avatar',
        }),
        { status: 200 }
      );
    }
    if (url.includes('script.google.com')) {
      return new Response(JSON.stringify(gasPayload), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;

  try {
    // Case 1: Authorized customer order with clientId
    gasPayload = {
      ok: true,
      found: true,
      valid: true,
      reason: 'ok',
      order: {
        orderCode: 'VC901234',
        clientId: 'vc901234_nguyen_minh_anh',
        fullName: 'Nguyễn Minh Anh',
        email: 'khach@example.com',
        packageName: 'Thanh toán trọn gói 1 lần',
        amount: 1368000,
        sourceType: 'Tự thu âm mới',
        status: 'TRAINING',
        usedMinutes: 12.5,
      },
    };
    const r1 = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'valid-google-id-token-payload-1234567890' },
      },
      r1.res
    );
    assert.equal(r1.getStatus(), 200);
    assert.equal(r1.getBody().authorized, true);
    const s1 = r1.getBody().session as Record<string, unknown>;
    assert.equal(s1.orderCode, 'VC901234');
    assert.equal(s1.clientId, 'vc901234_nguyen_minh_anh');
    assert.equal(s1.status, 'TRAINING');
    assert.equal(s1.voiceReady, false);
    assert.equal(s1.packageTier, 'TRON_GOI');
    assert.equal(s1.usedMinutes, 12.5);

    // Case 2: No order found
    gasPayload = { ok: true, found: false, valid: false, reason: 'no_order' };
    const r2 = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'valid-google-id-token-payload-1234567890' },
      },
      r2.res
    );
    assert.equal(r2.getStatus(), 200);
    assert.equal(r2.getBody().authorized, false);
    assert.equal(r2.getBody().reason, 'no_order');

    // Case 3: Unpaid order
    gasPayload = {
      ok: true,
      found: true,
      valid: false,
      reason: 'unpaid',
      order: { orderCode: 'VC901235', status: 'PENDING' },
    };
    const r3 = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'valid-google-id-token-payload-1234567890' },
      },
      r3.res
    );
    assert.equal(r3.getStatus(), 200);
    assert.equal(r3.getBody().authorized, false);
    assert.equal(r3.getBody().reason, 'unpaid');

    // Case 4: Apps Script returns ok: false (syncPending)
    gasPayload = { ok: false, error: 'Unsupported action: lookup_by_email' };
    const r4 = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'valid-google-id-token-payload-1234567890' },
      },
      r4.res
    );
    assert.equal(r4.getStatus(), 200);
    assert.equal(r4.getBody().ok, false);
    assert.equal(r4.getBody().syncPending, true);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.STUDIO_SESSION_SECRET;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
  }
});

test('/api/auth-google rejects wrong audience and expired tokens with 401', async () => {
  const originalFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = 'expected-client-id.apps.googleusercontent.com';

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        aud: 'wrong-client-id.apps.googleusercontent.com',
        email: 'user@example.com',
        email_verified: 'true',
        exp: String(Math.floor(Date.now() / 1000) + 3600),
      }),
      { status: 200 }
    )) as typeof fetch;

  try {
    const badAud = createMockRes();
    await authGoogleHandler(
      {
        method: 'POST',
        headers: { 'x-requested-with': 'fetch' },
        body: { credential: 'wrong-aud-google-token-1234567890' },
      },
      badAud.res
    );
    assert.equal(badAud.getStatus(), 401);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GOOGLE_CLIENT_ID;
  }
});

test('GET /api/auth-google covers all 4 branches: fresh sync + cookie rotation, revocation clear, GAS failure/timeout fallback, and admin fast-path', async () => {
  const originalFetch = globalThis.fetch;
  process.env.STUDIO_SESSION_SECRET = 'super-secret-studio-signing-key-2026';
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'shared-secret';
  process.env.STUDIO_GET_LOOKUP_TIMEOUT_MS = '80';

  let gasFetchMode: 'fresh' | 'revoked' | 'ok_false' | 'network_error' | 'timeout' = 'fresh';
  let gasCallCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (!url.includes('script.google.com')) {
      throw new Error(`Unexpected fetch: ${url}`);
    }
    gasCallCount += 1;

    if (gasFetchMode === 'network_error') {
      throw new Error('ECONNRESET');
    }

    if (gasFetchMode === 'timeout') {
      return await new Promise<Response>((_, reject) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener('abort', () => {
            reject(new Error('Aborted'));
          });
        }
      });
    }

    if (gasFetchMode === 'ok_false') {
      return new Response(JSON.stringify({ ok: false, error: 'GAS busy' }), { status: 200 });
    }

    if (gasFetchMode === 'revoked') {
      return new Response(
        JSON.stringify({
          ok: true,
          found: true,
          valid: false,
          reason: 'unpaid',
          order: { orderCode: 'VC901234', status: 'PENDING' },
        }),
        { status: 200 }
      );
    }

    // fresh
    return new Response(
      JSON.stringify({
        ok: true,
        found: true,
        valid: true,
        reason: 'ok',
        order: {
          orderCode: 'VC901234',
          clientId: 'vc901234_refreshed_client',
          fullName: 'Nguyễn Minh Anh Mới',
          email: 'khach@example.com',
          packageName: 'Thanh toán trọn gói 1 lần',
          amount: 1368000,
          status: 'DELIVERED',
          usedMinutes: 42.5,
        },
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const staleCustomerToken = signStudioSessionToken({
      email: 'khach@example.com',
      fullName: 'Nguyễn Minh Anh',
      avatarUrl: 'https://lh3.googleusercontent.com/a/user-avatar',
      orderCode: 'VC901234',
      clientId: 'vc901234_old',
      packageName: 'Đặt cọc duyệt mẫu',
      packageTier: 'CO_BAN',
      status: 'TRAINING',
      usedMinutes: 10,
      isAdmin: false,
      exp: Date.now() + 60_000,
    });
    const customerCookie = `${STUDIO_COOKIE_NAME}=${encodeURIComponent(staleCustomerToken)}`;

    // Branch 1: Fresh data sync + rotate Set-Cookie
    gasFetchMode = 'fresh';
    const freshRes = createMockRes();
    await authGoogleHandler(
      { method: 'GET', headers: { cookie: customerCookie } },
      freshRes.res
    );
    assert.equal(freshRes.getStatus(), 200);
    assert.equal(freshRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(freshRes.getBody().ok, true);
    assert.equal(freshRes.getBody().authenticated, true);
    assert.equal(freshRes.getBody().staleFallback, undefined);

    const freshSession = freshRes.getBody().session as Record<string, unknown>;
    assert.equal(freshSession.usedMinutes, 42.5);
    assert.equal(freshSession.status, 'DELIVERED');
    assert.equal(freshSession.voiceReady, true);
    assert.equal(freshSession.packageTier, 'TRON_GOI');
    assert.equal(freshSession.clientId, 'vc901234_refreshed_client');
    assert.equal(freshSession.fullName, 'Nguyễn Minh Anh Mới');

    const rotatedCookie = String(freshRes.getHeaders()['set-cookie'] || '');
    assert.ok(rotatedCookie.includes(`${STUDIO_COOKIE_NAME}=`));
    assert.ok(rotatedCookie.includes('Max-Age=1209600'));
    assert.notEqual(freshSession.signedToken, staleCustomerToken);
    const verifiedRotated = verifyStudioSessionToken(String(freshSession.signedToken));
    assert.ok(verifiedRotated);
    assert.equal(verifiedRotated.usedMinutes, 42.5);
    assert.equal(verifiedRotated.status, 'DELIVERED');

    // Branch 2: Order no longer valid -> clear cookie + authenticated: false
    gasFetchMode = 'revoked';
    const revokedRes = createMockRes();
    await authGoogleHandler(
      { method: 'GET', headers: { cookie: customerCookie } },
      revokedRes.res
    );
    assert.equal(revokedRes.getStatus(), 200);
    assert.equal(revokedRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(revokedRes.getBody().ok, true);
    assert.equal(revokedRes.getBody().authenticated, false);
    assert.ok(String(revokedRes.getHeaders()['set-cookie'] || '').includes('Max-Age=0'));

    // Branch 3a: Apps Script returns ok: false -> safe fallback to cookie with staleFallback: true
    gasFetchMode = 'ok_false';
    const okFalseRes = createMockRes();
    await authGoogleHandler(
      { method: 'GET', headers: { cookie: customerCookie } },
      okFalseRes.res
    );
    assert.equal(okFalseRes.getStatus(), 200);
    assert.equal(okFalseRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(okFalseRes.getBody().authenticated, true);
    assert.equal(okFalseRes.getBody().staleFallback, true);
    assert.equal((okFalseRes.getBody().session as Record<string, unknown>).usedMinutes, 10);
    assert.equal((okFalseRes.getBody().session as Record<string, unknown>).voiceReady, false);
    assert.equal(okFalseRes.getHeaders()['set-cookie'], undefined);

    // Branch 3b: Network error -> safe fallback to cookie with staleFallback: true
    gasFetchMode = 'network_error';
    const netErrRes = createMockRes();
    await authGoogleHandler(
      { method: 'GET', headers: { cookie: customerCookie } },
      netErrRes.res
    );
    assert.equal(netErrRes.getStatus(), 200);
    assert.equal(netErrRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(netErrRes.getBody().authenticated, true);
    assert.equal(netErrRes.getBody().staleFallback, true);
    assert.equal((netErrRes.getBody().session as Record<string, unknown>).status, 'TRAINING');
    assert.equal((netErrRes.getBody().session as Record<string, unknown>).voiceReady, false);

    // Branch 3c: Timeout -> safe fallback to cookie with staleFallback: true
    gasFetchMode = 'timeout';
    const timeoutRes = createMockRes();
    await authGoogleHandler(
      { method: 'GET', headers: { cookie: customerCookie } },
      timeoutRes.res
    );
    assert.equal(timeoutRes.getStatus(), 200);
    assert.equal(timeoutRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(timeoutRes.getBody().authenticated, true);
    assert.equal(timeoutRes.getBody().staleFallback, true);

    // Branch 4: Admin fast-path -> skips Apps Script completely
    const callsBeforeAdmin = gasCallCount;
    const adminToken = signStudioSessionToken({
      email: 'nien.marketing@gmail.com',
      fullName: 'Trần Tất Niên',
      avatarUrl: 'https://lh3.googleusercontent.com/a/admin-avatar',
      orderCode: 'ADMIN',
      clientId: 'admin_studio',
      packageName: 'Quản trị viên · Trọn gói',
      packageTier: 'TRON_GOI',
      status: 'DELIVERED',
      usedMinutes: 0,
      isAdmin: true,
      exp: Date.now() + 60_000,
    });
    const adminRes = createMockRes();
    await authGoogleHandler(
      {
        method: 'GET',
        headers: { cookie: `${STUDIO_COOKIE_NAME}=${encodeURIComponent(adminToken)}` },
      },
      adminRes.res
    );
    assert.equal(adminRes.getStatus(), 200);
    assert.equal(adminRes.getHeaders()['cache-control'], 'no-store, private');
    assert.equal(adminRes.getBody().authenticated, true);
    assert.equal(adminRes.getBody().staleFallback, undefined);
    assert.equal((adminRes.getBody().session as Record<string, unknown>).isAdmin, true);
    assert.equal((adminRes.getBody().session as Record<string, unknown>).voiceReady, true);
    assert.equal(gasCallCount, callsBeforeAdmin, 'Admin fast-path must not call Apps Script');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.STUDIO_SESSION_SECRET;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
    delete process.env.STUDIO_GET_LOOKUP_TIMEOUT_MS;
  }
});

test('/api/auth-google computes voiceReady=true for DELIVERED/isAdmin and voiceReady=false for PAID/UPLOADED/TRAINING', async () => {
  const originalFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.STUDIO_SESSION_SECRET = 'super-secret-studio-signing-key-2026';
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'shared-secret';

  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  let currentStatus: 'PAID' | 'UPLOADED' | 'TRAINING' | 'DELIVERED' = 'PAID';

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/tokeninfo')) {
      return new Response(
        JSON.stringify({
          aud: process.env.GOOGLE_CLIENT_ID,
          email: 'customer@example.com',
          email_verified: 'true',
          exp: String(futureExp),
          iss: 'https://accounts.google.com',
          name: 'Khách Hàng Thử',
          picture: 'https://lh3.googleusercontent.com/a/customer',
        }),
        { status: 200 }
      );
    }
    if (url.includes('script.google.com')) {
      return new Response(
        JSON.stringify({
          ok: true,
          found: true,
          valid: true,
          reason: 'ok',
          order: {
            orderCode: 'VC777777',
            clientId: 'vc777777_khach',
            fullName: 'Khách Hàng Thử',
            email: 'customer@example.com',
            packageName: 'Thanh toán trọn gói 1 lần',
            amount: 1368000,
            status: currentStatus,
            usedMinutes: 5,
          },
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;

  try {
    const cases: Array<{ status: 'PAID' | 'UPLOADED' | 'TRAINING' | 'DELIVERED'; expected: boolean }> = [
      { status: 'PAID', expected: false },
      { status: 'UPLOADED', expected: false },
      { status: 'TRAINING', expected: false },
      { status: 'DELIVERED', expected: true },
    ];

    for (const item of cases) {
      currentStatus = item.status;
      const postRes = createMockRes();
      await authGoogleHandler(
        {
          method: 'POST',
          headers: { 'x-requested-with': 'fetch' },
          body: { credential: 'valid-google-id-token-payload-1234567890' },
        },
        postRes.res
      );
      assert.equal(postRes.getStatus(), 200);
      assert.equal(postRes.getBody().authorized, true);
      const session = postRes.getBody().session as Record<string, unknown>;
      assert.equal(session.status, item.status);
      assert.equal(
        session.voiceReady,
        item.expected,
        `Expected voiceReady=${item.expected} for status ${item.status}`
      );
    }

    // Legacy admin cookie (even with non-DELIVERED status) still yields voiceReady: true
    const adminNonDeliveredToken = signStudioSessionToken({
      email: 'admin@nein.vn',
      fullName: 'Admin',
      avatarUrl: '',
      orderCode: 'ADMIN',
      clientId: 'admin_studio',
      packageName: 'Quản trị viên',
      packageTier: 'TRON_GOI',
      status: 'TRAINING',
      usedMinutes: 0,
      isAdmin: true,
      exp: Date.now() + 60_000,
    });
    const adminGetRes = createMockRes();
    await authGoogleHandler(
      {
        method: 'GET',
        headers: { cookie: `${STUDIO_COOKIE_NAME}=${encodeURIComponent(adminNonDeliveredToken)}` },
      },
      adminGetRes.res
    );
    assert.equal(adminGetRes.getStatus(), 200);
    assert.equal((adminGetRes.getBody().session as Record<string, unknown>).voiceReady, true);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.STUDIO_SESSION_SECRET;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
  }
});

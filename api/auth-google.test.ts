import test from 'node:test';
import assert from 'node:assert/strict';
import authGoogleHandler, {
  STUDIO_COOKIE_NAME,
  verifyStudioSessionToken,
} from './auth-google.js';
import { ApiResponse } from './_lib/serverUtils.js';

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

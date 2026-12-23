import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiRequest,
  ApiResponse,
  escapeHtml,
  formatVnd,
  getClientIp,
  isExcludedIp,
  normalizePhoneVN,
  PACKAGE_PRICES,
  readJsonBody,
  safeEqual,
  sha256Hex,
  splitNameVN,
  toIntlPhone84,
} from './serverUtils.js';
import metaCapiHandler from '../meta-capi.js';
import submitLeadHandler from '../submit-lead.js';
import checkOrderHandler from '../check-order.js';
import driveUploadHandler from '../drive-upload.js';
import sepayWebhookHandler from '../sepay-webhook.js';

function createMockRes(): {
  res: ApiResponse;
  getStatus: () => number;
  getBody: () => Record<string, unknown>;
} {
  let statusCode = 200;
  let jsonBody: Record<string, unknown> = {};
  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = (body || {}) as Record<string, unknown>;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
  };
}

test('serverUtils core helpers: safeEqual, sha256, phone, name, html, currency, IP', () => {
  assert.equal(safeEqual('secret-key-123', 'secret-key-123'), true);
  assert.equal(safeEqual('secret-key-123', 'secret-key-124'), false);
  assert.equal(safeEqual('short', 'longer-secret'), false);
  assert.equal(safeEqual('', ''), false);

  assert.equal(sha256Hex('Test@Nein.VN'), sha256Hex('test@nein.vn'));
  assert.equal(sha256Hex(''), '');
  assert.equal(sha256Hex('test@nein.vn').length, 64);

  assert.equal(normalizePhoneVN('+84 909 662 723'), '0909662723');
  assert.equal(normalizePhoneVN('84909662723'), '0909662723');
  assert.equal(toIntlPhone84('0909.662.723'), '84909662723');

  assert.deepEqual(splitNameVN('  Trần  Tất Niên '), { ln: 'trần', fn: 'tất niên' });
  assert.deepEqual(splitNameVN('Niên'), { ln: '', fn: 'niên' });
  assert.deepEqual(splitNameVN(''), { ln: '', fn: '' });

  assert.equal(escapeHtml('<script>"a&b"</script>'), '&lt;script&gt;&quot;a&amp;b&quot;&lt;/script&gt;');
  assert.equal(formatVnd(368000), '368.000đ');
  assert.equal(formatVnd(1368000), '1.368.000đ');

  assert.equal(PACKAGE_PRICES.GOI_CO_BAN.amount, 368000);
  assert.equal(PACKAGE_PRICES.GOI_TRON_GOI.amount, 1368000);

  const req: ApiRequest = {
    headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' },
    body: '{"hello":"world"}',
  };
  assert.equal(getClientIp(req), '203.0.113.5');
  assert.deepEqual(readJsonBody(req), { hello: 'world' });

  process.env.EXCLUDED_IPS = '1.2.3.4, 203.0.113.5';
  assert.equal(isExcludedIp('203.0.113.5'), true);
  assert.equal(isExcludedIp('8.8.8.8'), false);
  delete process.env.EXCLUDED_IPS;
});

test('/api/meta-capi rejects Purchase (403) and skips excluded IPs (200)', async () => {
  const m1 = createMockRes();
  await metaCapiHandler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '8.8.8.8' },
      body: { eventName: 'Purchase', eventId: 'VC123456' },
    },
    m1.res
  );
  assert.equal(m1.getStatus(), 403);
  assert.equal(m1.getBody().ok, false);

  process.env.EXCLUDED_IPS = '198.51.100.9';
  const m2 = createMockRes();
  await metaCapiHandler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '198.51.100.9' },
      body: { eventName: 'PageView', eventId: 'evt-1' },
    },
    m2.res
  );
  assert.equal(m2.getStatus(), 200);
  assert.equal(m2.getBody().skipped, true);
  assert.equal(m2.getBody().reason, 'excluded_ip');
  delete process.env.EXCLUDED_IPS;
});

test('/api/submit-lead ignores tampered client amount and uses authoritative server price', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; body?: string }> = [];

  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'top-secret';
  process.env.TELEGRAM_BOT_TOKEN = 'tg-token';
  process.env.TELEGRAM_CHAT_ID = '12345';
  process.env.META_PIXEL_ID = '1152957610863596';
  process.env.META_CAPI_TOKEN = 'meta-token';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, body });

    if (url.includes('script.google.com')) {
      return new Response(
        JSON.stringify({ ok: true, orderCode: 'VC555666', clientId: 'vc555666_tran_tat_nien' }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  try {
    const mock = createMockRes();
    await submitLeadHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '14.161.10.20', 'user-agent': 'TestBrowser/1.0' },
        body: {
          orderCode: 'VC555666',
          fullName: 'Trần Tất Niên',
          phone: '0909662723',
          email: 'hi@nein.vn',
          packageId: 'GOI_TRON_GOI',
          amount: 1000, // tampered client amount
        },
      },
      mock.res
    );

    assert.equal(mock.getStatus(), 200);
    assert.equal(mock.getBody().ok, true);
    assert.equal(mock.getBody().amount, 1368000);
    assert.equal(mock.getBody().orderCode, 'VC555666');

    const gasCall = calls.find((c) => c.url.includes('script.google.com'));
    assert.ok(gasCall?.body);
    const gasBody = JSON.parse(gasCall.body) as Record<string, unknown>;
    assert.equal(gasBody.amount, 1368000);
    assert.equal(gasBody.secret, 'top-secret');

    const capiCalls = calls.filter((c) => c.url.includes('graph.facebook.com'));
    assert.equal(capiCalls.length, 2);
    const eventNames = capiCalls.map((c) => {
      const parsed = JSON.parse(c.body || '{}') as { data: Array<{ event_name: string }> };
      return parsed.data[0].event_name;
    });
    assert.deepEqual(eventNames.sort(), ['InitiateCheckout', 'Lead']);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    delete process.env.META_PIXEL_ID;
    delete process.env.META_CAPI_TOKEN;
  }
});

test('/api/sepay-webhook enforces auth, ignores unrelated transactions, and fires Purchase CAPI on PAID', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; body?: string }> = [];

  process.env.SEPAY_WEBHOOK_API_KEY = 'sepay-live-key';
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'shared-secret';
  process.env.TELEGRAM_BOT_TOKEN = 'tg-token';
  process.env.TELEGRAM_CHAT_ID = '12345';
  process.env.META_PIXEL_ID = '1152957610863596';
  process.env.META_CAPI_TOKEN = 'meta-token';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, body });

    if (url.includes('script.google.com')) {
      return new Response(
        JSON.stringify({
          ok: true,
          status: 'PAID',
          orderCode: 'VC778899',
          clientId: 'vc778899_khach_hang',
          fullName: 'Nguyễn Minh Khôi',
          phone: '0912345678',
          email: 'khoi@example.com',
          packageName: 'Đặt cọc duyệt mẫu',
          driveFolderUrl: 'https://drive.google.com/drive/folders/abc',
          _fbp: 'fb.1.123.456',
          _fbc: 'fb.1.123.IwAR',
          clientIp: '14.161.10.20',
          userAgent: 'Mozilla/5.0',
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  try {
    // 1. Unauthorized key -> 401
    const unauth = createMockRes();
    await sepayWebhookHandler(
      {
        method: 'POST',
        headers: { authorization: 'Apikey wrong-key' },
        body: { transferType: 'in', content: 'VC778899', transferAmount: 368000 },
      },
      unauth.res
    );
    assert.equal(unauth.getStatus(), 401);

    // 2. Unrelated MB Bank transfer -> 200 ignored, NO Telegram/GAS call
    const unrelated = createMockRes();
    await sepayWebhookHandler(
      {
        method: 'POST',
        headers: { authorization: 'Apikey sepay-live-key' },
        body: { transferType: 'in', content: 'Tra tien cafe', transferAmount: 50000 },
      },
      unrelated.res
    );
    assert.equal(unrelated.getStatus(), 200);
    assert.equal(unrelated.getBody().ignored, true);
    assert.equal(calls.length, 0);

    // 3. Valid VC778899 transfer -> PAID triggers Telegram + Purchase CAPI with event_id = VC778899
    const paid = createMockRes();
    await sepayWebhookHandler(
      {
        method: 'POST',
        headers: { authorization: 'Apikey sepay-live-key' },
        body: {
          id: 'SP999',
          transferType: 'in',
          content: 'Chuyen khoan VC778899',
          transferAmount: 368000,
          transactionDate: '2026-12-23 10:00:00',
        },
      },
      paid.res
    );
    assert.equal(paid.getStatus(), 200);
    assert.equal(paid.getBody().success, true);

    const capiCall = calls.find((c) => c.url.includes('graph.facebook.com'));
    assert.ok(capiCall?.body);
    const capiBody = JSON.parse(capiCall.body) as {
      data: Array<{ event_name: string; event_id: string; custom_data: { value: number } }>;
    };
    assert.equal(capiBody.data[0].event_name, 'Purchase');
    assert.equal(capiBody.data[0].event_id, 'VC778899');
    assert.equal(capiBody.data[0].custom_data.value, 368000);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SEPAY_WEBHOOK_API_KEY;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    delete process.env.META_PIXEL_ID;
    delete process.env.META_CAPI_TOKEN;
  }
});

test('/api/drive-upload rejects invalid action and /api/check-order gates uploadToken by paid flag', async () => {
  const originalFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.APPS_SCRIPT_SHARED_SECRET = 'shared-secret';

  const badDrive = createMockRes();
  await driveUploadHandler(
    {
      method: 'POST',
      headers: {},
      body: { action: 'delete_everything' },
    },
    badDrive.res
  );
  assert.equal(badDrive.getStatus(), 400);

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        orderCode: 'VC112233',
        status: 'PENDING',
        uploadToken: 'should-not-leak',
      }),
      { status: 200 }
    )) as typeof fetch;

  try {
    const checkPending = createMockRes();
    await checkOrderHandler(
      {
        method: 'GET',
        headers: {},
        query: { orderCode: 'VC112233' },
      },
      checkPending.res
    );
    assert.equal(checkPending.getStatus(), 200);
    assert.equal(checkPending.getBody().paid, false);
    assert.equal(checkPending.getBody().uploadToken, undefined);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.APPS_SCRIPT_URL;
    delete process.env.APPS_SCRIPT_SHARED_SECRET;
  }
});

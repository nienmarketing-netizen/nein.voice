import {
  ApiRequest,
  ApiResponse,
  getClientIp,
  getHeader,
  isExcludedIp,
  readJsonBody,
  sendMetaCapiEvent,
} from './_lib/serverUtils.js';

const ALLOWED_CAPI_EVENTS = new Set([
  'PageView',
  'ViewContent',
  'EngagedContent',
  'AddToCart',
  'InitiateCheckout',
]);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const body = readJsonBody(req);
  const eventName = String(body.eventName || '').trim();

  if (eventName === 'Purchase') {
    res.status(403).json({
      ok: false,
      error: 'Purchase CAPI is restricted to verified payment webhooks.',
    });
    return;
  }

  if (!ALLOWED_CAPI_EVENTS.has(eventName)) {
    res.status(400).json({ ok: false, error: 'Unsupported eventName.' });
    return;
  }

  const clientIp = getClientIp(req);
  if (isExcludedIp(clientIp)) {
    res.status(200).json({ ok: true, skipped: true, reason: 'excluded_ip' });
    return;
  }

  const userAgent = getHeader(req, 'user-agent');
  const eventId =
    String(body.eventId || body.eventID || '').trim() ||
    `${eventName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const eventSourceUrl = String(body.eventSourceUrl || '').trim();
  const fbp = String(body.fbp || body._fbp || '').trim();
  const fbc = String(body.fbc || body._fbc || '').trim();
  const customData =
    body.customData && typeof body.customData === 'object' && !Array.isArray(body.customData)
      ? (body.customData as Record<string, unknown>)
      : undefined;

  await sendMetaCapiEvent({
    eventName,
    eventId,
    eventSourceUrl,
    clientIp,
    userAgent,
    fbp,
    fbc,
    customData,
  });

  res.status(200).json({ ok: true });
}

import {
  ApiRequest,
  ApiResponse,
  callAppsScriptPost,
  escapeHtml,
  formatVnd,
  getClientIp,
  getHeader,
  isExcludedIp,
  isValidPackageId,
  normalizePhoneVN,
  PACKAGE_PRICES,
  readJsonBody,
  sendMetaCapiEvent,
  sendTelegram,
  toIntlPhone84,
  validateEmailAddress,
  validatePhoneVN,
} from './_lib/serverUtils.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const body = readJsonBody(req);
  const fullName = String(body.fullName || '').trim();
  const rawPhone = String(body.phone || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const rawPackageId = String(body.packageId || '').trim();

  if (fullName.length < 2) {
    res.status(400).json({ ok: false, error: 'Vui lòng nhập họ và tên đầy đủ.' });
    return;
  }

  if (!validatePhoneVN(rawPhone)) {
    res.status(400).json({
      ok: false,
      error: 'Số điện thoại Việt Nam chưa hợp lệ (10 số, đầu 03 / 05 / 07 / 08 / 09).',
    });
    return;
  }

  if (!validateEmailAddress(email)) {
    res.status(400).json({ ok: false, error: 'Email chưa đúng định dạng.' });
    return;
  }

  if (!isValidPackageId(rawPackageId)) {
    res.status(400).json({ ok: false, error: 'Gói dịch vụ không hợp lệ.' });
    return;
  }

  // Always enforce authoritative server-side pricing (never trust req.body.amount)
  const selectedPkg = PACKAGE_PRICES[rawPackageId];
  const phone = normalizePhoneVN(rawPhone);
  const rawOrderCode = String(body.orderCode || '').trim().toUpperCase();
  const preOrderCode = /^VC\d{6}$/.test(rawOrderCode) ? rawOrderCode : '';
  const sourceType =
    String(body.sourceType || '').trim() || 'Tự thu âm mới 12–15 phút';

  const utm_source = String(body.utm_source || '').trim();
  const utm_medium = String(body.utm_medium || '').trim();
  const utm_campaign = String(body.utm_campaign || '').trim();
  const utm_content = String(body.utm_content || '').trim();
  const fbclid = String(body.fbclid || '').trim();
  const gclid = String(body.gclid || '').trim();
  const _fbp = String(body._fbp || body.fbp || '').trim();
  const _fbc = String(body._fbc || body.fbc || '').trim();
  const eventSourceUrl = String(body.eventSourceUrl || '').trim();

  const clientIp = getClientIp(req);
  const userAgent = getHeader(req, 'user-agent');

  try {
    const gasRes = await callAppsScriptPost({
      action: 'create_lead',
      ...(preOrderCode ? { orderCode: preOrderCode } : {}),
      fullName,
      phone,
      email,
      packageId: selectedPkg.id,
      packageName: selectedPkg.name,
      amount: selectedPkg.amount,
      sourceType,
      utm_source,
      utm_medium,
      utm_campaign,
      utm_content,
      fbclid,
      gclid,
      _fbp,
      _fbc,
      clientIp,
      userAgent,
    });

    if (!gasRes.ok) {
      res.status(502).json({
        ok: false,
        error: String(gasRes.error || 'Không thể khởi tạo đơn hàng lúc này. Vui lòng thử lại.'),
      });
      return;
    }

    const officialOrderCode = String(gasRes.orderCode || preOrderCode).trim().toUpperCase();
    const clientId = String(gasRes.clientId || '').trim();
    const intlPhone = toIntlPhone84(phone);
    const zaloDirectUrl = intlPhone ? `https://zalo.me/${intlPhone}` : '';

    const utmSummary = [utm_source, utm_medium, utm_campaign, utm_content]
      .filter(Boolean)
      .join(' / ');

    const telegramLines = [
      '🆕 <b>ĐƠN MỚI CHỜ QUÉT QR — NEIN // VOICE</b>',
      `• Mã đơn: <code>${escapeHtml(officialOrderCode)}</code>`,
      ...(clientId ? [`• Client ID: <code>${escapeHtml(clientId)}</code>`] : []),
      `• Khách hàng: ${escapeHtml(fullName)}`,
      `• SĐT/Zalo: ${escapeHtml(phone)}${
        zaloDirectUrl ? ` · <a href="${zaloDirectUrl}">Mở Zalo ngay</a>` : ''
      }`,
      `• Email: ${escapeHtml(email)}`,
      `• Gói: ${escapeHtml(selectedPkg.name)} (<b>${formatVnd(selectedPkg.amount)}</b>)`,
      `• Nguồn giọng: ${escapeHtml(sourceType)}`,
      ...(utmSummary ? [`• UTM: ${escapeHtml(utmSummary)}`] : []),
    ];

    const tasks: Array<Promise<unknown>> = [sendTelegram(telegramLines.join('\n'))];

    if (!isExcludedIp(clientIp)) {
      const commonCapi = {
        eventSourceUrl,
        email,
        phone,
        fullName,
        externalId: officialOrderCode,
        fbp: _fbp,
        fbc: _fbc,
        clientIp,
        userAgent,
        customData: {
          currency: 'VND',
          value: selectedPkg.amount,
          content_name: selectedPkg.name,
          order_id: officialOrderCode,
        },
      };

      tasks.push(
        sendMetaCapiEvent({
          ...commonCapi,
          eventName: 'Lead',
          eventId: `${officialOrderCode}_lead`,
        }),
        sendMetaCapiEvent({
          ...commonCapi,
          eventName: 'InitiateCheckout',
          eventId: `${officialOrderCode}_ic`,
        })
      );
    }

    await Promise.allSettled(tasks);

    res.status(200).json({
      ok: true,
      orderCode: officialOrderCode,
      clientId,
      amount: selectedPkg.amount,
      packageName: selectedPkg.name,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Không thể kết nối hệ thống xử lý đơn hàng. Vui lòng thử lại.',
    });
  }
}

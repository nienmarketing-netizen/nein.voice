import {
  ApiRequest,
  ApiResponse,
  callAppsScriptPost,
  escapeHtml,
  formatVnd,
  getHeader,
  getQueryParam,
  readJsonBody,
  safeEqual,
  sendMetaCapiEvent,
  sendTelegram,
  toIntlPhone84,
} from './_lib/serverUtils.js';

function extractSepayApiKey(req: ApiRequest): string {
  const authHeader = getHeader(req, 'authorization');
  if (authHeader) {
    const match = authHeader.match(/^(?:Apikey|Bearer)\s+(.+)$/i);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return getQueryParam(req, 'apikey');
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method Not Allowed' });
    return;
  }

  const expectedKey = String(process.env.SEPAY_WEBHOOK_API_KEY || '').trim();
  const providedKey = extractSepayApiKey(req);

  if (!expectedKey || !providedKey || !safeEqual(providedKey, expectedKey)) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }

  const payload = readJsonBody(req);
  const transferType = String(payload.transferType || '').trim().toLowerCase();

  if (transferType !== 'in') {
    res.status(200).json({ success: true, ignored: true });
    return;
  }

  const content = String(payload.content || '').trim();
  const code = String(payload.code || '').trim();
  const combined = `${content} ${code}`;
  const orderMatch = combined.match(/VC\d{6}/i);

  // Silently ignore unrelated personal transactions on MB Bank 130291999999
  if (!orderMatch) {
    res.status(200).json({ success: true, ignored: true });
    return;
  }

  const orderCode = orderMatch[0].toUpperCase();
  const transferAmount = Number(payload.transferAmount || 0);
  const transactionId = String(payload.id || payload.referenceCode || '').trim();
  const transactionDate = String(payload.transactionDate || '').trim();

  try {
    const gasRes = await callAppsScriptPost({
      action: 'mark_paid',
      orderCode,
      transferAmount,
      transactionId,
      content,
      transactionDate,
    });

    const fullName = String(gasRes.fullName || '').trim();
    const phone = String(gasRes.phone || '').trim();
    const email = String(gasRes.email || '').trim();
    const packageName = String(gasRes.packageName || '').trim();
    const clientId = String(gasRes.clientId || '').trim();
    const driveFolderUrl = String(gasRes.driveFolderUrl || '').trim();
    const uploadLink = String(gasRes.uploadLink || '').trim();
    const emailError = String(gasRes.emailError || '').trim();
    const expectedAmount = Number(gasRes.expectedAmount || gasRes.amount || 0);
    const totalPaid = Number(gasRes.totalPaid || transferAmount);
    const fbp = String(gasRes._fbp || gasRes.fbp || '').trim();
    const fbc = String(gasRes._fbc || gasRes.fbc || '').trim();
    const clientIp = String(gasRes.clientIp || '').trim();
    const userAgent = String(gasRes.userAgent || '').trim();

    const intlPhone = toIntlPhone84(phone);
    const zaloUrl = intlPhone ? `https://zalo.me/${intlPhone}` : '';

    // Branch 1: Order not found
    if (
      gasRes.notFound === true ||
      (!gasRes.ok && /not\s*found/i.test(String(gasRes.error || '')))
    ) {
      await sendTelegram(
        [
          '⚠️ <b>NHẬN TIỀN LẠ KHÔNG KHỚP ĐƠN</b>',
          `• Mã trích xuất: <code>${escapeHtml(orderCode)}</code>`,
          `• Số tiền: <b>${formatVnd(transferAmount)}</b>`,
          `• Nội dung CK: ${escapeHtml(content)}`,
          `• Mã GD SePay: <code>${escapeHtml(transactionId)}</code>`,
        ].join('\n')
      );
      res.status(200).json({ success: true });
      return;
    }

    // Branch 2: Duplicate or already paid
    if (gasRes.duplicate === true || gasRes.alreadyPaid === true) {
      res.status(200).json({ success: true });
      return;
    }

    // Branch 3: Underpaid
    if (gasRes.underpaid === true) {
      await sendTelegram(
        [
          `⚠️ <b>CHUYỂN THIẾU TIỀN — ${escapeHtml(orderCode)}</b>`,
          ...(fullName ? [`• Khách hàng: ${escapeHtml(fullName)}`] : []),
          ...(phone
            ? [
                `• SĐT/Zalo: ${escapeHtml(phone)}${
                  zaloUrl ? ` · <a href="${zaloUrl}">Mở Zalo khách</a>` : ''
                }`,
              ]
            : []),
          `• Số nhận được: <b>${formatVnd(transferAmount)}</b>`,
          ...(expectedAmount > 0 ? [`• Yêu cầu: <b>${formatVnd(expectedAmount)}</b>`] : []),
          `• Nội dung CK: ${escapeHtml(content)}`,
        ].join('\n')
      );
      res.status(200).json({ success: true });
      return;
    }

    // Branch 4: Final payment (2nd installment after 368K deposit)
    if (gasRes.isFinalPayment === true) {
      const tgMsg = [
        '💰 <b>THANH TOÁN NỐT ĐỢT 2 — HOÀN TẤT TRỌN GÓI</b>',
        `• Mã đơn: <code>${escapeHtml(orderCode)}</code>`,
        ...(clientId ? [`• CLIENT_ID: <code>${escapeHtml(clientId)}</code>`] : []),
        ...(fullName ? [`• Khách hàng: ${escapeHtml(fullName)}`] : []),
        ...(phone
          ? [
              `• SĐT/Zalo: ${escapeHtml(phone)}${
                zaloUrl ? ` · <a href="${zaloUrl}">Mở Zalo ngay</a>` : ''
              }`,
            ]
          : []),
        `• Đợt 2 vừa nhận: <b>${formatVnd(transferAmount)}</b>`,
        `• Tổng đã thanh toán: <b>${formatVnd(totalPaid)}</b>`,
        ...(driveFolderUrl ? [`• Thư mục 01_raw_audio: ${escapeHtml(driveFolderUrl)}`] : []),
      ].join('\n');

      await Promise.allSettled([
        sendTelegram(tgMsg),
        sendMetaCapiEvent({
          eventName: 'Purchase',
          eventId: `${orderCode}_final`,
          eventSourceUrl: 'https://voice.nein.vn/ldp',
          email,
          phone,
          fullName,
          externalId: orderCode,
          fbp,
          fbc,
          clientIp,
          userAgent,
          customData: {
            currency: 'VND',
            value: transferAmount,
            order_id: orderCode,
            content_name: packageName || 'nein. Voice — Thanh toán đợt 2',
          },
        }),
      ]);

      res.status(200).json({ success: true });
      return;
    }

    // Branch 5: First payment activated (ok && status === 'PAID')
    if (gasRes.ok && String(gasRes.status || '').trim().toUpperCase() === 'PAID') {
      const tgLines = [
        '💰 <b>TIỀN ĐÃ VỀ — KÍCH HOẠT THÀNH CÔNG</b>',
        `• Mã đơn: <code>${escapeHtml(orderCode)}</code>`,
        ...(clientId ? [`• CLIENT_ID: <code>${escapeHtml(clientId)}</code>`] : []),
        ...(fullName ? [`• Khách hàng: ${escapeHtml(fullName)}`] : []),
        ...(phone
          ? [
              `• SĐT/Zalo: ${escapeHtml(phone)}${
                zaloUrl ? ` · <a href="${zaloUrl}">Mở Zalo ngay</a>` : ''
              }`,
            ]
          : []),
        `• Số tiền: <b>${formatVnd(transferAmount)}</b>`,
        ...(transactionId ? [`• Mã GD SePay: <code>${escapeHtml(transactionId)}</code>`] : []),
        ...(driveFolderUrl ? [`• Thư mục 01_raw_audio: ${escapeHtml(driveFolderUrl)}`] : []),
      ];

      if (emailError) {
        tgLines.push(
          '',
          `⚠️ <b>Cảnh báo lỗi gửi email:</b> ${escapeHtml(emailError)}`
        );
        if (uploadLink) {
          tgLines.push(`👉 Gửi tay link phòng thu: ${escapeHtml(uploadLink)}`);
        }
      }

      await Promise.allSettled([
        sendTelegram(tgLines.join('\n')),
        sendMetaCapiEvent({
          eventName: 'Purchase',
          eventId: orderCode,
          eventSourceUrl: 'https://voice.nein.vn/ldp',
          email,
          phone,
          fullName,
          externalId: orderCode,
          fbp,
          fbc,
          clientIp,
          userAgent,
          customData: {
            currency: 'VND',
            value: transferAmount,
            order_id: orderCode,
            content_name: packageName || 'nein. Voice',
          },
        }),
      ]);

      res.status(200).json({ success: true });
      return;
    }

    // Any other response from GAS -> still return HTTP 200 to stop SePay retry storms
    res.status(200).json({ success: true });
  } catch (err) {
    await sendTelegram(
      [
        `⚠️ <b>LỖI XỬ LÝ WEBHOOK SEPAY — ${escapeHtml(orderCode)}</b>`,
        `• Số tiền: <b>${formatVnd(transferAmount)}</b>`,
        `• Chi tiết: ${escapeHtml(err instanceof Error ? err.message : String(err))}`,
      ].join('\n')
    );
    res.status(200).json({ success: true });
  }
}

import {
  ApiRequest,
  ApiResponse,
  callAppsScriptGet,
  getQueryParam,
} from './_lib/serverUtils.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const action = getQueryParam(req, 'action');

  try {
    if (action === 'verify_token') {
      const order = (getQueryParam(req, 'order') || getQueryParam(req, 'orderCode')).toUpperCase();
      const token = getQueryParam(req, 'token');

      if (!order || !token) {
        res.status(200).json({
          ok: true,
          valid: false,
          error: 'Thiếu mã đơn hàng hoặc mã xác thực.',
        });
        return;
      }

      const gasRes = await callAppsScriptGet({
        action: 'verify_token',
        order,
        token,
      });

      res.status(200).json(gasRes);
      return;
    }

    const orderCode = (getQueryParam(req, 'orderCode') || getQueryParam(req, 'order')).toUpperCase();
    if (!orderCode || !/^VC\d{6}$/.test(orderCode)) {
      res.status(400).json({
        ok: false,
        paid: false,
        orderCode,
        status: 'PENDING',
        error: 'Mã đơn hàng không hợp lệ.',
      });
      return;
    }

    const gasRes = await callAppsScriptGet({
      action: 'check_payment',
      order: orderCode,
    });

    const status = String(gasRes.status || 'PENDING').trim().toUpperCase();
    const paid = gasRes.paid === true || status === 'PAID' || status === 'UPLOADED';

    const responseBody: Record<string, unknown> = {
      ok: Boolean(gasRes.ok),
      paid,
      orderCode: String(gasRes.orderCode || orderCode),
      status,
    };

    if (paid) {
      if (gasRes.uploadToken) {
        responseBody.uploadToken = String(gasRes.uploadToken);
      }
      if (gasRes.paidAt) {
        responseBody.paidAt = String(gasRes.paidAt);
      }
    }

    if (gasRes.totalPaid !== undefined && gasRes.totalPaid !== null && gasRes.totalPaid !== '') {
      responseBody.totalPaid = Number(gasRes.totalPaid);
    }

    if (gasRes.error) {
      responseBody.error = String(gasRes.error);
    }

    res.status(200).json(responseBody);
  } catch (err) {
    res.status(502).json({
      ok: false,
      paid: false,
      status: 'PENDING',
      error:
        err instanceof Error
          ? err.message
          : 'Không thể kiểm tra trạng thái đơn hàng lúc này.',
    });
  }
}

import {
  ApiRequest,
  ApiResponse,
  callAppsScriptPost,
  readJsonBody,
} from './_lib/serverUtils.js';

const ALLOWED_DRIVE_ACTIONS = new Set([
  'init_drive_upload',
  'upload_file_base64',
  'complete_upload',
]);

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const body = readJsonBody(req);
  const action = String(body.action || '').trim();

  if (!ALLOWED_DRIVE_ACTIONS.has(action)) {
    res.status(400).json({ ok: false, error: 'Unsupported drive upload action.' });
    return;
  }

  try {
    const gasRes = await callAppsScriptPost(body);
    res.status(200).json(gasRes);
  } catch (err) {
    res.status(502).json({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ tải file Studio. Vui lòng thử lại.',
    });
  }
}

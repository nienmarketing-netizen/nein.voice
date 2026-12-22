/**
 * ============================================================================
 * NEIN // VOICE — GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * Tài khoản triển khai: nien.marketing@gmail.com
 * ============================================================================
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH (5 PHÚT):
 * 1. Tạo 1 Google Sheet mới trong tài khoản nien.marketing@gmail.com.
 * 2. Vào menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Trong Apps Script -> Cài đặt dự án (Project Settings) -> bật tuỳ chọn:
 *    "Hiển thị tệp kê khai 'appsscript.json' trong trình chỉnh sửa".
 * 4. Dán nội dung file `backend/appsscript.json` vào file `appsscript.json`
 *    (khai báo đủ 4 quyền: spreadsheets, drive, script.send_mail, script.external_request).
 * 5. Dán toàn bộ nội dung file này vào `Code.gs` và cập nhật các hằng số CONFIG bên dưới.
 * 6. Bấm Triển khai (Deploy) -> Triển khai mới (New deployment) -> Ứng dụng web (Web app):
 *    - Thực thi với tư cách (Execute as): Tôi (nien.marketing@gmail.com)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 *    -> Sao chép Web App URL (`https://script.google.com/macros/s/.../exec`).
 * 7. Cấu hình SePay Webhook (my.sepay.vn -> Tích hợp -> Webhooks):
 *    - URL Webhook: https://script.google.com/macros/s/.../exec?apikey=YOUR_SEPAY_API_KEY
 *      (LƯU Ý BẮT BUỘC: truyền ?apikey=... trên URL vì Google Apps Script doPost
 *      không đọc được HTTP Authorization Header).
 *    - Sự kiện: Giao dịch tiền vào (in).
 * 8. Gắn Web App URL vào biến môi trường `VITE_APPS_SCRIPT_URL` trên Vercel và Redeploy.
 * ============================================================================
 */

// ==================== CẤU HÌNH HỆ THỐNG ====================
const CONFIG = {
  SHEET_NAME: 'Orders',
  ROOT_DRIVE_FOLDER_NAME: 'VieNeu_Factory',
  FRONTEND_URL: 'https://voice.nein.vn',                   // Không có dấu / ở cuối
  SEPAY_API_KEY: 'CHANGE_ME_SEPAY_SECRET_KEY',             // Phải khớp với ?apikey=... trên SePay Webhook
  TELEGRAM_BOT_TOKEN: '',                                  // Tùy chọn: Token bot Telegram
  TELEGRAM_CHAT_ID: '',                                    // Tùy chọn: Chat ID nhận thông báo
  OWNER_EMAIL: 'nien.marketing@gmail.com',
  META_PIXEL_ID: '',                                       // Tùy chọn: Meta Pixel ID để bắn CAPI Server-side
  META_CAPI_TOKEN: '',                                     // Tùy chọn: Meta Conversions API Access Token
  BRAND_NAME: 'NEIN // VOICE',
  SUPPORT_ZALO_URL: 'https://zalo.me/0909000000',          // TODO BEFORE GO-LIVE: Thay link Zalo thật
};

// Bảng giá khóa cứng phía Server (tuyệt đối không tin tưởng payload.amount từ Frontend)
const PACKAGE_PRICES = {
  GOI_CO_BAN: { name: 'Đặt cọc duyệt mẫu', amount: 368000 },
  GOI_TRON_GOI: { name: 'Thanh toán trọn gói 1 lần', amount: 1368000 },
};

const HEADERS = [
  'CreatedAt',
  'OrderCode',
  'ClientId',
  'FullName',
  'Phone',
  'Email',
  'PackageName',
  'Amount',
  'SourceType',
  'Status',
  'PaidAt',
  'TransactionId',
  'UploadToken',
  'DriveFolderUrl',
  'UploadedFiles',
  'ExternalLink',
  'Note',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'fbclid',
  'gclid',
  '_fbp',
  '_fbc',
];

const COL = {};
HEADERS.forEach(function (name, idx) {
  COL[name] = idx + 1;
});

// ==================== ENTRY POINTS ====================

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || '').trim();

    if (action === 'check_payment') {
      return jsonResponse_(handleCheckPayment_(params));
    }

    if (action === 'verify_token') {
      return jsonResponse_(handleVerifyToken_(params));
    }

    return jsonResponse_({
      ok: true,
      service: CONFIG.BRAND_NAME,
      message: CONFIG.BRAND_NAME + ' Apps Script API is running.',
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    const params = (e && e.parameter) || {};

    // 1. Nhánh SePay Webhook (nhận diện qua transferType === "in" & nội dung có mã VCxxxxxx)
    if (isSepayWebhookPayload_(payload)) {
      return jsonResponse_(handleSepayWebhook_(payload, params));
    }

    // Các giao dịch ngân hàng khác từ SePay Webhook không chứa mã VCxxxxxx hoặc không phải tiền vào -> bỏ qua sạch
    if (payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'transferType')) {
      return jsonResponse_({ success: true, ok: true, ignored: true });
    }

    const action = String(payload.action || '').trim();

    // 2. Tạo Lead mới từ Landing Page
    if (action === 'create_lead') {
      return jsonResponse_(handleCreateLead_(payload));
    }

    // 3. Khởi tạo Google Drive Resumable Upload trực tiếp từ trình duyệt
    if (action === 'init_drive_upload') {
      return jsonResponse_(handleInitDriveUpload_(payload));
    }

    // 4. Upload dự phòng dạng Base64 cho file nhỏ (<10MB)
    if (action === 'upload_file_base64') {
      return jsonResponse_(handleUploadFileBase64_(payload));
    }

    // 5. Xác nhận khách đã upload xong toàn bộ file
    if (action === 'complete_upload') {
      return jsonResponse_(handleCompleteUpload_(payload));
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

// ==================== 1. CREATE LEAD ====================

function handleCreateLead_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const sheet = getOrCreateOrdersSheet_();
    const orderCode = generateUniqueOrderCode_(sheet);
    const uploadToken = generateRandomToken_(32);
    const createdAt = formatDateTimeVN_(new Date());

    const fullName = String(payload.fullName || '').trim();
    const phone = normalizePhoneVN_(String(payload.phone || ''));
    const email = String(payload.email || '').trim().toLowerCase();
    const packageKey = String(payload.packageId || '').trim();
    const selectedPackage = Object.prototype.hasOwnProperty.call(PACKAGE_PRICES, packageKey)
      ? PACKAGE_PRICES[packageKey]
      : PACKAGE_PRICES.GOI_CO_BAN;
    const packageName = selectedPackage.name;
    const amount = selectedPackage.amount;
    const sourceType = String(payload.sourceType || 'Tự thu âm mới 12–15 phút').trim();

    if (!fullName || !phone || !email) {
      return { ok: false, error: 'Thiếu thông tin bắt buộc (Họ tên, SĐT, Email).' };
    }

    const clientId = buildClientId_(orderCode, fullName);

    const row = [
      createdAt,
      orderCode,
      clientId,
      fullName,
      "'" + phone,
      email,
      packageName,
      amount,
      sourceType,
      'PENDING',
      '', // PaidAt
      '', // TransactionId
      uploadToken,
      '', // DriveFolderUrl
      '', // UploadedFiles
      '', // ExternalLink
      '', // Note
      String(payload.utm_source || ''),
      String(payload.utm_medium || ''),
      String(payload.utm_campaign || ''),
      String(payload.utm_content || ''),
      String(payload.fbclid || ''),
      String(payload.gclid || ''),
      String(payload._fbp || ''),
      String(payload._fbc || ''),
    ];

    sheet.appendRow(row);

    const tgMsg =
      '🆕 <b>LEAD MỚI — ' + CONFIG.BRAND_NAME + '</b>\n' +
      '• Mã đơn: <code>' + orderCode + '</code>\n' +
      '• Client ID: <code>' + clientId + '</code>\n' +
      '• Khách hàng: ' + escapeHtml_(fullName) + '\n' +
      '• SĐT/Zalo: ' + escapeHtml_(phone) + '\n' +
      '• Email: ' + escapeHtml_(email) + '\n' +
      '• Gói: ' + escapeHtml_(packageName) + ' (' + formatVnd_(amount) + ')\n' +
      '• Nguồn giọng: ' + escapeHtml_(sourceType) + '\n' +
      (payload.utm_source
        ? '• UTM: ' + escapeHtml_(payload.utm_source + ' / ' + (payload.utm_campaign || '-'))
        : '');

    sendTelegram_(tgMsg);

    return {
      ok: true,
      orderCode: orderCode,
      clientId: clientId,
      amount: amount,
      packageName: packageName,
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 2. SEPAY WEBHOOK (?apikey=...) ====================

function isSepayWebhookPayload_(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (String(payload.transferType || '').toLowerCase() !== 'in') return false;
  const combinedText = String(payload.content || '') + ' ' + String(payload.code || '');
  return /VC\d{6}/i.test(combinedText);
}

function handleSepayWebhook_(payload, queryParams) {
  // BẮT BUỘC xác thực qua query param ?apikey=... vì GAS doPost không đọc được HTTP Headers
  const providedKey = String((queryParams && queryParams.apikey) || '').trim();
  if (!providedKey || providedKey !== CONFIG.SEPAY_API_KEY) {
    return { success: false, ok: false, error: 'Unauthorized: Invalid apikey query parameter.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const sheet = getOrCreateOrdersSheet_();
    const txId = String(payload.id || payload.referenceCode || '').trim();
    const combinedText = String(payload.content || '') + ' ' + String(payload.code || '');
    const orderMatch = combinedText.toUpperCase().match(/VC\d{6}/);

    if (!orderMatch) {
      return { success: true, ok: true, ignored: true, reason: 'No matching VC order code.' };
    }

    const orderCode = orderMatch[0];
    const transferAmount = Number(payload.transferAmount || 0);

    // Chống xử lý trùng TransactionId từ SePay retry
    if (txId && isTransactionIdProcessed_(sheet, txId)) {
      return { success: true, ok: true, duplicate: true, orderCode: orderCode };
    }

    const found = findOrderRow_(sheet, orderCode);
    if (!found) {
      return { success: true, ok: false, error: 'Order not found: ' + orderCode };
    }

    const rowIdx = found.rowIndex;
    const rowData = found.values;
    const currentStatus = String(rowData[COL.Status - 1] || '').trim();
    const expectedAmount = Number(rowData[COL.Amount - 1] || 0);

    if (currentStatus === 'PAID' || currentStatus === 'UPLOADED') {
      return { success: true, ok: true, alreadyPaid: true, orderCode: orderCode };
    }

    if (transferAmount < expectedAmount) {
      sendTelegram_(
        '⚠️ <b>CHUYỂN THIẾU TIỀN — ' + orderCode + '</b>\n' +
        '• Nhận được: ' + formatVnd_(transferAmount) + '\n' +
        '• Yêu cầu: ' + formatVnd_(expectedAmount) + '\n' +
        '• Nội dung: ' + escapeHtml_(String(payload.content || ''))
      );
      return {
        success: true,
        ok: false,
        error: 'Insufficient transfer amount.',
      };
    }

    const fullName = String(rowData[COL.FullName - 1] || '').trim();
    const phone = String(rowData[COL.Phone - 1] || '').replace(/^'/, '').trim();
    const email = String(rowData[COL.Email - 1] || '').trim();
    const packageName = String(rowData[COL.PackageName - 1] || '').trim();
    const uploadToken = String(rowData[COL.UploadToken - 1] || '').trim();
    const fbp = String(rowData[COL._fbp - 1] || '').trim();
    const fbc = String(rowData[COL._fbc - 1] || '').trim();

    // Tạo thư mục Google Drive chuẩn Colab: VieNeu_Factory/02_clients/<client_id>/01_raw_audio
    const clientId = String(rowData[COL.ClientId - 1] || '').trim() || buildClientId_(orderCode, fullName);
    const folder = getOrCreateCustomerFolder_(orderCode, fullName);
    const folderUrl = folder.getUrl();
    const paidAt = formatDateTimeVN_(new Date());

    sheet.getRange(rowIdx, COL.ClientId).setValue(clientId);
    sheet.getRange(rowIdx, COL.Status).setValue('PAID');
    sheet.getRange(rowIdx, COL.PaidAt).setValue(paidAt);
    sheet.getRange(rowIdx, COL.TransactionId).setValue(txId || ('SEPAY_' + Date.now()));
    sheet.getRange(rowIdx, COL.DriveFolderUrl).setValue(folderUrl);

    const uploadLink =
      CONFIG.FRONTEND_URL.replace(/\/+$/, '') +
      '/upload?order=' + encodeURIComponent(orderCode) +
      '&token=' + encodeURIComponent(uploadToken);

    // Gửi Email HTML xác nhận kèm link /upload (bọc try/catch riêng để không chặn Meta CAPI & Telegram)
    let emailError = '';
    try {
      sendConfirmationEmail_({
        to: email,
        fullName: fullName,
        orderCode: orderCode,
        packageName: packageName,
        amount: expectedAmount,
        uploadLink: uploadLink,
      });
    } catch (mailErr) {
      emailError = mailErr && mailErr.message ? mailErr.message : String(mailErr);
      Logger.log('sendConfirmationEmail_ failed for ' + orderCode + ': ' + emailError);
    }

    // Bắn Meta Conversions API (Server-side Purchase) với event_id = orderCode để deduplicate
    sendMetaCapiPurchase_({
      orderCode: orderCode,
      amount: expectedAmount,
      email: email,
      phone: phone,
      fbp: fbp,
      fbc: fbc,
      packageName: packageName,
    });

    // Báo Telegram đã nhận thanh toán (kèm cảnh báo nếu gửi Email bị lỗi để xử lý tay)
    sendTelegram_(
      '✅ <b>ĐÃ THANH TOÁN SEPAY — ' + CONFIG.BRAND_NAME + '</b>\n' +
      '• Mã đơn: <code>' + orderCode + '</code>\n' +
      '• CLIENT_ID: <code>' + clientId + '</code>\n' +
      '• Khách hàng: ' + escapeHtml_(fullName) + ' (' + escapeHtml_(phone) + ')\n' +
      '• Số tiền: <b>' + formatVnd_(transferAmount) + '</b>\n' +
      '• Mã GD SePay: <code>' + escapeHtml_(txId) + '</code>\n' +
      '• Thư mục 01_raw_audio: ' + folderUrl +
      (emailError
        ? '\n\n⚠️ <b>Cảnh báo lỗi gửi email tự động:</b> ' +
          escapeHtml_(emailError) +
          '\n👉 Gửi tay link phòng thu cho khách: ' +
          escapeHtml_(uploadLink)
        : '')
    );

    return {
      success: true,
      ok: true,
      orderCode: orderCode,
      status: 'PAID',
      driveFolderUrl: folderUrl,
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== 3. CHECK PAYMENT & VERIFY TOKEN (GET) ====================

function handleCheckPayment_(params) {
  const orderCode = String(params.order || '').trim().toUpperCase();
  if (!orderCode) {
    return { ok: false, error: 'Missing order parameter.' };
  }

  const sheet = getOrCreateOrdersSheet_();
  const found = findOrderRow_(sheet, orderCode);
  if (!found) {
    return { ok: false, orderCode: orderCode, status: 'PENDING', error: 'Order not found.' };
  }

  const row = found.values;
  const status = String(row[COL.Status - 1] || 'PENDING').trim();
  const response = {
    ok: true,
    orderCode: orderCode,
    status: status,
  };

  if (status === 'PAID' || status === 'UPLOADED') {
    response.uploadToken = String(row[COL.UploadToken - 1] || '').trim();
    response.paidAt = String(row[COL.PaidAt - 1] || '').trim();
  }

  return response;
}

function handleVerifyToken_(params) {
  const orderCode = String(params.order || '').trim().toUpperCase();
  const token = String(params.token || '').trim();

  if (!orderCode || !token) {
    return { ok: true, valid: false, error: 'Thiếu mã đơn hoặc token.' };
  }

  const sheet = getOrCreateOrdersSheet_();
  const found = findOrderRow_(sheet, orderCode);
  if (!found) {
    return { ok: true, valid: false, error: 'Không tìm thấy đơn hàng.' };
  }

  const row = found.values;
  const storedToken = String(row[COL.UploadToken - 1] || '').trim();
  const status = String(row[COL.Status - 1] || 'PENDING').trim();

  if (storedToken !== token || status === 'PENDING') {
    return {
      ok: true,
      valid: false,
      error: 'Liên kết không hợp lệ hoặc đơn hàng chưa được xác nhận thanh toán.',
    };
  }

  const rawFiles = String(row[COL.UploadedFiles - 1] || '').trim();
  const uploadedFiles = rawFiles
    ? rawFiles.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
    : [];

  return {
    ok: true,
    valid: true,
    order: {
      orderCode: orderCode,
      fullName: String(row[COL.FullName - 1] || '').trim(),
      maskedPhone: maskPhone_(String(row[COL.Phone - 1] || '').replace(/^'/, '')),
      email: String(row[COL.Email - 1] || '').trim(),
      packageName: String(row[COL.PackageName - 1] || '').trim(),
      amount: Number(row[COL.Amount - 1] || 0),
      sourceType: String(row[COL.SourceType - 1] || '').trim(),
      status: status,
      uploadedFiles: uploadedFiles,
    },
  };
}

// ==================== 4. DRIVE RESUMABLE UPLOAD (+ ORIGIN) & BASE64 FALLBACK ====================

function handleInitDriveUpload_(payload) {
  const auth = authorizeOrderToken_(payload.orderCode, payload.token);
  if (!auth.ok) return auth;

  const fileName = sanitizeFileName_(String(payload.fileName || 'voice_recording.m4a'));
  const mimeType = String(payload.mimeType || 'application/octet-stream').trim() || 'application/octet-stream';
  const fileSize = Number(payload.fileSize || 0);
  const origin = String(payload.origin || CONFIG.FRONTEND_URL).trim();

  const folder = ensureCustomerFolderForRow_(auth.sheet, auth.rowIndex, auth.rowData);
  const folderId = folder.getId();

  const metadata = {
    name: fileName,
    parents: [folderId],
  };

  const requestHeaders = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': mimeType,
  };

  if (fileSize > 0) {
    requestHeaders['X-Upload-Content-Length'] = String(fileSize);
  }
  // BẮT BUỘC gắn Origin của Frontend để Google Drive cho phép trình duyệt PUT nhị phân trực tiếp
  if (origin) {
    requestHeaders['Origin'] = origin;
  }

  const res = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
    {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: requestHeaders,
      payload: JSON.stringify(metadata),
      muteHttpExceptions: true,
    }
  );

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    return {
      ok: false,
      error: 'Drive Resumable Init HTTP ' + code + ': ' + res.getContentText(),
    };
  }

  const resHeaders = res.getAllHeaders();
  const uploadUrl = findHeaderCaseInsensitive_(resHeaders, 'location');
  if (!uploadUrl) {
    return {
      ok: false,
      error: 'Google Drive không trả về Location header cho phiên Resumable Upload.',
    };
  }

  return {
    ok: true,
    uploadUrl: uploadUrl,
  };
}

function handleUploadFileBase64_(payload) {
  const auth = authorizeOrderToken_(payload.orderCode, payload.token);
  if (!auth.ok) return auth;

  const fileName = sanitizeFileName_(String(payload.fileName || 'voice_recording.m4a'));
  const mimeType = String(payload.mimeType || 'application/octet-stream').trim() || 'application/octet-stream';
  const base64Data = String(payload.base64Data || '');

  if (!base64Data) {
    return { ok: false, error: 'Thiếu dữ liệu file base64.' };
  }

  const folder = ensureCustomerFolderForRow_(auth.sheet, auth.rowIndex, auth.rowData);
  const bytes = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const createdFile = folder.createFile(blob);

  return {
    ok: true,
    fileId: createdFile.getId(),
    fileName: createdFile.getName(),
  };
}

// ==================== 5. COMPLETE UPLOAD ====================

function handleCompleteUpload_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const auth = authorizeOrderToken_(payload.orderCode, payload.token);
    if (!auth.ok) return auth;

    const sheet = auth.sheet;
    const rowIdx = auth.rowIndex;
    const rowData = auth.rowData;

    const folder = ensureCustomerFolderForRow_(sheet, rowIdx, rowData);
    const folderUrl = folder.getUrl();

    const existingRaw = String(rowData[COL.UploadedFiles - 1] || '').trim();
    const existingList = existingRaw
      ? existingRaw.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
      : [];

    const incomingFiles = Array.isArray(payload.fileNames)
      ? payload.fileNames.map(function (s) { return String(s).trim(); }).filter(Boolean)
      : [];

    const mergedFiles = [];
    existingList.concat(incomingFiles).forEach(function (name) {
      if (mergedFiles.indexOf(name) === -1) mergedFiles.push(name);
    });

    const externalLink = String(payload.externalLink || '').trim();
    const note = String(payload.note || '').trim();
    const totalDurationMin = Number(payload.totalDurationMin || 0);

    sheet.getRange(rowIdx, COL.Status).setValue('UPLOADED');
    sheet.getRange(rowIdx, COL.DriveFolderUrl).setValue(folderUrl);
    sheet.getRange(rowIdx, COL.UploadedFiles).setValue(mergedFiles.join('\n'));
    if (externalLink) {
      sheet.getRange(rowIdx, COL.ExternalLink).setValue(externalLink);
    }
    if (note) {
      sheet.getRange(rowIdx, COL.Note).setValue(note);
    }

    const orderCode = String(rowData[COL.OrderCode - 1] || '').trim();
    const fullName = String(rowData[COL.FullName - 1] || '').trim();
    const phone = String(rowData[COL.Phone - 1] || '').replace(/^'/, '').trim();
    const sourceType = String(rowData[COL.SourceType - 1] || '').trim();
    const clientId = String(rowData[COL.ClientId - 1] || '').trim() || buildClientId_(orderCode, fullName);
    if (!rowData[COL.ClientId - 1]) {
      sheet.getRange(rowIdx, COL.ClientId).setValue(clientId);
    }

    const suggestedRemoveBgm =
      sourceType.toLowerCase().indexOf('tự thu âm') !== -1 ? 'False' : 'True';

    const tgMsg =
      '🎙️ <b>KHÁCH ĐÃ UPLOAD VOICE — SẴN SÀNG TRAIN LORA</b>\n' +
      '• Mã đơn: <code>' + orderCode + '</code>\n' +
      '• Khách hàng: ' + escapeHtml_(fullName) + ' (' + escapeHtml_(phone) + ')\n' +
      '• Số file: <b>' + mergedFiles.length + '</b>' +
      (totalDurationMin > 0 ? ' (~' + totalDurationMin + ' phút)' : '') + '\n' +
      '• CLIENT_ID (dán vào Colab): <code>' + clientId + '</code>\n' +
      '• Gợi ý REMOVE_BGM: <b>' + suggestedRemoveBgm + '</b>\n' +
      (externalLink ? '• Link dự phòng: ' + escapeHtml_(externalLink) + '\n' : '') +
      (note ? '• Ghi chú: ' + escapeHtml_(note) + '\n' : '') +
      '• Mở thư mục 01_raw_audio ngay: ' + folderUrl;

    sendTelegram_(tgMsg);

    // Gửi thêm email báo cho chủ studio nien.marketing@gmail.com
    try {
      MailApp.sendEmail({
        to: CONFIG.OWNER_EMAIL,
        subject: '[' + CONFIG.BRAND_NAME + '] Đã nhận file giọng nói — Đơn ' + orderCode + ' (' + fullName + ')',
        body:
          'Khách hàng ' + fullName + ' (' + phone + ') đã hoàn tất tải lên ' + mergedFiles.length + ' file giọng nói.\n\n' +
          'Thư mục Google Drive: ' + folderUrl + '\n' +
          'Danh sách file:\n- ' + mergedFiles.join('\n- ') + '\n' +
          (externalLink ? '\nLink dự phòng: ' + externalLink : '') +
          (note ? '\nGhi chú: ' + note : ''),
      });
    } catch (mailErr) {
      Logger.log('Owner alert email skipped: ' + mailErr);
    }

    return {
      ok: true,
      orderCode: orderCode,
      status: 'UPLOADED',
      fileCount: mergedFiles.length,
      driveFolderUrl: folderUrl,
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== EMAIL & META CAPI & TELEGRAM HELPERS ====================

function sendConfirmationEmail_(info) {
  const subject = '[' + CONFIG.BRAND_NAME + '] Xác nhận thanh toán & Link phòng thu âm — Đơn ' + info.orderCode;
  const htmlBody =
    '<div style="font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;max-width:600px;margin:0 auto;background:#FFFFFF;color:#111111;border:1px solid #111111;">' +
      '<div style="padding:24px 28px;border-bottom:1px solid #111111;background:#111111;color:#FFFFFF;">' +
        '<div style="font-size:22px;font-weight:800;letter-spacing:0.06em;">' + CONFIG.BRAND_NAME + '</div>' +
        '<div style="font-size:12px;color:#CCCCCC;margin-top:4px;text-transform:uppercase;">XÁC NHẬN THANH TOÁN THÀNH CÔNG</div>' +
      '</div>' +
      '<div style="padding:28px;">' +
        '<p style="margin:0 0 14px;font-size:15px;line-height:1.65;">Chào <strong>' + escapeHtml_(info.fullName) + '</strong>,</p>' +
        '<p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#333333;">Hệ thống đã xác nhận thanh toán thành công cho đơn hàng huấn luyện bản sao giọng nói chính chủ chuẩn phòng thu của bạn. Thư mục lưu trữ riêng trên Studio đã sẵn sàng.</p>' +
        '<table style="width:100%;border-collapse:collapse;border:1px solid #E5E5E5;background:#F5F5F5;margin-bottom:24px;font-size:14px;">' +
          '<tr><td style="padding:10px 14px;color:#737373;border-bottom:1px solid #E5E5E5;">Mã đơn hàng</td><td style="padding:10px 14px;font-family:monospace;font-weight:700;border-bottom:1px solid #E5E5E5;">' + escapeHtml_(info.orderCode) + '</td></tr>' +
          '<tr><td style="padding:10px 14px;color:#737373;border-bottom:1px solid #E5E5E5;">Gói dịch vụ</td><td style="padding:10px 14px;font-weight:600;border-bottom:1px solid #E5E5E5;">' + escapeHtml_(info.packageName) + '</td></tr>' +
          '<tr><td style="padding:10px 14px;color:#737373;">Số tiền đã thanh toán</td><td style="padding:10px 14px;font-family:monospace;font-weight:700;color:#C81E1E;">' + formatVnd_(info.amount) + '</td></tr>' +
        '</table>' +
        '<div style="margin:24px 0;">' +
          '<a href="' + info.uploadLink + '" style="display:inline-block;background:#C81E1E;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:0.04em;text-transform:uppercase;padding:15px 26px;border-radius:6px;">VÀO PHÒNG THU ÂM &amp; TẢI FILE NGAY →</a>' +
        '</div>' +
        '<p style="margin:0 0 10px;font-size:13px;color:#737373;line-height:1.6;">Trong trang này đã tích hợp sẵn hướng dẫn thu âm chuẩn 9/10, kịch bản 6 phân đoạn kèm chế độ Teleprompter tự cuộn và trình tải file trực tiếp lên Studio.</p>' +
        '<p style="margin:0;font-size:12px;color:#737373;word-break:break-all;">Hoặc sao chép liên kết sau để mở trên điện thoại / máy tính:<br/><span style="font-family:monospace;color:#111111;">' + escapeHtml_(info.uploadLink) + '</span></p>' +
      '</div>' +
      '<div style="padding:16px 28px;border-top:1px solid #E5E5E5;background:#F5F5F5;font-size:12px;color:#737373;">' +
        'Cần hỗ trợ nhanh? Nhắn Zalo Studio: <a href="' + CONFIG.SUPPORT_ZALO_URL + '" style="color:#C81E1E;font-weight:600;">' + CONFIG.SUPPORT_ZALO_URL + '</a> · Email: ' + CONFIG.OWNER_EMAIL +
      '</div>' +
    '</div>';

  MailApp.sendEmail({
    to: info.to,
    subject: subject,
    htmlBody: htmlBody,
    replyTo: CONFIG.OWNER_EMAIL,
    name: CONFIG.BRAND_NAME,
  });
}

function sendMetaCapiPurchase_(info) {
  if (!CONFIG.META_PIXEL_ID || !CONFIG.META_CAPI_TOKEN) {
    return;
  }

  try {
    const hashedEmail = sha256Hex_(String(info.email || '').trim().toLowerCase());
    const phoneDigits = normalizePhoneVN_(String(info.phone || ''));
    const phoneIntl = phoneDigits.indexOf('0') === 0 ? '84' + phoneDigits.slice(1) : phoneDigits;
    const hashedPhone = sha256Hex_(phoneIntl);

    const userData = {
      em: hashedEmail ? [hashedEmail] : [],
      ph: hashedPhone ? [hashedPhone] : [],
    };
    if (info.fbp) userData.fbp = info.fbp;
    if (info.fbc) userData.fbc = info.fbc;

    const capiPayload = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          event_id: info.orderCode, // Khớp tuyệt đối với eventID phía Frontend fbq để deduplicate
          action_source: 'website',
          event_source_url: CONFIG.FRONTEND_URL,
          user_data: userData,
          custom_data: {
            currency: 'VND',
            value: Number(info.amount || 0),
            order_id: info.orderCode,
            content_name: info.packageName || 'NEIN VOICE Custom Voice',
          },
        },
      ],
    };

    const endpoint =
      'https://graph.facebook.com/v21.0/' +
      encodeURIComponent(CONFIG.META_PIXEL_ID) +
      '/events?access_token=' +
      encodeURIComponent(CONFIG.META_CAPI_TOKEN);

    UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(capiPayload),
      muteHttpExceptions: true,
    });
  } catch (err) {
    Logger.log('Meta CAPI Purchase error: ' + err);
  }
}

function sendTelegram_(htmlMessage) {
  if (!CONFIG.TELEGRAM_BOT_TOKEN || !CONFIG.TELEGRAM_CHAT_ID) {
    return;
  }
  try {
    const url = 'https://api.telegram.org/bot' + CONFIG.TELEGRAM_BOT_TOKEN + '/sendMessage';
    UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: CONFIG.TELEGRAM_CHAT_ID,
        text: htmlMessage,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      muteHttpExceptions: true,
    });
  } catch (err) {
    Logger.log('Telegram notification error: ' + err);
  }
}

// ==================== SHEET & DRIVE UTILITIES ====================

function getOrCreateOrdersSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function findOrderRow_(sheet, orderCode) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const target = String(orderCode || '').trim().toUpperCase();
  const data = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();

  for (let i = 0; i < data.length; i++) {
    if (String(data[i][COL.OrderCode - 1] || '').trim().toUpperCase() === target) {
      return { rowIndex: i + 2, values: data[i] };
    }
  }
  return null;
}

function isTransactionIdProcessed_(sheet, txId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2 || !txId) return false;
  const colValues = sheet.getRange(2, COL.TransactionId, lastRow - 1, 1).getValues();
  for (let i = 0; i < colValues.length; i++) {
    if (String(colValues[i][0] || '').trim() === txId) {
      return true;
    }
  }
  return false;
}

function authorizeOrderToken_(orderCodeRaw, tokenRaw) {
  const orderCode = String(orderCodeRaw || '').trim().toUpperCase();
  const token = String(tokenRaw || '').trim();
  if (!orderCode || !token) {
    return { ok: false, error: 'Thiếu orderCode hoặc token xác thực.' };
  }

  const sheet = getOrCreateOrdersSheet_();
  const found = findOrderRow_(sheet, orderCode);
  if (!found) {
    return { ok: false, error: 'Không tìm thấy đơn hàng.' };
  }

  const storedToken = String(found.values[COL.UploadToken - 1] || '').trim();
  const status = String(found.values[COL.Status - 1] || 'PENDING').trim();

  if (storedToken !== token || status === 'PENDING') {
    return { ok: false, error: 'Token không hợp lệ hoặc đơn chưa thanh toán.' };
  }

  return {
    ok: true,
    sheet: sheet,
    rowIndex: found.rowIndex,
    rowData: found.values,
  };
}

function getOrCreateRootFolder_() {
  const iter = DriveApp.getFoldersByName(CONFIG.ROOT_DRIVE_FOLDER_NAME);
  if (iter.hasNext()) {
    return iter.next();
  }
  return DriveApp.createFolder(CONFIG.ROOT_DRIVE_FOLDER_NAME);
}

function getOrCreateChildFolder_(parentFolder, name) {
  const existing = parentFolder.getFoldersByName(name);
  if (existing.hasNext()) {
    return existing.next();
  }
  return parentFolder.createFolder(name);
}

function buildClientId_(orderCode, fullName) {
  const codePart = String(orderCode || '').trim().toLowerCase();
  const safeName = removeVietnameseTones_(fullName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24)
    .replace(/_+$/g, '') || 'customer';
  return codePart + '_' + safeName;
}

// Tạo và trả về đúng thư mục 01_raw_audio theo cấu trúc Colab:
// VieNeu_Factory / 02_clients / <client_id> / 01_raw_audio
function getOrCreateCustomerFolder_(orderCode, fullName) {
  const root = getOrCreateRootFolder_();
  const clientsDir = getOrCreateChildFolder_(root, '02_clients');
  const clientId = buildClientId_(orderCode, fullName);
  const clientDir = getOrCreateChildFolder_(clientsDir, clientId);
  return getOrCreateChildFolder_(clientDir, '01_raw_audio');
}

function ensureCustomerFolderForRow_(sheet, rowIndex, rowData) {
  const existingUrl = String(rowData[COL.DriveFolderUrl - 1] || '').trim();
  if (existingUrl) {
    const idMatch = existingUrl.match(/folders\/([a-zA-Z0-9_-]+)/);
    if (idMatch && idMatch[1]) {
      try {
        return DriveApp.getFolderById(idMatch[1]);
      } catch (e) {
        // Fallback to recreating folder if deleted
      }
    }
  }
  const orderCode = String(rowData[COL.OrderCode - 1] || '').trim();
  const fullName = String(rowData[COL.FullName - 1] || '').trim();
  const folder = getOrCreateCustomerFolder_(orderCode, fullName);
  sheet.getRange(rowIndex, COL.DriveFolderUrl).setValue(folder.getUrl());
  return folder;
}

// ==================== GENERAL HELPERS ====================

function generateUniqueOrderCode_(sheet) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const digits = Math.floor(100000 + Math.random() * 900000);
    const candidate = 'VC' + digits;
    if (!findOrderRow_(sheet, candidate)) {
      return candidate;
    }
  }
  return 'VC' + String(Date.now()).slice(-6);
}

function generateRandomToken_(length) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function normalizePhoneVN_(raw) {
  const digits = String(raw || '').replace(/[\s.\-()]/g, '');
  if (digits.indexOf('+84') === 0) return '0' + digits.slice(3);
  if (digits.indexOf('84') === 0 && digits.length === 11) return '0' + digits.slice(2);
  return digits;
}

function maskPhone_(phone) {
  const p = normalizePhoneVN_(phone);
  if (p.length < 7) return p;
  return p.slice(0, 3) + '****' + p.slice(-3);
}

function formatVnd_(amount) {
  return String(Math.round(Number(amount || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
}

function formatDateTimeVN_(date) {
  return Utilities.formatDate(date, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
}

function sanitizeFileName_(name) {
  return String(name || 'recording.m4a').replace(/[\\/:*?"<>|]/g, '_').slice(0, 140);
}

function removeVietnameseTones_(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findHeaderCaseInsensitive_(headersObj, targetName) {
  if (!headersObj) return '';
  const target = targetName.toLowerCase();
  const keys = Object.keys(headersObj);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === target) {
      const val = headersObj[keys[i]];
      return Array.isArray(val) ? String(val[0]) : String(val);
    }
  }
  return '';
}

function sha256Hex_(input) {
  if (!input) return '';
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    input,
    Utilities.Charset.UTF_8
  );
  return digest
    .map(function (b) {
      const hex = (b < 0 ? b + 256 : b).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    })
    .join('');
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

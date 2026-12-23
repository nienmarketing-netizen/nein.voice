export const ALLOWED_MEDIA_EXTENSIONS = [
  '.wav',
  '.mp3',
  '.m4a',
  '.aac',
  '.ogg',
  '.flac',
  '.mp4',
  '.mov',
  '.webm',
] as const;

export type AllowedMediaExtension = (typeof ALLOWED_MEDIA_EXTENSIONS)[number];

const EXTENSION_MIME_MAP: Record<AllowedMediaExtension, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

export interface AttributionParams {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  fbclid: string;
  gclid: string;
  _fbp: string;
  _fbc: string;
}

export interface FileValidationResult {
  valid: boolean;
  extension: string;
  normalizedMimeType: string;
  error?: string;
}

export function normalizeVietnamesePhone(raw: string): string {
  const digitsOnly = raw.replace(/[\s.\-()]/g, '');
  if (digitsOnly.startsWith('+84')) {
    return '0' + digitsOnly.slice(3);
  }
  if (digitsOnly.startsWith('84') && digitsOnly.length === 11) {
    return '0' + digitsOnly.slice(2);
  }
  return digitsOnly;
}

export function validateVietnamesePhone(raw: string): boolean {
  const normalized = normalizeVietnamesePhone(raw.trim());
  return /^0(3|5|7|8|9)\d{8}$/.test(normalized);
}

export function validateEmail(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function formatVnd(amount: number): string {
  const safeAmount = Math.max(0, Math.round(amount));
  return `${safeAmount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '00:00';
  }
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function generateOrderCode(randomSource?: () => number): string {
  if (typeof randomSource === 'function') {
    const numeric = Math.floor(100000 + randomSource() * 900000);
    return `VC${numeric}`;
  }
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    const numeric = 100000 + (buf[0] % 900000);
    return `VC${numeric}`;
  }
  const numeric = Math.floor(100000 + Math.random() * 900000);
  return `VC${numeric}`;
}

export function extractOrderCode(text: string): string | null {
  const match = text.toUpperCase().match(/VC\d{6}/);
  return match ? match[0] : null;
}

export function buildSepayQrUrl(params: {
  sepayQrBaseUrl: string;
  accountNumber: string;
  bankCode: string;
  amount: number;
  orderCode: string;
}): string {
  const query = new URLSearchParams({
    acc: params.accountNumber,
    bank: params.bankCode,
    amount: String(Math.round(params.amount)),
    des: params.orderCode,
  });
  return `${params.sepayQrBaseUrl}?${query.toString()}`;
}

export function getFileExtension(fileName: string): string {
  const cleanName = fileName.trim().toLowerCase();
  const dotIndex = cleanName.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === cleanName.length - 1) {
    return '';
  }
  return cleanName.slice(dotIndex);
}

/**
 * Validates file strictly by extension so iOS Safari uploads (where file.type
 * is often "" or "audio/x-m4a") are never falsely rejected.
 */
export function validateUploadFile(
  fileName: string,
  rawMimeType?: string
): FileValidationResult {
  const ext = getFileExtension(fileName);
  const isAllowed = (ALLOWED_MEDIA_EXTENSIONS as readonly string[]).includes(ext);

  if (!isAllowed) {
    return {
      valid: false,
      extension: ext,
      normalizedMimeType: 'application/octet-stream',
      error: `Định dạng "${ext || 'không xác định'}" chưa hỗ trợ. Vui lòng chọn file: ${ALLOWED_MEDIA_EXTENSIONS.join(', ')}.`,
    };
  }

  const trimmedMime = (rawMimeType || '').trim().toLowerCase();
  const mappedMime = EXTENSION_MIME_MAP[ext as AllowedMediaExtension];

  let normalizedMimeType = mappedMime || 'application/octet-stream';
  if (trimmedMime === 'audio/x-m4a' || trimmedMime === 'audio/m4a') {
    normalizedMimeType = 'audio/mp4';
  } else if (trimmedMime && trimmedMime !== 'application/octet-stream') {
    normalizedMimeType = trimmedMime;
  } else if (!normalizedMimeType) {
    normalizedMimeType = 'application/octet-stream';
  }

  return {
    valid: true,
    extension: ext,
    normalizedMimeType,
  };
}

export function parseCookieValue(cookieString: string, name: string): string {
  if (!cookieString) return '';
  const parts = cookieString.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return '';
}

export function extractAttributionParams(
  searchString: string,
  cookieString: string,
  nowMs: number = Date.now()
): AttributionParams {
  const params = new URLSearchParams(searchString);
  const utm_source = (params.get('utm_source') || '').trim();
  const utm_medium = (params.get('utm_medium') || '').trim();
  const utm_campaign = (params.get('utm_campaign') || '').trim();
  const utm_content = (params.get('utm_content') || '').trim();
  const fbclid = (params.get('fbclid') || '').trim();
  const gclid = (params.get('gclid') || '').trim();

  const _fbp = parseCookieValue(cookieString, '_fbp');
  let _fbc = parseCookieValue(cookieString, '_fbc');

  if (!_fbc && fbclid) {
    _fbc = `fb.1.${nowMs}.${fbclid}`;
  }

  return {
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content,
    fbclid,
    gclid,
    _fbp,
    _fbc,
  };
}

export function maskPhoneNumber(phone: string): string {
  const normalized = normalizeVietnamesePhone(phone);
  if (normalized.length < 7) return normalized;
  return `${normalized.slice(0, 3)}****${normalized.slice(-3)}`;
}

export function removeVietnameseTones(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function buildClientId(orderCode: string, fullName: string): string {
  const codePart = String(orderCode || '').trim().toLowerCase();
  const safeName =
    removeVietnameseTones(fullName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24)
      .replace(/_+$/g, '') || 'customer';
  return `${codePart}_${safeName}`;
}

export function suggestRemoveBgm(sourceType: string): 'False' | 'True' {
  return String(sourceType || '').toLowerCase().includes('tự thu âm')
    ? 'False'
    : 'True';
}

export function buildTrackingEventIds(orderCode: string): {
  lead: string;
  initiateCheckout: string;
  purchase: string;
} {
  return {
    lead: `${orderCode}_lead`,
    initiateCheckout: `${orderCode}_ic`,
    purchase: orderCode,
  };
}

export function isScrolledPastHero(heroBottom: number, headerHeight: number = 0): boolean {
  return heroBottom <= Math.max(0, headerHeight);
}

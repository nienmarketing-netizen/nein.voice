import { APPS_SCRIPT_URL, DEMO_MODE, PackageId, PACKAGES } from '../config';
import {
  AttributionParams,
  generateOrderCode,
  maskPhoneNumber,
  normalizeVietnamesePhone,
} from './voiceLabLogic';

export type OrderStatus = 'PENDING' | 'PAID' | 'UPLOADED';

export interface CreateLeadRequest {
  fullName: string;
  phone: string;
  email: string;
  packageId: PackageId;
  sourceType: 'SELF_RECORD' | 'EXISTING_MEDIA';
  attribution: AttributionParams;
}

export interface CreateLeadResponse {
  ok: boolean;
  orderCode: string;
  amount: number;
  packageName: string;
  error?: string;
}

export interface PaymentStatusResponse {
  ok: boolean;
  orderCode: string;
  status: OrderStatus;
  uploadToken?: string;
  paidAt?: string;
  error?: string;
}

export interface VerifyTokenResponse {
  ok: boolean;
  valid: boolean;
  order?: {
    orderCode: string;
    fullName: string;
    maskedPhone: string;
    email: string;
    packageName: string;
    amount: number;
    sourceType: string;
    status: OrderStatus;
    uploadedFiles: string[];
    driveFolderUrl?: string;
  };
  error?: string;
}

export interface InitDriveUploadResponse {
  ok: boolean;
  uploadUrl?: string;
  fallbackBase64?: boolean;
  error?: string;
}

export interface CompleteUploadRequest {
  orderCode: string;
  token: string;
  fileCount: number;
  fileNames: string[];
  totalDurationMin: number;
  note: string;
  externalLink: string;
}

interface DemoOrderRecord {
  orderCode: string;
  fullName: string;
  phone: string;
  email: string;
  packageName: string;
  amount: number;
  sourceType: string;
  status: OrderStatus;
  uploadToken: string;
  paidAt?: string;
  uploadedFiles: string[];
  note?: string;
  externalLink?: string;
  attribution: AttributionParams;
}

const DEMO_STORE_KEY = 'voicelab_demo_orders_v1';

function readDemoStore(): Record<string, DemoOrderRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DemoOrderRecord>;
  } catch {
    return {};
  }
}

function writeDemoStore(store: Record<string, DemoOrderRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

function generateDemoToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Mandatory CORS-safe POST helper for Google Apps Script Web Apps:
 * Uses text/plain;charset=utf-8 and redirect: 'follow' to prevent OPTIONS preflight.
 */
async function postToAppsScript<T>(payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Máy chủ phản hồi lỗi (${response.status}).`);
  }

  return (await response.json()) as T;
}

async function getFromAppsScript<T>(params: Record<string, string>): Promise<T> {
  const url = new URL(APPS_SCRIPT_URL);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const response = await fetch(url.toString(), {
    method: 'GET',
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`Máy chủ phản hồi lỗi (${response.status}).`);
  }
  return (await response.json()) as T;
}

export async function createLead(req: CreateLeadRequest): Promise<CreateLeadResponse> {
  const pkg = PACKAGES[req.packageId];
  const normalizedPhone = normalizeVietnamesePhone(req.phone);

  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 320));
    const orderCode = generateOrderCode();
    const uploadToken = generateDemoToken();
    const store = readDemoStore();
    store[orderCode] = {
      orderCode,
      fullName: req.fullName.trim(),
      phone: normalizedPhone,
      email: req.email.trim(),
      packageName: pkg.name,
      amount: pkg.price,
      sourceType:
        req.sourceType === 'SELF_RECORD'
          ? 'Tự thu âm mới 12–15 phút'
          : 'Gửi video/audio cũ đã có sẵn',
      status: 'PENDING',
      uploadToken,
      uploadedFiles: [],
      attribution: req.attribution,
    };
    writeDemoStore(store);

    return {
      ok: true,
      orderCode,
      amount: pkg.price,
      packageName: pkg.name,
    };
  }

  return postToAppsScript<CreateLeadResponse>({
    action: 'create_lead',
    fullName: req.fullName.trim(),
    phone: normalizedPhone,
    email: req.email.trim(),
    packageId: req.packageId,
    packageName: pkg.name,
    amount: pkg.price,
    sourceType:
      req.sourceType === 'SELF_RECORD'
        ? 'Tự thu âm mới 12–15 phút'
        : 'Gửi video/audio cũ đã có sẵn',
    utm_source: req.attribution.utm_source,
    utm_medium: req.attribution.utm_medium,
    utm_campaign: req.attribution.utm_campaign,
    utm_content: req.attribution.utm_content,
    fbclid: req.attribution.fbclid,
    gclid: req.attribution.gclid,
    _fbp: req.attribution._fbp,
    _fbc: req.attribution._fbc,
  });
}

export async function checkPaymentStatus(orderCode: string): Promise<PaymentStatusResponse> {
  if (DEMO_MODE) {
    const store = readDemoStore();
    const record = store[orderCode];
    if (!record) {
      return { ok: false, orderCode, status: 'PENDING', error: 'Không tìm thấy đơn hàng.' };
    }
    return {
      ok: true,
      orderCode: record.orderCode,
      status: record.status,
      ...(record.status !== 'PENDING'
        ? { uploadToken: record.uploadToken, paidAt: record.paidAt }
        : {}),
    };
  }

  return getFromAppsScript<PaymentStatusResponse>({
    action: 'check_payment',
    order: orderCode,
  });
}

export async function simulateDemoPayment(orderCode: string): Promise<PaymentStatusResponse> {
  const store = readDemoStore();
  const record = store[orderCode];
  if (!record) {
    return { ok: false, orderCode, status: 'PENDING', error: 'Không tìm thấy đơn demo.' };
  }
  record.status = 'PAID';
  record.paidAt = new Date().toISOString();
  store[orderCode] = record;
  writeDemoStore(store);

  return {
    ok: true,
    orderCode: record.orderCode,
    status: 'PAID',
    uploadToken: record.uploadToken,
    paidAt: record.paidAt,
  };
}

export async function verifyUploadToken(
  orderCode: string,
  token: string
): Promise<VerifyTokenResponse> {
  if (!orderCode || !token) {
    return {
      ok: true,
      valid: false,
      error: 'Thiếu mã đơn hàng hoặc mã xác thực.',
    };
  }

  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 200));
    const store = readDemoStore();
    const record = store[orderCode];
    if (!record || record.uploadToken !== token || record.status === 'PENDING') {
      return {
        ok: true,
        valid: false,
        error: 'Liên kết không hợp lệ hoặc đơn hàng chưa được xác nhận thanh toán.',
      };
    }

    return {
      ok: true,
      valid: true,
      order: {
        orderCode: record.orderCode,
        fullName: record.fullName,
        maskedPhone: maskPhoneNumber(record.phone),
        email: record.email,
        packageName: record.packageName,
        amount: record.amount,
        sourceType: record.sourceType,
        status: record.status,
        uploadedFiles: record.uploadedFiles,
      },
    };
  }

  return getFromAppsScript<VerifyTokenResponse>({
    action: 'verify_token',
    order: orderCode,
    token,
  });
}

export async function initDriveUpload(params: {
  orderCode: string;
  token: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}): Promise<InitDriveUploadResponse> {
  if (DEMO_MODE) {
    return {
      ok: true,
      uploadUrl: `demo://drive-upload/${encodeURIComponent(params.fileName)}`,
    };
  }

  return postToAppsScript<InitDriveUploadResponse>({
    action: 'init_drive_upload',
    orderCode: params.orderCode,
    token: params.token,
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    origin: typeof window !== 'undefined' ? window.location.origin : '',
  });
}

export function uploadBinaryToDrive(
  uploadUrl: string,
  file: File,
  mimeType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  if (DEMO_MODE || uploadUrl.startsWith('demo://')) {
    return new Promise((resolve) => {
      let progress = 0;
      const timer = window.setInterval(() => {
        progress = Math.min(100, progress + 25);
        onProgress(progress);
        if (progress >= 100) {
          window.clearInterval(timer);
          resolve();
        }
      }, 120);
    });
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Lỗi tải file lên hệ thống Studio (HTTP ${xhr.status}). Vui lòng thử lại.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Lỗi kết nối khi tải file lên hệ thống Studio. Vui lòng thử lại hoặc gửi link dự phòng bên dưới.'));
    };

    xhr.send(file);
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadFileBase64Fallback(params: {
  orderCode: string;
  token: string;
  file: File;
  mimeType: string;
  onProgress: (percent: number) => void;
}): Promise<{ ok: boolean; error?: string }> {
  params.onProgress(20);
  const base64Data = await fileToBase64(params.file);
  params.onProgress(55);

  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 200));
    params.onProgress(100);
    return { ok: true };
  }

  const res = await postToAppsScript<{ ok: boolean; error?: string }>({
    action: 'upload_file_base64',
    orderCode: params.orderCode,
    token: params.token,
    fileName: params.file.name,
    mimeType: params.mimeType,
    base64Data,
  });

  if (res.ok) {
    params.onProgress(100);
  }
  return res;
}

export async function completeUpload(
  req: CompleteUploadRequest
): Promise<{ ok: boolean; error?: string }> {
  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 250));
    const store = readDemoStore();
    const record = store[req.orderCode];
    if (record && record.uploadToken === req.token) {
      record.status = 'UPLOADED';
      record.uploadedFiles = Array.from(
        new Set([...record.uploadedFiles, ...req.fileNames])
      );
      record.note = req.note;
      record.externalLink = req.externalLink;
      store[req.orderCode] = record;
      writeDemoStore(store);
    }
    return { ok: true };
  }

  return postToAppsScript<{ ok: boolean; error?: string }>({
    action: 'complete_upload',
    orderCode: req.orderCode,
    token: req.token,
    fileCount: req.fileCount,
    fileNames: req.fileNames,
    totalDurationMin: req.totalDurationMin,
    note: req.note,
    externalLink: req.externalLink,
  });
}

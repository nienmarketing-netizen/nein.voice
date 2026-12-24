import { DEMO_MODE, PackageId, PACKAGES } from '../config';
import {
  isCurrentHostAiStudioPreview,
  PREVIEW_STUDIO_TOKEN,
} from './previewHost';
import {
  AttributionParams,
  generateOrderCode,
  maskPhoneNumber,
  normalizeVietnamesePhone,
} from './voiceLabLogic';

function isPreviewStudioSession(token: string): boolean {
  return isCurrentHostAiStudioPreview() && token === PREVIEW_STUDIO_TOKEN;
}

export type OrderStatus = 'PENDING' | 'PAID' | 'UPLOADED';

export interface CreateLeadRequest {
  orderCode?: string;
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
  clientId?: string;
  amount: number;
  packageName: string;
  error?: string;
}

export interface PaymentStatusResponse {
  ok: boolean;
  paid?: boolean;
  orderCode: string;
  status: OrderStatus;
  uploadToken?: string;
  paidAt?: string;
  totalPaid?: number;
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
const CREATE_LEAD_FAST_QR_TIMEOUT_MS = 1200;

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

async function postJsonApi<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let errorMessage = `Máy chủ phản hồi lỗi (${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) {
        errorMessage = errBody.error;
      }
    } catch {
      // Keep status error message
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

async function getJsonApi<T>(endpoint: string): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'GET',
  });

  if (!response.ok) {
    let errorMessage = `Máy chủ phản hồi lỗi (${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) {
        errorMessage = errBody.error;
      }
    } catch {
      // Keep status error message
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

export async function createLead(req: CreateLeadRequest): Promise<CreateLeadResponse> {
  const pkg = PACKAGES[req.packageId];
  const normalizedPhone = normalizeVietnamesePhone(req.phone);
  const preOrderCode = req.orderCode || generateOrderCode();
  const sourceTypeLabel =
    req.sourceType === 'SELF_RECORD'
      ? 'Tự thu âm mới 12–15 phút'
      : 'Gửi video/audio cũ đã có sẵn';

  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 260));
    const uploadToken = generateDemoToken();
    const store = readDemoStore();
    store[preOrderCode] = {
      orderCode: preOrderCode,
      fullName: req.fullName.trim(),
      phone: normalizedPhone,
      email: req.email.trim(),
      packageName: pkg.name,
      amount: pkg.price,
      sourceType: sourceTypeLabel,
      status: 'PENDING',
      uploadToken,
      uploadedFiles: [],
      attribution: req.attribution,
    };
    writeDemoStore(store);

    return {
      ok: true,
      orderCode: preOrderCode,
      amount: pkg.price,
      packageName: pkg.name,
    };
  }

  const requestPromise: Promise<CreateLeadResponse> = fetch('/api/submit-lead', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      orderCode: preOrderCode,
      fullName: req.fullName.trim(),
      phone: normalizedPhone,
      email: req.email.trim(),
      packageId: req.packageId,
      sourceType: sourceTypeLabel,
      utm_source: req.attribution.utm_source,
      utm_medium: req.attribution.utm_medium,
      utm_campaign: req.attribution.utm_campaign,
      utm_content: req.attribution.utm_content,
      fbclid: req.attribution.fbclid,
      gclid: req.attribution.gclid,
      _fbp: req.attribution._fbp,
      _fbc: req.attribution._fbc,
      eventSourceUrl: typeof window !== 'undefined' ? window.location.href : '',
    }),
    keepalive: true,
  })
    .then(async (response) => {
      let data: Partial<CreateLeadResponse> = {};
      try {
        data = (await response.json()) as Partial<CreateLeadResponse>;
      } catch {
        return {
          ok: false,
          orderCode: '',
          amount: pkg.price,
          packageName: pkg.name,
          error: `Máy chủ phản hồi lỗi (${response.status}). Vui lòng thử lại.`,
        };
      }

      if (!response.ok || data.ok === false) {
        return {
          ok: false,
          orderCode: '',
          amount: pkg.price,
          packageName: pkg.name,
          error:
            data.error ||
            `Không thể khởi tạo đơn hàng lúc này (${response.status}). Vui lòng thử lại.`,
        };
      }

      return {
        ok: true,
        orderCode: data.orderCode || preOrderCode,
        clientId: data.clientId,
        amount: typeof data.amount === 'number' ? data.amount : pkg.price,
        packageName: data.packageName || pkg.name,
      };
    })
    .catch(() => ({
      ok: false,
      orderCode: '',
      amount: pkg.price,
      packageName: pkg.name,
      error: 'Có lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    }));

  // Ensure background keepalive fetch never surfaces as an unhandled rejection if timeout resolves first
  void requestPromise.catch(() => undefined);

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<CreateLeadResponse>((resolve) => {
    timerId = setTimeout(() => {
      resolve({
        ok: true,
        orderCode: preOrderCode,
        amount: pkg.price,
        packageName: pkg.name,
      });
    }, CREATE_LEAD_FAST_QR_TIMEOUT_MS);
  });

  try {
    return await Promise.race([requestPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export async function checkPaymentStatus(orderCode: string): Promise<PaymentStatusResponse> {
  if (DEMO_MODE) {
    const store = readDemoStore();
    const record = store[orderCode];
    if (!record) {
      return {
        ok: false,
        paid: false,
        orderCode,
        status: 'PENDING',
        error: 'Không tìm thấy đơn hàng.',
      };
    }
    const isPaid = record.status === 'PAID' || record.status === 'UPLOADED';
    return {
      ok: true,
      paid: isPaid,
      orderCode: record.orderCode,
      status: record.status,
      ...(isPaid ? { uploadToken: record.uploadToken, paidAt: record.paidAt } : {}),
    };
  }

  const res = await getJsonApi<PaymentStatusResponse>(
    `/api/check-order?orderCode=${encodeURIComponent(orderCode)}`
  );
  const normalizedStatus = (res.status || 'PENDING') as OrderStatus;
  const paid =
    res.paid === true || normalizedStatus === 'PAID' || normalizedStatus === 'UPLOADED';

  return {
    ...res,
    paid,
    status: normalizedStatus,
  };
}

export async function simulateDemoPayment(orderCode: string): Promise<PaymentStatusResponse> {
  const store = readDemoStore();
  const record = store[orderCode];
  if (!record) {
    return {
      ok: false,
      paid: false,
      orderCode,
      status: 'PENDING',
      error: 'Không tìm thấy đơn demo.',
    };
  }
  record.status = 'PAID';
  record.paidAt = new Date().toISOString();
  store[orderCode] = record;
  writeDemoStore(store);

  return {
    ok: true,
    paid: true,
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

  const query = new URLSearchParams({
    action: 'verify_token',
    order: orderCode,
    token,
  });
  return getJsonApi<VerifyTokenResponse>(`/api/check-order?${query.toString()}`);
}

export async function initDriveUpload(params: {
  orderCode: string;
  token: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}): Promise<InitDriveUploadResponse> {
  if (DEMO_MODE || isPreviewStudioSession(params.token)) {
    return {
      ok: true,
      uploadUrl: `demo://drive-upload/${encodeURIComponent(params.fileName)}`,
    };
  }

  return postJsonApi<InitDriveUploadResponse>('/api/drive-upload', {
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
        reject(
          new Error(`Lỗi tải file lên hệ thống Studio (HTTP ${xhr.status}). Vui lòng thử lại.`)
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Lỗi kết nối khi tải file lên hệ thống Studio. Vui lòng thử lại hoặc gửi link dự phòng bên dưới.'
        )
      );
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

  if (DEMO_MODE || isPreviewStudioSession(params.token)) {
    await new Promise((r) => setTimeout(r, 200));
    params.onProgress(100);
    return { ok: true };
  }

  const res = await postJsonApi<{ ok: boolean; error?: string }>('/api/drive-upload', {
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
  if (DEMO_MODE || isPreviewStudioSession(req.token)) {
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

  return postJsonApi<{ ok: boolean; error?: string }>('/api/drive-upload', {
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

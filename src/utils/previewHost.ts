export const PREVIEW_STUDIO_TOKEN = 'PREVIEW_STUDIO_TOKEN';

export interface PreviewStudioOrder {
  orderCode: string;
  fullName: string;
  maskedPhone: string;
  email: string;
  packageName: string;
  amount: number;
  sourceType: string;
  status: 'PAID';
  uploadedFiles: string[];
}

export const PREVIEW_STUDIO_ORDER: PreviewStudioOrder = {
  orderCode: 'VC849201',
  fullName: 'Nguyễn Minh Anh',
  maskedPhone: '090****723',
  email: 'minhanh.studio@gmail.com',
  packageName: 'Đặt cọc duyệt mẫu',
  amount: 368_000,
  sourceType: 'Tự thu âm mới 12–15 phút',
  status: 'PAID',
  uploadedFiles: [],
};

/**
 * Strictly returns true ONLY on local dev and AI Studio preview hosts.
 * Production domains (voice.nein.vn, *.vercel.app, custom domains) always return false.
 */
export function isAiStudioPreviewHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === 'localhost' || normalized === '127.0.0.1') {
    return true;
  }
  return normalized.endsWith('.run.app') && normalized.length > '.run.app'.length;
}

export function isCurrentHostAiStudioPreview(): boolean {
  if (typeof window === 'undefined') return false;
  return isAiStudioPreviewHostname(window.location.hostname || '');
}

export type RootPreviewMode = 'studio' | 'landing' | 'upload' | 'seo';

export function resolveRootPreviewMode(hostname: string, search: string): RootPreviewMode {
  if (!isAiStudioPreviewHostname(hostname)) {
    return 'studio';
  }
  const params = new URLSearchParams(search || '');
  const view = (params.get('view') || '').trim().toLowerCase();
  if (view === 'ldp' || view === 'landing') return 'landing';
  if (view === 'upload') return 'upload';
  if (view === 'seo') return 'seo';
  return 'studio';
}

export function shouldRenderLandingAtRoot(hostname: string, search: string): boolean {
  return resolveRootPreviewMode(hostname, search) === 'landing';
}

export function shouldUseUnlockedStudioPreview(
  hostname: string,
  search: string,
  forcePreviewProp?: boolean
): boolean {
  if (!isAiStudioPreviewHostname(hostname)) {
    return false;
  }
  if (forcePreviewProp) {
    return true;
  }
  const params = new URLSearchParams(search || '');
  return params.get('preview') === '1';
}

import { StudioSession } from '../studio/types';
import {
  AdminGpuSessionItem,
  AdminR2ClientItem,
  AdminR2Overview,
  AdminSheetOrder,
  AdminSheetOverview,
  ClientFilterMode,
  ClientSortField,
  GpuSortField,
  MergedAdminClientRow,
  MergedClientR2Status,
  SortDirection,
} from './types';

export const PRIMARY_ADMIN_EMAIL = 'nien.marketing@gmail.com';
export const FAIR_USE_WARNING_MINUTES_THRESHOLD = 240;
export const DEFAULT_FAIR_USE_LIMIT_MINUTES = 300;

export function isAdminSession(session: Pick<StudioSession, 'isAdmin' | 'email'> | null): boolean {
  if (!session) return false;
  if (session.isAdmin === true) return true;
  return String(session.email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function normalizeClientIdKey(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

const ORDER_STATUS_PRIORITY: Record<string, number> = {
  DELIVERED: 5,
  TRAINING: 4,
  UPLOADED: 3,
  PAID: 2,
  PENDING: 1,
};

function getOrderPriority(order: AdminSheetOrder): number {
  const statusKey = String(order.status || '').trim().toUpperCase();
  const base = ORDER_STATUS_PRIORITY[statusKey] || 0;
  const completeness = (order.fullName ? 0.3 : 0) + (order.email ? 0.3 : 0) + (order.orderCode ? 0.2 : 0);
  return base + completeness;
}

function buildOrderLookupByClientId(sheet: AdminSheetOverview | null): Map<string, AdminSheetOrder> {
  const map = new Map<string, AdminSheetOrder>();
  if (!sheet) return map;

  const candidates: AdminSheetOrder[] = [
    ...(Array.isArray(sheet.orders) ? sheet.orders : []),
    ...(Array.isArray(sheet.actionQueue) ? sheet.actionQueue : []),
  ];

  for (const order of candidates) {
    const key = normalizeClientIdKey(order?.clientId);
    if (!key) continue;

    const existing = map.get(key);
    if (!existing || getOrderPriority(order) >= getOrderPriority(existing)) {
      map.set(key, {
        orderCode: String(order.orderCode || existing?.orderCode || '').trim(),
        clientId: String(order.clientId || existing?.clientId || '').trim(),
        fullName: String(order.fullName || existing?.fullName || '').trim(),
        email: String(order.email || existing?.email || '').trim().toLowerCase(),
        status: String(order.status || existing?.status || '').trim().toUpperCase(),
        phone: String(order.phone || existing?.phone || '').trim(),
        packageName: String(order.packageName || existing?.packageName || '').trim(),
        amount: typeof order.amount === 'number' ? order.amount : existing?.amount,
        createdAt: String(order.createdAt || existing?.createdAt || '').trim(),
        paidAt: String(order.paidAt || existing?.paidAt || '').trim(),
        driveFolderUrl: String(order.driveFolderUrl || existing?.driveFolderUrl || '').trim(),
      });
    }
  }

  return map;
}

/**
 * Outer Join between r2.clients and sheet.clientUsage keyed by clientId.trim().toLowerCase(),
 * enriched with fullName, email, orderCode, and status from sheet.orders (and actionQueue fallback).
 */
export function mergeClientsWithR2AndSheet(
  sheet: AdminSheetOverview | null,
  r2: AdminR2Overview | null
): MergedAdminClientRow[] {
  const r2Map = new Map<string, AdminR2ClientItem>();
  if (r2 && Array.isArray(r2.clients)) {
    for (const item of r2.clients) {
      const key = normalizeClientIdKey(item?.clientId);
      if (!key) continue;
      r2Map.set(key, item);
    }
  }

  const usageMap = new Map<string, AdminSheetOverview['clientUsage'][number]>();
  if (sheet && Array.isArray(sheet.clientUsage)) {
    for (const item of sheet.clientUsage) {
      const key = normalizeClientIdKey(item?.clientId);
      if (!key) continue;
      usageMap.set(key, item);
    }
  }

  const orderMap = buildOrderLookupByClientId(sheet);
  const allKeys = new Set<string>([...r2Map.keys(), ...usageMap.keys()]);

  const fairUseLimit =
    Number(sheet?.config?.fairUseMinutesLimit) > 0
      ? Number(sheet?.config?.fairUseMinutesLimit)
      : DEFAULT_FAIR_USE_LIMIT_MINUTES;

  const hasR2Source = Boolean(r2);
  const merged: MergedAdminClientRow[] = [];

  for (const key of allKeys) {
    const r2Item = r2Map.get(key);
    const usageItem = usageMap.get(key);
    const orderItem = orderMap.get(key);

    const clientId =
      String(r2Item?.clientId || usageItem?.clientId || orderItem?.clientId || key).trim();
    const orderCode = String(usageItem?.orderCode || orderItem?.orderCode || '').trim();
    const fullName = String(usageItem?.fullName || orderItem?.fullName || '').trim();
    const email = String(usageItem?.email || orderItem?.email || '').trim().toLowerCase();
    const orderStatus = String(orderItem?.status || '').trim().toUpperCase();

    const requests = Number(usageItem?.requests || 0);
    const chars = Number(usageItem?.chars || 0);
    const audioMinutes = Number(usageItem?.audioMinutes || 0);

    const fairUsePct =
      usageItem && Number.isFinite(Number(usageItem.fairUsePct))
        ? Number(usageItem.fairUsePct)
        : fairUseLimit > 0
          ? Math.round((audioMinutes / fairUseLimit) * 1000) / 10
          : 0;

    const fairUseWarningThreshold = Math.min(
      FAIR_USE_WARNING_MINUTES_THRESHOLD,
      Math.round(fairUseLimit * 0.8)
    );
    const fairUseWarning = audioMinutes >= fairUseWarningThreshold;

    let r2Status: MergedClientR2Status = 'unknown';
    if (hasR2Source) {
      r2Status = r2Item && r2Item.ready === true ? 'ready' : 'missing';
    }

    merged.push({
      key,
      clientId,
      orderCode,
      fullName,
      email,
      orderStatus,
      r2Status,
      r2Present: Boolean(r2Item),
      fileCount: Number(r2Item?.fileCount || 0),
      sizeMB: Number(r2Item?.sizeMB || 0),
      lastModified: String(r2Item?.lastModified || ''),
      requests,
      chars,
      audioMinutes,
      fairUsePct,
      fairUseWarning,
    });
  }

  return merged;
}

function normalizeSearchableText(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function filterAndSortClients(
  rows: MergedAdminClientRow[],
  options: {
    query: string;
    filter: ClientFilterMode;
    sortField: ClientSortField;
    sortDirection: SortDirection;
  }
): MergedAdminClientRow[] {
  const cleanQuery = normalizeSearchableText(options.query);

  const filtered = rows.filter((row) => {
    if (options.filter === 'fair_use_warning' && !row.fairUseWarning) {
      return false;
    }
    if (options.filter === 'r2_incomplete' && row.r2Status !== 'missing') {
      return false;
    }
    if (!cleanQuery) return true;

    const haystack = normalizeSearchableText(
      `${row.clientId} ${row.fullName} ${row.email} ${row.orderCode} ${row.orderStatus}`
    );
    return haystack.includes(cleanQuery);
  });

  const dir = options.sortDirection === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (options.sortField === 'clientId') {
      return a.clientId.localeCompare(b.clientId) * dir;
    }
    const diff = (a[options.sortField] - b[options.sortField]) * dir;
    if (diff !== 0) return diff;
    return a.clientId.localeCompare(b.clientId);
  });
}

export function formatGpuClients(clients: string | string[] | undefined): string {
  if (Array.isArray(clients)) {
    return clients.map((item) => String(item || '').trim()).filter(Boolean).join(', ');
  }
  return String(clients || '').trim();
}

export function filterAndSortGpuSessions(
  sessions: AdminGpuSessionItem[],
  options: {
    query: string;
    sortField: GpuSortField;
    sortDirection: SortDirection;
  }
): AdminGpuSessionItem[] {
  const cleanQuery = normalizeSearchableText(options.query);

  const filtered = sessions.filter((session) => {
    if (!cleanQuery) return true;
    const haystack = normalizeSearchableText(
      `${session.timestamp} ${session.gpuType} ${formatGpuClients(session.clients)}`
    );
    return haystack.includes(cleanQuery);
  });

  const dir = options.sortDirection === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (options.sortField === 'timestamp') {
      const timeA = Date.parse(a.timestamp);
      const timeB = Date.parse(b.timestamp);
      if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
        return (timeA - timeB) * dir;
      }
      return String(a.timestamp || '').localeCompare(String(b.timestamp || '')) * dir;
    }
    const diff = (Number(a[options.sortField] || 0) - Number(b[options.sortField] || 0)) * dir;
    if (diff !== 0) return diff;
    return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
  });
}

export function formatVndSigned(amount: number): string {
  const numeric = Math.round(Number(amount) || 0);
  const sign = numeric < 0 ? '-' : '';
  const absFormatted = Math.abs(numeric)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absFormatted}đ`;
}

export function formatUsd(amount: number, decimals = 2): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return '$0.00';
  return `$${numeric.toFixed(decimals)}`;
}

export function formatNumber(amount: number, decimals = 0): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return '0';
  if (decimals <= 0) {
    return Math.round(numeric).toLocaleString('vi-VN');
  }
  return numeric.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateTimeShort(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '—';
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

export function sanitizeExternalHttpsUrl(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function clampPct(value: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, numeric));
}

export interface AdminSheetConfig {
  fairUseMinutesLimit: number;
  modalFreeCreditUsd: number;
  usdToVndRate: number;
}

export interface AdminOrdersSummary {
  totalLeads: number;
  paidOrders: number;
  deliveredOrders: number;
  conversionRatePct: number;
  allTimeRevenueVnd: number;
  monthlyRevenueVnd: number;
  actionQueueCount: number;
}

export interface AdminUsageSummary {
  requests: number;
  chars: number;
  audioMinutes: number;
  fairUseWarningsCount: number;
}

export interface AdminGpuSummary {
  sessions: number;
  uptimeSec: number;
  uptimeMinutes: number;
  renderSec: number;
  idleSec: number;
  audioSec: number;
  requests: number;
  efficiencyPct: number;
  estCostUsd: number;
  estCostVnd: number;
  monthlyFreeCreditUsd: number;
  remainingCreditUsd: number;
  creditUsedPct: number;
}

export interface AdminPnlSummary {
  monthlyRevenueVnd: number;
  monthlyGpuCostVnd: number;
  monthlyGrossProfitVnd: number;
}

export interface AdminActionQueueItem {
  orderCode: string;
  clientId: string;
  fullName: string;
  phone: string;
  email: string;
  packageName: string;
  amount: number;
  status: string;
  createdAt: string;
  paidAt: string;
  driveFolderUrl: string;
}

export interface AdminSheetOrder {
  orderCode?: string;
  clientId?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  packageName?: string;
  amount?: number;
  status?: string;
  createdAt?: string;
  paidAt?: string;
  driveFolderUrl?: string;
}

export interface AdminClientUsageItem {
  clientId: string;
  orderCode: string;
  email: string;
  fullName: string;
  requests: number;
  chars: number;
  audioMinutes: number;
  fairUsePct: number;
  fairUseWarning: boolean;
}

export interface AdminGpuSessionItem {
  timestamp: string;
  gpuType: string;
  uptimeSec: number;
  renderSec: number;
  idleSec: number;
  audioSec: number;
  requests: number;
  clients: string | string[];
  estCostUsd: number;
  scaledownWindow: number;
}

export interface AdminSheetOverview {
  month: string;
  availableMonths: string[];
  generatedAt: string;
  config: AdminSheetConfig;
  ordersSummary: AdminOrdersSummary;
  usageSummary: AdminUsageSummary;
  gpuSummary: AdminGpuSummary;
  pnl: AdminPnlSummary;
  actionQueue: AdminActionQueueItem[];
  orders?: AdminSheetOrder[];
  clientUsage: AdminClientUsageItem[];
  recentGpuSessions: AdminGpuSessionItem[];
}

export interface AdminR2Storage {
  totalObjects: number;
  totalMB: number;
  totalGB: number;
  freeTierGB: number;
  usedPctOfFreeTier: number;
  remainingFreeGB: number;
  estMonthlyStorageCostUsd: number;
  otherObjects: number;
  otherMB: number;
}

export interface AdminR2ClientItem {
  clientId: string;
  fileCount: number;
  sizeMB: number;
  ready: boolean;
  lastModified: string;
}

export interface AdminCloudflareAnalytics {
  enabled: boolean;
  note?: string;
  error?: string;
  classAOps?: number;
  classAFreeLimit?: number;
  classAPct?: number;
  classBOps?: number;
  classBFreeLimit?: number;
  classBPct?: number;
  egressMB?: number;
}

export interface AdminGpuConfig {
  type: string;
  ratePerHourUsd: number;
  scaledownWindowSec: number;
  monthlyFreeCreditUsd: number;
}

export interface AdminR2Overview {
  bucket: string;
  scannedAt: string;
  clientCount: number;
  storage: AdminR2Storage;
  clients: AdminR2ClientItem[];
  cloudflareAnalytics: AdminCloudflareAnalytics;
  gpuConfig: AdminGpuConfig;
}

export interface AdminOverviewResponse {
  ok: boolean;
  sheet: AdminSheetOverview | null;
  r2: AdminR2Overview | null;
  errors: {
    sheet?: string;
    r2?: string;
  };
  error?: string;
}

export type MergedClientR2Status = 'ready' | 'missing' | 'unknown';

export interface MergedAdminClientRow {
  key: string;
  clientId: string;
  orderCode: string;
  fullName: string;
  email: string;
  orderStatus: string;
  r2Status: MergedClientR2Status;
  r2Present: boolean;
  fileCount: number;
  sizeMB: number;
  lastModified: string;
  requests: number;
  chars: number;
  audioMinutes: number;
  fairUsePct: number;
  fairUseWarning: boolean;
}

export type ClientFilterMode = 'all' | 'fair_use_warning' | 'r2_incomplete';
export type ClientSortField = 'audioMinutes' | 'sizeMB' | 'requests' | 'clientId';
export type GpuSortField = 'timestamp' | 'uptimeSec' | 'estCostUsd' | 'requests';
export type SortDirection = 'asc' | 'desc';

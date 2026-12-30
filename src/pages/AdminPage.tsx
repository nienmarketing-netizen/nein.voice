import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderOpen,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { BrandWordmark } from '../components/BrandWordmark';
import { StudioLoginGate } from '../studio/components/StudioLoginGate';
import { StudioSession } from '../studio/types';
import { isAiStudioPreviewHostname } from '../utils/previewHost';
import {
  clampPct,
  filterAndSortClients,
  filterAndSortGpuSessions,
  formatDateTimeShort,
  formatGpuClients,
  formatNumber,
  formatUsd,
  formatVndSigned,
  isAdminSession,
  mergeClientsWithR2AndSheet,
  sanitizeExternalHttpsUrl,
} from '../admin/adminLogic';
import {
  buildPreviewAdminOverview,
  PREVIEW_ADMIN_SESSION,
  PREVIEW_NON_ADMIN_SESSION,
} from '../admin/previewMockData';
import {
  AdminOverviewResponse,
  ClientFilterMode,
  ClientSortField,
  GpuSortField,
  SortDirection,
} from '../admin/types';

const MODAL_BILLING_URL = 'https://modal.com/apps/nien-marketing/main/deployed/nein-voice-worker';
const CLOUDFLARE_R2_URL = 'https://dash.cloudflare.com';

type PreviewScenario = 'admin_ok' | 'r2_error' | 'forbidden' | 'logged_out';

function KpiSkeletonCard() {
  return (
    <div className="border border-[#E5E5E5] bg-white p-5 space-y-3 animate-pulse">
      <div className="h-3 w-28 bg-[#F5F5F5]" />
      <div className="h-8 w-36 bg-[#F5F5F5]" />
      <div className="h-2 w-full bg-[#F5F5F5]" />
      <div className="h-3 w-44 bg-[#F5F5F5]" />
    </div>
  );
}

function TableSkeletonRows({ cols }: { cols: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((rowIdx) => (
        <tr key={rowIdx} className="border-t border-[#E5E5E5] animate-pulse">
          {Array.from({ length: cols }).map((_, colIdx) => (
            <td key={colIdx} className="px-4 py-3">
              <div className="h-3.5 bg-[#F5F5F5] w-24" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function SortIcon({
  active,
  direction,
}: {
  active: boolean;
  direction: SortDirection;
}) {
  if (!active) {
    return <ArrowUpDown className="w-3.5 h-3.5 text-[#737373] shrink-0" />;
  }
  return direction === 'asc' ? (
    <ArrowUp className="w-3.5 h-3.5 text-[#111111] shrink-0" />
  ) : (
    <ArrowDown className="w-3.5 h-3.5 text-[#111111] shrink-0" />
  );
}

export function AdminPage() {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPreviewHost = isAiStudioPreviewHostname(hostname);

  const [previewScenario, setPreviewScenario] = useState<PreviewScenario>('admin_ok');
  const [session, setSession] = useState<StudioSession | null>(() =>
    isPreviewHost ? PREVIEW_ADMIN_SESSION : null
  );
  const [restoringSession, setRestoringSession] = useState<boolean>(!isPreviewHost);
  const [forbiddenByApi, setForbiddenByApi] = useState<boolean>(false);

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(() =>
    isPreviewHost ? buildPreviewAdminOverview('2026-12', false) : null
  );
  const [loadingOverview, setLoadingOverview] = useState<boolean>(false);
  const [fatalError, setFatalError] = useState<string>('');

  // Block 2 (Clients) search / filter / sort
  const [clientQuery, setClientQuery] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<ClientFilterMode>('all');
  const [clientSortField, setClientSortField] = useState<ClientSortField>('audioMinutes');
  const [clientSortDirection, setClientSortDirection] = useState<SortDirection>('desc');

  // Block 4 (GPU Sessions) search / sort
  const [gpuQuery, setGpuQuery] = useState<string>('');
  const [gpuSortField, setGpuSortField] = useState<GpuSortField>('timestamp');
  const [gpuSortDirection, setGpuSortDirection] = useState<SortDirection>('desc');

  // One-click copy feedback
  const [copiedKey, setCopiedKey] = useState<string>('');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyText = useCallback(async (key: string, value: string) => {
    const clean = String(value || '').trim();
    if (!clean) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(clean);
      } else {
        const temp = document.createElement('textarea');
        temp.value = clean;
        temp.setAttribute('readonly', 'true');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey('');
      }, 1500);
    } catch {
      // Ignore clipboard permission failures gracefully
    }
  }, []);

  // Restore HttpOnly cookie session on non-preview hosts
  useEffect(() => {
    if (isPreviewHost) {
      setRestoringSession(false);
      return;
    }

    let cancelled = false;
    const restore = async () => {
      try {
        const res = await fetch('/api/auth-google', {
          method: 'GET',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          authenticated?: boolean;
          session?: StudioSession;
        };
        if (!cancelled && data.authenticated && data.session) {
          setSession(data.session);
        }
      } catch {
        // Show login gate if unable to restore session
      } finally {
        if (!cancelled) {
          setRestoringSession(false);
        }
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [isPreviewHost]);

  const userIsAdmin = isAdminSession(session) && !forbiddenByApi;

  const fetchOverview = useCallback(
    async (monthParam: string) => {
      if (isPreviewHost) {
        setLoadingOverview(true);
        setFatalError('');
        const target = monthParam || '2026-12';
        window.setTimeout(() => {
          const mock = buildPreviewAdminOverview(target, previewScenario === 'r2_error');
          setOverview(mock);
          if (!monthParam && mock.sheet?.month) {
            setSelectedMonth(mock.sheet.month);
          }
          setLoadingOverview(false);
        }, 120);
        return;
      }

      setLoadingOverview(true);
      setFatalError('');

      try {
        const query = monthParam ? `?month=${encodeURIComponent(monthParam)}` : '';
        const res = await fetch(`/api/admin-overview${query}`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
          },
        });

        if (res.status === 401) {
          setSession(null);
          setOverview(null);
          return;
        }

        if (res.status === 403) {
          setForbiddenByApi(true);
          setOverview(null);
          return;
        }

        const data = (await res.json().catch(() => null)) as AdminOverviewResponse | null;
        if (!res.ok || !data || data.ok !== true) {
          setFatalError(
            data?.error || `Máy chủ trả về lỗi HTTP ${res.status}. Vui lòng thử làm mới.`
          );
          return;
        }

        setOverview(data);
        if (!monthParam && data.sheet?.month) {
          setSelectedMonth(data.sheet.month);
        }
      } catch {
        setFatalError('Không thể kết nối máy chủ quản trị lúc này. Vui lòng kiểm tra mạng và thử lại.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [isPreviewHost, previewScenario]
  );

  // Trigger initial fetch when authorized admin session is ready (or preview scenario changes)
  useEffect(() => {
    if (restoringSession) return;
    if (!session || !userIsAdmin) return;
    void fetchOverview(selectedMonth);
  }, [restoringSession, session, userIsAdmin, selectedMonth, fetchOverview]);

  const handleAuthenticated = (nextSession: StudioSession) => {
    setForbiddenByApi(false);
    setSession(nextSession);
  };

  const handleLogout = async () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // No-op
    }
    if (session && !session.isPreview) {
      try {
        await fetch('/api/auth-google', {
          method: 'DELETE',
          credentials: 'include',
          headers: { 'X-Requested-With': 'fetch' },
        });
      } catch {
        // Proceed with client sign-out
      }
    }
    setForbiddenByApi(false);
    setSession(null);
    setOverview(null);
  };

  const handleSwitchPreviewScenario = (next: PreviewScenario) => {
    setPreviewScenario(next);
    setForbiddenByApi(false);
    setFatalError('');
    if (next === 'logged_out') {
      setSession(null);
      setOverview(null);
      return;
    }
    if (next === 'forbidden') {
      setSession(PREVIEW_NON_ADMIN_SESSION);
      setOverview(null);
      return;
    }
    setSession(PREVIEW_ADMIN_SESSION);
    const targetMonth = selectedMonth || '2026-12';
    setSelectedMonth(targetMonth);
    setOverview(buildPreviewAdminOverview(targetMonth, next === 'r2_error'));
  };

  const handleClientSort = (field: ClientSortField) => {
    if (clientSortField === field) {
      setClientSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setClientSortField(field);
      setClientSortDirection(field === 'clientId' ? 'asc' : 'desc');
    }
  };

  const handleGpuSort = (field: GpuSortField) => {
    if (gpuSortField === field) {
      setGpuSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setGpuSortField(field);
      setGpuSortDirection('desc');
    }
  };

  const sheet = overview?.sheet ?? null;
  const r2 = overview?.r2 ?? null;
  const errors = overview?.errors ?? {};

  const monthOptions = useMemo(() => {
    const list = Array.isArray(sheet?.availableMonths) ? [...sheet.availableMonths] : [];
    const active = selectedMonth || sheet?.month || '';
    if (active && !list.includes(active)) {
      list.unshift(active);
    }
    return list;
  }, [sheet?.availableMonths, sheet?.month, selectedMonth]);

  const mergedClients = useMemo(
    () => mergeClientsWithR2AndSheet(sheet, r2),
    [sheet, r2]
  );

  const clientCounts = useMemo(() => {
    let fairUseWarn = 0;
    let r2Missing = 0;
    for (const row of mergedClients) {
      if (row.fairUseWarning) fairUseWarn += 1;
      if (row.r2Status === 'missing') r2Missing += 1;
    }
    return {
      total: mergedClients.length,
      fairUseWarn,
      r2Missing,
    };
  }, [mergedClients]);

  const visibleClients = useMemo(
    () =>
      filterAndSortClients(mergedClients, {
        query: clientQuery,
        filter: clientFilter,
        sortField: clientSortField,
        sortDirection: clientSortDirection,
      }),
    [mergedClients, clientQuery, clientFilter, clientSortField, clientSortDirection]
  );

  const actionQueue = useMemo(
    () => (Array.isArray(sheet?.actionQueue) ? sheet.actionQueue : []),
    [sheet?.actionQueue]
  );

  const visibleGpuSessions = useMemo(() => {
    const raw = Array.isArray(sheet?.recentGpuSessions) ? sheet.recentGpuSessions.slice(0, 20) : [];
    return filterAndSortGpuSessions(raw, {
      query: gpuQuery,
      sortField: gpuSortField,
      sortDirection: gpuSortDirection,
    });
  }, [sheet?.recentGpuSessions, gpuQuery, gpuSortField, gpuSortDirection]);

  // 1. Restoring session state
  if (restoringSession) {
    return (
      <div className="min-h-screen bg-white text-[#737373] flex items-center justify-center px-6">
        <div className="font-mono-tech text-xs uppercase tracking-widest">
          Đang xác thực quyền quản trị nein. Voice...
        </div>
      </div>
    );
  }

  // 2. Unauthenticated state -> reuse Google Sign-In flow (StudioLoginGate)
  if (!session) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        {isPreviewHost && (
          <div className="bg-[#F5F5F5] border-b border-[#E5E5E5] px-4 py-2 text-xs text-[#737373] flex flex-wrap items-center justify-between gap-2">
            <span>Chế độ Preview nội bộ (/admin)</span>
            <button
              type="button"
              onClick={() => handleSwitchPreviewScenario('admin_ok')}
              className="font-semibold text-[#111111] hover:text-[#C81E1E] underline cursor-pointer"
            >
              Quay lại bảng điều khiển mẫu
            </button>
          </div>
        )}
        <StudioLoginGate
          canEnterPreview={isPreviewHost}
          onEnterPreview={() => handleSwitchPreviewScenario('admin_ok')}
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  // 3. Authenticated but NOT Admin -> 403 UI
  if (!userIsAdmin) {
    return (
      <div className="min-h-screen bg-white text-[#111111] flex flex-col">
        <header className="border-b border-[#E5E5E5] bg-white">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link to="/" className="inline-flex items-center shrink-0">
                <BrandWordmark className="text-[22px] sm:text-[26px] text-[#111111]" />
              </Link>
              <span className="h-4 w-px bg-[#E5E5E5] shrink-0" aria-hidden="true" />
              <span className="type-kicker text-[#C81E1E] shrink-0 whitespace-nowrap">ADMIN</span>
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111] hover:text-[#C81E1E] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Về Phòng Thu</span>
            </Link>
          </div>
        </header>

        {isPreviewHost && (
          <div className="bg-[#F5F5F5] border-b border-[#E5E5E5] px-4 py-2 text-xs text-[#737373] flex flex-wrap items-center justify-between gap-2">
            <span>Chế độ Preview nội bộ: Đang mô phỏng tài khoản không phải quản trị viên (403)</span>
            <button
              type="button"
              onClick={() => handleSwitchPreviewScenario('admin_ok')}
              className="font-semibold text-[#111111] hover:text-[#C81E1E] underline cursor-pointer"
            >
              Chuyển về Admin mẫu
            </button>
          </div>
        )}

        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-[460px] border border-[#E5E5E5] bg-white p-8 text-center">
            <ShieldAlert className="w-7 h-7 text-[#C81E1E] mx-auto" />
            <h1 className="mt-4 type-subdisplay text-[#111111]">
              Không có quyền truy cập trang quản trị
            </h1>
            <p className="mt-2.5 type-body text-[#737373]">
              Tài khoản{' '}
              <span className="font-mono-tech text-xs text-[#111111] font-medium">
                {session.email}
              </span>{' '}
              không thuộc danh sách quản trị viên hệ thống nein. Voice.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <Link
                to="/"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#111111] hover:bg-[#262626] text-white text-sm font-semibold px-4 py-2.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Quay về Phòng Thu</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex-1 inline-flex items-center justify-center gap-2 border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-sm font-medium px-4 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 4. Authorized Admin Dashboard
  const monthlyRevenueVnd = sheet?.pnl?.monthlyRevenueVnd ?? sheet?.ordersSummary?.monthlyRevenueVnd ?? 0;
  const monthlyGpuCostVnd = sheet?.pnl?.monthlyGpuCostVnd ?? sheet?.gpuSummary?.estCostVnd ?? 0;
  const monthlyGrossProfitVnd =
    sheet?.pnl?.monthlyGrossProfitVnd ?? monthlyRevenueVnd - monthlyGpuCostVnd;

  const gpuCreditLimitUsd =
    sheet?.gpuSummary?.monthlyFreeCreditUsd ??
    r2?.gpuConfig?.monthlyFreeCreditUsd ??
    sheet?.config?.modalFreeCreditUsd ??
    30;
  const gpuEstCostUsd = sheet?.gpuSummary?.estCostUsd ?? 0;
  const gpuCreditUsedPct = clampPct(
    sheet?.gpuSummary?.creditUsedPct ??
      (gpuCreditLimitUsd > 0 ? (gpuEstCostUsd / gpuCreditLimitUsd) * 100 : 0)
  );
  const scaledownWindowSec =
    r2?.gpuConfig?.scaledownWindowSec ??
    sheet?.recentGpuSessions?.[0]?.scaledownWindow ??
    60;

  const r2UsedGb = r2?.storage?.totalGB ?? 0;
  const r2FreeTierGb = r2?.storage?.freeTierGB ?? 10;
  const r2UsedPct = clampPct(
    r2?.storage?.usedPctOfFreeTier ?? (r2FreeTierGb > 0 ? (r2UsedGb / r2FreeTierGb) * 100 : 0)
  );

  const fairUseWarningsCount = sheet?.usageSummary?.fairUseWarningsCount ?? 0;
  const isInitialLoading = loadingOverview && !overview;

  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col">
      {/* Preview Scenario Switcher (Strictly localhost / *.run.app only) */}
      {isPreviewHost && (
        <div className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono-tech text-[#737373]">
              PREVIEW MODE · Dữ liệu mẫu chỉ hiển thị trên môi trường xem trước
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'admin_ok', label: 'Đủ 2 nguồn' },
                  { id: 'r2_error', label: 'Lỗi nguồn R2' },
                  { id: 'forbidden', label: 'Thử 403' },
                  { id: 'logged_out', label: 'Chưa đăng nhập' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchPreviewScenario(item.id)}
                  className={`px-2.5 py-1 border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    previewScenario === item.id
                      ? 'bg-[#111111] text-white border-[#111111] font-medium'
                      : 'bg-white text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E5E5E5]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 min-h-14 sm:min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-4">
          {/* Left: BrandWordmark + ADMIN */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <Link to="/admin" className="inline-flex items-center shrink-0">
              <BrandWordmark className="text-[22px] sm:text-[26px] text-[#111111]" />
            </Link>
            <span className="h-4 w-px bg-[#E5E5E5] shrink-0" aria-hidden="true" />
            <span className="type-kicker text-[#C81E1E] shrink-0 whitespace-nowrap">ADMIN</span>
          </div>

          {/* Right: Month Select, Manual Refresh, Back to Studio, External Billing/R2 Links */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <label htmlFor="admin-month-select" className="sr-only">
              Chọn tháng thống kê
            </label>
            <select
              id="admin-month-select"
              value={selectedMonth || sheet?.month || ''}
              disabled={loadingOverview || monthOptions.length === 0}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-9 bg-[#F5F5F5] border border-[#E5E5E5] hover:border-[#111111] focus:border-[#111111] px-3 text-xs font-mono-tech font-semibold text-[#111111] outline-none cursor-pointer disabled:opacity-60"
            >
              {monthOptions.length === 0 ? (
                <option value="">Tháng hiện tại</option>
              ) : (
                monthOptions.map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={loadingOverview}
              onClick={() => void fetchOverview(selectedMonth)}
              className="h-9 inline-flex items-center gap-1.5 bg-[#111111] hover:bg-[#262626] disabled:opacity-60 text-white text-xs font-semibold px-3.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${loadingOverview ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>

            <Link
              to="/"
              className="h-9 inline-flex items-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-xs font-medium px-3 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Về Phòng Thu</span>
            </Link>

            <span className="hidden lg:inline-block h-4 w-px bg-[#E5E5E5]" aria-hidden="true" />

            <a
              href={MODAL_BILLING_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#737373] hover:text-[#111111] hover:underline transition-colors whitespace-nowrap shrink-0 px-1"
            >
              <span>Modal Billing</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>

            <a
              href={CLOUDFLARE_R2_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#737373] hover:text-[#111111] hover:underline transition-colors whitespace-nowrap shrink-0 px-1"
            >
              <span>Cloudflare R2</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Top Meta Strip */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#E5E5E5]">
          <div>
            <h1 className="type-subdisplay text-[#111111]">
              Quản trị tài nguyên &amp; vận hành
            </h1>
            <p className="mt-1 text-xs text-[#737373] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Quản trị viên: {session.email}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tech">
                Kỳ dữ liệu: {sheet?.month || selectedMonth || 'Hiện tại'}
              </span>
              {sheet?.generatedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">
                    Sheet cập nhật: {formatDateTimeShort(sheet.generatedAt)}
                  </span>
                </>
              )}
              {r2?.scannedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">
                    R2 quét lúc: {formatDateTimeShort(r2.scannedAt)}
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737373] hover:text-[#C81E1E] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>

        {/* Fatal API Error Banner */}
        {fatalError && (
          <div
            role="alert"
            className="border border-[#C81E1E] bg-[#F5F5F5] p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-center gap-2 text-[#111111]">
              <AlertTriangle className="w-4 h-4 text-[#C81E1E] shrink-0" />
              <span>{fatalError}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchOverview(selectedMonth)}
              className="text-xs font-semibold text-[#C81E1E] hover:underline cursor-pointer whitespace-nowrap"
            >
              Thử tải lại
            </button>
          </div>
        )}

        {/* BLOCK 1: 4 KPI Overview Cards */}
        <section aria-label="Chỉ số KPI tổng quan">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {isInitialLoading ? (
              <>
                <KpiSkeletonCard />
                <KpiSkeletonCard />
                <KpiSkeletonCard />
                <KpiSkeletonCard />
              </>
            ) : (
              <>
                {/* KPI 1: Revenue & Monthly P&L */}
                <article className="border border-[#E5E5E5] bg-white p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#737373]">
                      Doanh thu &amp; P&amp;L tháng
                    </div>
                    <div className="mt-2 font-mono-tech text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111] leading-none">
                      {sheet ? formatVndSigned(monthlyRevenueVnd) : '—'}
                    </div>
                  </div>

                  {errors.sheet ? (
                    <div className="text-xs text-[#C81E1E] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errors.sheet}</span>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#E5E5E5] space-y-1 text-xs text-[#737373]">
                      <div className="font-mono-tech leading-relaxed">
                        Chi phí GPU ước tính:{' '}
                        <span className="text-[#111111] font-medium">
                          {formatVndSigned(monthlyGpuCostVnd)}
                        </span>{' '}
                        <span aria-hidden="true">|</span> Lợi nhuận gộp:{' '}
                        <span
                          className={`font-semibold ${
                            monthlyGrossProfitVnd < 0 ? 'text-[#C81E1E]' : 'text-[#111111]'
                          }`}
                        >
                          {formatVndSigned(monthlyGrossProfitVnd)}
                        </span>
                      </div>
                      {sheet?.ordersSummary && (
                        <div className="font-mono-tech text-[11px] text-[#737373]">
                          Lũy kế toàn thời gian: {formatVndSigned(sheet.ordersSummary.allTimeRevenueVnd)}{' '}
                          · Chuyển đổi {formatNumber(sheet.ordersSummary.conversionRatePct, 1)}%
                        </div>
                      )}
                    </div>
                  )}
                </article>

                {/* KPI 2: Modal GPU T4 ($30 Credit Free) */}
                <article className="border border-[#E5E5E5] bg-white p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#737373]">
                        Modal GPU T4 (${gpuCreditLimitUsd} Credit Free)
                      </span>
                      <span className="font-mono-tech text-xs font-semibold text-[#111111]">
                        {sheet ? `${formatNumber(gpuCreditUsedPct, 1)}%` : '—'}
                      </span>
                    </div>

                    <div className="mt-2 font-mono-tech text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111] leading-none">
                      {sheet ? formatUsd(gpuEstCostUsd, 2) : '—'}
                      <span className="text-sm font-normal text-[#737373] ml-1">
                        / ${gpuCreditLimitUsd}
                      </span>
                    </div>

                    <div
                      className="mt-3 h-2 w-full bg-[#F5F5F5] border border-[#E5E5E5] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={Math.round(gpuCreditUsedPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Mức sử dụng credit Modal GPU T4"
                    >
                      <div
                        className={`h-full transition-all duration-200 ${
                          gpuCreditUsedPct >= 80 ? 'bg-[#C81E1E]' : 'bg-[#111111]'
                        }`}
                        style={{ width: `${gpuCreditUsedPct}%` }}
                      />
                    </div>
                  </div>

                  {errors.sheet ? (
                    <div className="text-xs text-[#C81E1E] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errors.sheet}</span>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#E5E5E5] space-y-1 text-xs text-[#737373]">
                      <div className="font-mono-tech flex flex-wrap items-center gap-x-2">
                        <span>
                          Bật máy:{' '}
                          <strong className="text-[#111111] font-semibold">
                            {formatNumber(sheet?.gpuSummary?.uptimeMinutes ?? 0, 1)} phút
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Hiệu suất:{' '}
                          <strong className="text-[#111111] font-semibold">
                            {formatNumber(sheet?.gpuSummary?.efficiencyPct ?? 0, 1)}%
                          </strong>
                        </span>
                      </div>
                      <div className="text-[11px] text-[#737373] font-mono-tech">
                        Tắt sau {scaledownWindowSec}s chờ · {sheet?.gpuSummary?.sessions ?? 0} phiên
                      </div>
                    </div>
                  )}
                </article>

                {/* KPI 3: Cloudflare R2 (10 GB Free) */}
                <article className="border border-[#E5E5E5] bg-white p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#737373]">
                        Cloudflare R2 ({r2FreeTierGb} GB Free)
                      </span>
                      <span className="font-mono-tech text-xs font-semibold text-[#111111]">
                        {r2 ? `${formatNumber(r2UsedPct, 1)}%` : '—'}
                      </span>
                    </div>

                    <div className="mt-2 font-mono-tech text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111] leading-none">
                      {r2 ? `${formatNumber(r2UsedGb, 2)} GB` : '—'}
                      <span className="text-sm font-normal text-[#737373] ml-1">
                        / {r2FreeTierGb} GB
                      </span>
                    </div>

                    <div
                      className="mt-3 h-2 w-full bg-[#F5F5F5] border border-[#E5E5E5] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={Math.round(r2UsedPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Mức sử dụng dung lượng Cloudflare R2"
                    >
                      <div
                        className={`h-full transition-all duration-200 ${
                          r2UsedPct >= 80 ? 'bg-[#C81E1E]' : 'bg-[#111111]'
                        }`}
                        style={{ width: `${r2UsedPct}%` }}
                      />
                    </div>
                  </div>

                  {errors.r2 ? (
                    <div className="text-xs text-[#C81E1E] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errors.r2}</span>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#E5E5E5] space-y-1 text-xs text-[#737373]">
                      <div className="font-mono-tech flex flex-wrap items-center gap-x-2">
                        <span>
                          Bộ giọng:{' '}
                          <strong className="text-[#111111] font-semibold">
                            {formatNumber(r2?.clientCount ?? 0)}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Tổng file:{' '}
                          <strong className="text-[#111111] font-semibold">
                            {formatNumber(r2?.storage?.totalObjects ?? 0)}
                          </strong>
                        </span>
                      </div>

                      {r2?.cloudflareAnalytics?.enabled ? (
                        <div className="font-mono-tech text-[11px] text-[#737373]">
                          Class A: {formatNumber(r2.cloudflareAnalytics.classAOps ?? 0)} (
                          {formatNumber(r2.cloudflareAnalytics.classAPct ?? 0, 1)}%) · Class B:{' '}
                          {formatNumber(r2.cloudflareAnalytics.classBOps ?? 0)} (
                          {formatNumber(r2.cloudflareAnalytics.classBPct ?? 0, 1)}%)
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#737373]">
                          Số liệu lưu trữ thật qua S3
                        </div>
                      )}
                    </div>
                  )}
                </article>

                {/* KPI 4: Operations & Fair Use */}
                <article className="border border-[#E5E5E5] bg-white p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#737373]">
                      Vận hành &amp; Fair Use
                    </div>
                    <div className="mt-2 font-mono-tech text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111] leading-none">
                      {sheet ? formatNumber(sheet.usageSummary.audioMinutes, 1) : '—'}
                      <span className="text-sm font-normal text-[#737373] ml-1.5">phút audio</span>
                    </div>
                  </div>

                  {errors.sheet ? (
                    <div className="text-xs text-[#C81E1E] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errors.sheet}</span>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#E5E5E5] space-y-1 text-xs text-[#737373]">
                      <div className="font-mono-tech flex flex-wrap items-center gap-x-2">
                        <span>
                          Đã TT / Bàn giao:{' '}
                          <strong className="text-[#111111] font-semibold">
                            {sheet?.ordersSummary?.paidOrders ?? 0}/
                            {sheet?.ordersSummary?.deliveredOrders ?? 0}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Chờ xử lý:{' '}
                          <strong
                            className={`font-semibold ${
                              (sheet?.ordersSummary?.actionQueueCount ?? 0) > 0
                                ? 'text-[#C81E1E]'
                                : 'text-[#111111]'
                            }`}
                          >
                            {sheet?.ordersSummary?.actionQueueCount ?? 0}
                          </strong>
                        </span>
                      </div>

                      {fairUseWarningsCount > 0 ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C81E1E]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {fairUseWarningsCount} khách hàng cảnh báo Fair Use (&gt;200 phút)
                          </span>
                        </div>
                      ) : (
                        <div className="font-mono-tech text-[11px] text-[#737373]">
                          {formatNumber(sheet?.usageSummary?.requests ?? 0)} lượt tạo · Không có
                          cảnh báo Fair Use
                        </div>
                      )}
                    </div>
                  )}
                </article>
              </>
            )}
          </div>
        </section>

        {/* BLOCK 2: Clients & Fair Use + R2 Storage Table (Outer Join by clientId) */}
        <section aria-label="Bảng Khách hàng, Fair Use và Lưu trữ R2" className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div>
              <h2 className="type-card-title text-[#111111]">
                Khách hàng, Fair Use &amp; Lưu trữ R2
              </h2>
              <p className="text-xs text-[#737373] mt-0.5">
                Đối chiếu gộp theo <span className="font-mono-tech">clientId</span> giữa lưu trữ R2,
                lượt tạo trong tháng và hồ sơ đơn hàng.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                  placeholder="Tìm ClientId, tên, email, mã đơn..."
                  aria-label="Tìm khách hàng"
                  className="h-9 w-full sm:w-64 bg-[#F5F5F5] focus:bg-white border border-[#E5E5E5] focus:border-[#111111] pl-8 pr-3 text-xs text-[#111111] outline-none transition-colors"
                />
              </div>

              {/* Segmented Filter Controls */}
              <div
                role="group"
                aria-label="Lọc danh sách khách hàng"
                className="inline-flex items-center p-0.5 bg-[#F5F5F5] border border-[#E5E5E5]"
              >
                {(
                  [
                    { id: 'all', label: `Tất cả (${clientCounts.total})` },
                    { id: 'fair_use_warning', label: `Cảnh báo Fair Use (${clientCounts.fairUseWarn})` },
                    { id: 'r2_incomplete', label: `Thiếu file R2 (${clientCounts.r2Missing})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setClientFilter(tab.id)}
                    className={`px-2.5 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      clientFilter === tab.id
                        ? 'bg-white text-[#111111] font-semibold border border-[#E5E5E5]'
                        : 'text-[#737373] hover:text-[#111111] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(errors.sheet || errors.r2) && (
            <div className="border border-[#E5E5E5] bg-[#F5F5F5] px-4 py-2.5 text-xs text-[#C81E1E] flex flex-wrap items-center gap-x-4 gap-y-1">
              {errors.sheet && <span>Lỗi Sheet: {errors.sheet}</span>}
              {errors.r2 && <span>Lỗi R2: {errors.r2}</span>}
            </div>
          )}

          <div className="border border-[#E5E5E5] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5] text-xs font-semibold text-[#737373]">
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleClientSort('clientId')}
                      className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap"
                    >
                      <span>ClientId</span>
                      <SortIcon
                        active={clientSortField === 'clientId'}
                        direction={clientSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Tên / Email</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Trạng thái R2</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleClientSort('sizeMB')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Dung lượng (MB)</span>
                      <SortIcon
                        active={clientSortField === 'sizeMB'}
                        direction={clientSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleClientSort('requests')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Số lượt tạo</span>
                      <SortIcon
                        active={clientSortField === 'requests'}
                        direction={clientSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleClientSort('audioMinutes')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Phút audio tháng</span>
                      <SortIcon
                        active={clientSortField === 'audioMinutes'}
                        direction={clientSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 w-44 whitespace-nowrap">% Fair Use</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-[#E5E5E5]">
                {isInitialLoading ? (
                  <TableSkeletonRows cols={7} />
                ) : visibleClients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#737373]">
                      {mergedClients.length === 0
                        ? 'Chưa có dữ liệu khách hàng từ R2 hoặc Google Sheets.'
                        : 'Không tìm thấy khách hàng nào khớp với bộ lọc hiện tại.'}
                    </td>
                  </tr>
                ) : (
                  visibleClients.map((row) => {
                    const fairUseWidth = clampPct(row.fairUsePct);
                    const copyId = `client:${row.key}`;
                    const isCopied = copiedKey === copyId;

                    return (
                      <tr key={row.key} className="hover:bg-[#F5F5F5]/60 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tech text-xs font-semibold text-[#111111]">
                              {row.clientId}
                            </span>
                            <button
                              type="button"
                              title="Sao chép ClientId"
                              aria-label={`Sao chép ClientId ${row.clientId}`}
                              onClick={() => void handleCopyText(copyId, row.clientId)}
                              className="p-1 text-[#737373] hover:text-[#111111] transition-colors cursor-pointer shrink-0"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-[#111111]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          {(row.orderCode || row.orderStatus) && (
                            <div className="mt-0.5 font-mono-tech text-[11px] text-[#737373]">
                              {row.orderCode}
                              {row.orderCode && row.orderStatus ? ' · ' : ''}
                              {row.orderStatus}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="text-sm font-medium text-[#111111]">
                            {row.fullName || 'Chưa có tên trên Sheet'}
                          </div>
                          <div className="font-mono-tech text-xs text-[#737373] mt-0.5">
                            {row.email || '—'}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          {row.r2Status === 'ready' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111111]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#111111] shrink-0" />
                              <span>Ready</span>
                            </span>
                          ) : row.r2Status === 'missing' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C81E1E]">
                              <AlertTriangle className="w-3.5 h-3.5 text-[#C81E1E] shrink-0" />
                              <span>Thiếu file</span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#737373]">Chưa có dữ liệu R2</span>
                          )}
                          {row.r2Present && (
                            <div className="font-mono-tech text-[11px] text-[#737373] mt-0.5">
                              {formatNumber(row.fileCount)} file
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-right font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                          {row.r2Present ? `${formatNumber(row.sizeMB, 1)} MB` : '—'}
                        </td>

                        <td className="px-4 py-3 align-top text-right font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                          {formatNumber(row.requests)}
                        </td>

                        <td
                          className={`px-4 py-3 align-top text-right font-mono-tech text-xs whitespace-nowrap ${
                            row.fairUseWarning
                              ? 'text-[#C81E1E] font-bold'
                              : 'text-[#111111] font-medium'
                          }`}
                        >
                          {formatNumber(row.audioMinutes, 1)} phút
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center justify-between gap-2 font-mono-tech text-xs">
                            <span
                              className={
                                row.fairUseWarning
                                  ? 'text-[#C81E1E] font-bold'
                                  : 'text-[#111111] font-medium'
                              }
                            >
                              {formatNumber(row.fairUsePct, 1)}%
                            </span>
                            {row.fairUseWarning && (
                              <span className="text-[11px] font-sans font-semibold text-[#C81E1E]">
                                Vượt 200p
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 h-1.5 w-full bg-[#F5F5F5] border border-[#E5E5E5] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-200 ${
                                row.fairUseWarning ? 'bg-[#C81E1E]' : 'bg-[#111111]'
                              }`}
                              style={{ width: `${fairUseWidth}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* BLOCK 3: Operations Action Queue */}
        <section aria-label="Hàng chờ vận hành" className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 className="type-card-title text-[#111111]">
                Hàng chờ vận hành ({actionQueue.length})
              </h2>
              <p className="text-xs text-[#737373] mt-0.5">
                Các đơn trạng thái <span className="font-mono-tech">PAID</span>,{' '}
                <span className="font-mono-tech">UPLOADED</span>,{' '}
                <span className="font-mono-tech">TRAINING</span> cần xử lý hoặc bàn giao giọng.
              </p>
            </div>
          </div>

          {errors.sheet && !sheet ? (
            <div className="border border-[#E5E5E5] bg-[#F5F5F5] px-4 py-3 text-xs text-[#C81E1E]">
              Không thể tải hàng chờ vận hành: {errors.sheet}
            </div>
          ) : actionQueue.length === 0 && !isInitialLoading ? (
            <div className="border border-[#E5E5E5] bg-[#F5F5F5] px-4 py-4 text-sm text-[#737373]">
              Không có đơn nào đang chờ xử lý.
            </div>
          ) : (
            <div className="border border-[#E5E5E5] bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5] text-xs font-semibold text-[#737373]">
                    <th className="px-4 py-2.5 whitespace-nowrap">Mã đơn / ClientId</th>
                    <th className="px-4 py-2.5">Khách hàng</th>
                    <th className="px-4 py-2.5">Gói dịch vụ</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Số tiền</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Trạng thái</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Thanh toán / Tạo đơn</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Thư mục Drive</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-[#E5E5E5]">
                  {isInitialLoading ? (
                    <TableSkeletonRows cols={7} />
                  ) : (
                    actionQueue.map((item) => {
                      const safeDriveUrl = sanitizeExternalHttpsUrl(item.driveFolderUrl);
                      const orderCopyKey = `queue-order:${item.orderCode}`;
                      const clientCopyKey = `queue-client:${item.orderCode}:${item.clientId}`;

                      return (
                        <tr
                          key={`${item.orderCode}-${item.clientId}`}
                          className="hover:bg-[#F5F5F5]/60 transition-colors"
                        >
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tech text-xs font-bold text-[#111111]">
                                {item.orderCode}
                              </span>
                              <button
                                type="button"
                                title="Sao chép mã đơn"
                                aria-label={`Sao chép mã đơn ${item.orderCode}`}
                                onClick={() => void handleCopyText(orderCopyKey, item.orderCode)}
                                className="p-0.5 text-[#737373] hover:text-[#111111] cursor-pointer"
                              >
                                {copiedKey === orderCopyKey ? (
                                  <Check className="w-3.5 h-3.5 text-[#111111]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {item.clientId && (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="font-mono-tech text-[11px] text-[#737373]">
                                  {item.clientId}
                                </span>
                                <button
                                  type="button"
                                  title="Sao chép ClientId"
                                  aria-label={`Sao chép ClientId ${item.clientId}`}
                                  onClick={() =>
                                    void handleCopyText(clientCopyKey, item.clientId)
                                  }
                                  className="p-0.5 text-[#737373] hover:text-[#111111] cursor-pointer"
                                >
                                  {copiedKey === clientCopyKey ? (
                                    <Check className="w-3 h-3 text-[#111111]" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 align-top">
                            <div className="font-medium text-[#111111]">{item.fullName || '—'}</div>
                            <div className="font-mono-tech text-xs text-[#737373] mt-0.5">
                              {item.phone || '—'} · {item.email || '—'}
                            </div>
                          </td>

                          <td className="px-4 py-3 align-top text-xs text-[#111111]">
                            {item.packageName || '—'}
                          </td>

                          <td className="px-4 py-3 align-top text-right font-mono-tech text-xs font-semibold text-[#111111] whitespace-nowrap">
                            {formatVndSigned(item.amount)}
                          </td>

                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <span
                              className={`font-mono-tech text-xs font-semibold ${
                                item.status === 'TRAINING'
                                  ? 'text-[#C81E1E]'
                                  : 'text-[#111111]'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>

                          <td className="px-4 py-3 align-top font-mono-tech text-xs text-[#737373] whitespace-nowrap">
                            <div>TT: {formatDateTimeShort(item.paidAt)}</div>
                            <div className="text-[11px]">Tạo: {formatDateTimeShort(item.createdAt)}</div>
                          </td>

                          <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                            {safeDriveUrl ? (
                              <a
                                href={safeDriveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
                              >
                                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                                <span>Mở Drive</span>
                                <ExternalLink className="w-3 h-3 text-[#737373] shrink-0" />
                              </a>
                            ) : (
                              <span className="text-xs text-[#737373]">Chưa tạo thư mục</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* BLOCK 4: Recent GPU T4 Sessions Log */}
        <section aria-label="Nhật ký phiên chạy GPU T4" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="type-card-title text-[#111111]">
                Nhật ký phiên chạy GPU T4
              </h2>
              <p className="text-xs text-[#737373] mt-0.5">
                Tối đa 20 phiên gần nhất ghi nhận thời gian bật máy, thời gian render thực tế và chi
                phí ước tính.
              </p>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={gpuQuery}
                onChange={(e) => setGpuQuery(e.target.value)}
                placeholder="Lọc theo khách hàng, thời gian..."
                aria-label="Lọc nhật ký phiên GPU"
                className="h-9 w-full sm:w-64 bg-[#F5F5F5] focus:bg-white border border-[#E5E5E5] focus:border-[#111111] pl-8 pr-3 text-xs text-[#111111] outline-none transition-colors"
              />
            </div>
          </div>

          <div className="border border-[#E5E5E5] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5] text-xs font-semibold text-[#737373]">
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleGpuSort('timestamp')}
                      className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap"
                    >
                      <span>Thời gian</span>
                      <SortIcon
                        active={gpuSortField === 'timestamp'}
                        direction={gpuSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleGpuSort('uptimeSec')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Tổng bật (s)</span>
                      <SortIcon
                        active={gpuSortField === 'uptimeSec'}
                        direction={gpuSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Render (s)</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Chờ tắt (s)</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleGpuSort('requests')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Số lượt</span>
                      <SortIcon
                        active={gpuSortField === 'requests'}
                        direction={gpuSortDirection}
                      />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Khách hàng</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleGpuSort('estCostUsd')}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#111111] cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <span>Chi phí ước tính ($)</span>
                      <SortIcon
                        active={gpuSortField === 'estCostUsd'}
                        direction={gpuSortDirection}
                      />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-[#E5E5E5]">
                {isInitialLoading ? (
                  <TableSkeletonRows cols={7} />
                ) : visibleGpuSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#737373]">
                      {errors.sheet
                        ? `Không thể tải nhật ký GPU: ${errors.sheet}`
                        : 'Chưa có phiên chạy GPU T4 nào trong kỳ này.'}
                    </td>
                  </tr>
                ) : (
                  visibleGpuSessions.map((sessionRow, idx) => (
                    <tr
                      key={`${sessionRow.timestamp}-${idx}`}
                      className="hover:bg-[#F5F5F5]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                        {formatDateTimeShort(sessionRow.timestamp)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                        {formatNumber(sessionRow.uptimeSec)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                        {formatNumber(sessionRow.renderSec)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tech text-xs text-[#737373] whitespace-nowrap">
                        {formatNumber(sessionRow.idleSec)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tech text-xs text-[#111111] whitespace-nowrap">
                        {formatNumber(sessionRow.requests)}
                      </td>
                      <td className="px-4 py-2.5 font-mono-tech text-xs text-[#737373] max-w-[300px] truncate">
                        {formatGpuClients(sessionRow.clients) || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tech text-xs font-semibold text-[#111111] whitespace-nowrap">
                        {formatUsd(sessionRow.estCostUsd, 4)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

export default AdminPage;

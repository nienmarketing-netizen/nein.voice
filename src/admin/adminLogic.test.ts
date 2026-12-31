import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FAIR_USE_WARNING_MINUTES_THRESHOLD,
  filterAndSortClients,
  filterAndSortGpuSessions,
  isAdminSession,
  mergeClientsWithR2AndSheet,
} from './adminLogic.js';
import { AdminR2Overview, AdminSheetOverview } from './types.js';

test('mergeClientsWithR2AndSheet performs case-insensitive Outer Join and enriches 0-usage R2 clients from sheet.orders', () => {
  const sheet: AdminSheetOverview = {
    month: '2026-12',
    availableMonths: ['2026-12'],
    generatedAt: '2026-12-29T10:00:00Z',
    config: { fairUseMinutesLimit: 300, modalFreeCreditUsd: 30, usdToVndRate: 25500 },
    ordersSummary: {
      totalLeads: 10,
      paidOrders: 3,
      deliveredOrders: 2,
      conversionRatePct: 30,
      allTimeRevenueVnd: 3_000_000,
      monthlyRevenueVnd: 1_368_000,
      actionQueueCount: 0,
    },
    usageSummary: { requests: 120, chars: 50_000, audioMinutes: 255, fairUseWarningsCount: 1 },
    gpuSummary: {
      sessions: 5,
      uptimeSec: 1200,
      uptimeMinutes: 20,
      renderSec: 900,
      idleSec: 300,
      audioSec: 1500,
      requests: 120,
      efficiencyPct: 75,
      estCostUsd: 0.2,
      estCostVnd: 5100,
      monthlyFreeCreditUsd: 30,
      remainingCreditUsd: 29.8,
      creditUsedPct: 0.7,
    },
    pnl: {
      monthlyRevenueVnd: 1_368_000,
      monthlyGpuCostVnd: 5100,
      monthlyGrossProfitVnd: 1_362_900,
    },
    actionQueue: [],
    orders: [
      {
        orderCode: 'VC100001',
        clientId: '  VC100001_IDLE_USER  ',
        fullName: 'Trần Khánh Linh',
        email: 'linh@example.com',
        status: 'DELIVERED',
      },
    ],
    clientUsage: [
      {
        clientId: 'vc100002_heavy_user',
        orderCode: 'VC100002',
        email: 'heavy@example.com',
        fullName: 'Lê Hoàng Nam',
        requests: 120,
        chars: 50_000,
        audioMinutes: 255,
        fairUsePct: 85.0,
        fairUseWarning: true,
      },
      {
        clientId: 'vc100003_legacy_215_user',
        orderCode: 'VC100003',
        email: 'legacy215@example.com',
        fullName: 'Nguyễn Minh Quân',
        requests: 95,
        chars: 40_000,
        audioMinutes: 215,
        fairUsePct: 71.7,
        fairUseWarning: true, // Legacy 200p flag from GAS must not override >= 240p threshold
      },
      {
        clientId: 'vc100004_exact_240_user',
        orderCode: 'VC100004',
        email: 'exact240@example.com',
        fullName: 'Phạm Gia Bảo',
        requests: 110,
        chars: 46_000,
        audioMinutes: 240,
        fairUsePct: 80.0,
        fairUseWarning: false, // Even if sheet sent false, >= 240p must trigger warning
      },
    ],
    recentGpuSessions: [],
  };

  const r2: AdminR2Overview = {
    bucket: 'nein-voice-clients',
    scannedAt: '2026-12-29T10:00:00Z',
    clientCount: 2,
    storage: {
      totalObjects: 12,
      totalMB: 500,
      totalGB: 0.5,
      freeTierGB: 10,
      usedPctOfFreeTier: 5,
      remainingFreeGB: 9.5,
      estMonthlyStorageCostUsd: 0,
      otherObjects: 0,
      otherMB: 0,
    },
    clients: [
      {
        clientId: 'vc100001_idle_user',
        fileCount: 8,
        sizeMB: 350.5,
        ready: true,
        lastModified: '2026-11-10T10:00:00Z',
      },
      {
        clientId: 'VC100002_HEAVY_USER',
        fileCount: 2,
        sizeMB: 80.2,
        ready: false,
        lastModified: '2026-12-29T09:00:00Z',
      },
    ],
    cloudflareAnalytics: { enabled: false },
    gpuConfig: {
      type: 'T4',
      ratePerHourUsd: 0.59,
      scaledownWindowSec: 60,
      monthlyFreeCreditUsd: 30,
    },
  };

  assert.equal(FAIR_USE_WARNING_MINUTES_THRESHOLD, 240);
  const merged = mergeClientsWithR2AndSheet(sheet, r2);
  assert.equal(merged.length, 4);

  const idleClient = merged.find((c) => c.key === 'vc100001_idle_user');
  assert.ok(idleClient);
  assert.equal(idleClient.fullName, 'Trần Khánh Linh');
  assert.equal(idleClient.email, 'linh@example.com');
  assert.equal(idleClient.orderCode, 'VC100001');
  assert.equal(idleClient.orderStatus, 'DELIVERED');
  assert.equal(idleClient.r2Status, 'ready');
  assert.equal(idleClient.requests, 0);
  assert.equal(idleClient.audioMinutes, 0);
  assert.equal(idleClient.fairUseWarning, false);

  const heavyClient = merged.find((c) => c.key === 'vc100002_heavy_user');
  assert.ok(heavyClient);
  assert.equal(heavyClient.r2Status, 'missing');
  assert.equal(heavyClient.fairUseWarning, true);
  assert.equal(heavyClient.sizeMB, 80.2);

  const legacy215Client = merged.find((c) => c.key === 'vc100003_legacy_215_user');
  assert.ok(legacy215Client);
  assert.equal(legacy215Client.fairUseWarning, false);

  const exact240Client = merged.find((c) => c.key === 'vc100004_exact_240_user');
  assert.ok(exact240Client);
  assert.equal(exact240Client.fairUseWarning, true);

  const onlyWarn = filterAndSortClients(merged, {
    query: '',
    filter: 'fair_use_warning',
    sortField: 'audioMinutes',
    sortDirection: 'desc',
  });
  assert.equal(onlyWarn.length, 2);
  assert.equal(onlyWarn[0].key, 'vc100002_heavy_user');
  assert.equal(onlyWarn[1].key, 'vc100004_exact_240_user');

  const searchIdle = filterAndSortClients(merged, {
    query: 'khanh linh',
    filter: 'all',
    sortField: 'sizeMB',
    sortDirection: 'desc',
  });
  assert.equal(searchIdle.length, 1);
  assert.equal(searchIdle[0].key, 'vc100001_idle_user');
});

test('isAdminSession and filterAndSortGpuSessions behave accurately', () => {
  assert.equal(isAdminSession(null), false);
  assert.equal(isAdminSession({ isAdmin: false, email: 'user@example.com' }), false);
  assert.equal(isAdminSession({ isAdmin: true, email: 'staff@nein.vn' }), true);
  assert.equal(isAdminSession({ isAdmin: false, email: 'NIEN.MARKETING@GMAIL.COM' }), true);

  const sorted = filterAndSortGpuSessions(
    [
      {
        timestamp: '2026-12-28T10:00:00Z',
        gpuType: 'T4',
        uptimeSec: 120,
        renderSec: 90,
        idleSec: 30,
        audioSec: 140,
        requests: 4,
        clients: 'vc_a',
        estCostUsd: 0.02,
        scaledownWindow: 60,
      },
      {
        timestamp: '2026-12-29T10:00:00Z',
        gpuType: 'T4',
        uptimeSec: 400,
        renderSec: 340,
        idleSec: 60,
        audioSec: 500,
        requests: 16,
        clients: ['vc_b', 'vc_c'],
        estCostUsd: 0.07,
        scaledownWindow: 60,
      },
    ],
    {
      query: 'vc_b',
      sortField: 'uptimeSec',
      sortDirection: 'desc',
    }
  );
  assert.equal(sorted.length, 1);
  assert.equal(sorted[0].uptimeSec, 400);
});

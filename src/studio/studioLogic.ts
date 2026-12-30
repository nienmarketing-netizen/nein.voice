import {
  FairUseQuota,
  PronunciationRule,
  StudioOrderStatus,
  StudioPackageTier,
  VoiceStyleOption,
} from './types';

export const STUDIO_SESSION_STORAGE_KEY = 'nein_voice_studio_session_v1';
export const FAIR_USE_LIMIT_MINUTES = 300;
export const FAIR_USE_WARN_THRESHOLD_MINUTES = 240;

export const ALLOWED_STUDIO_STATUSES: ReadonlySet<StudioOrderStatus> = new Set([
  'PAID',
  'UPLOADED',
  'TRAINING',
  'DELIVERED',
]);

export const VOICE_STYLE_OPTIONS: VoiceStyleOption[] = [
  {
    id: 'default',
    shortLabel: 'Chuẩn',
    label: 'Giọng chuẩn (Mặc định)',
    description: 'Tự nhiên, rõ chữ, cân bằng cho video chia sẻ và đào tạo.',
    requiresFullPackage: false,
  },
  {
    id: 'storytelling',
    shortLabel: 'Kể chuyện',
    label: 'Kể chuyện trầm ấm',
    description: 'Nhịp chậm rãi, giàu cảm xúc cho podcast và nội dung tâm sự.',
    requiresFullPackage: true,
  },
  {
    id: 'sales_energetic',
    shortLabel: 'Bán hàng',
    label: 'Bán hàng năng lượng',
    description: 'Nhấn nhá dứt khoát, thu hút giữ chân người xem 3 giây đầu.',
    requiresFullPackage: true,
  },
];

export const DEFAULT_PRONUNCIATION_RULES: PronunciationRule[] = [
  { id: 'rule-nein', source: 'nein. Voice', spoken: 'nên voi' },
  { id: 'rule-capcut', source: 'CapCut', spoken: 'cáp cắt' },
  { id: 'rule-ai', source: 'AI', spoken: 'ây ai' },
];

export const SAMPLE_STUDIO_SCRIPT = [
  'Chào bạn, toàn bộ giọng nói trong video này được tạo từ văn bản tại phòng thu nein. Voice.',
  'Tại TP. HCM, nhiều chuyên gia và TS. đầu ngành đang dùng giọng chính chủ để quay 30 video mỗi tháng mà không cần ngồi trước micro.',
  'Chi phí sở hữu trọn đời chỉ 1.368.000đ, giữ chuẩn âm lượng -16.5 LUFS và xuất sẵn phụ đề CapCut trong 2 phút.',
  'Bạn có muốn thử sửa trực tiếp một câu bất kỳ và bấm tạo lại ngay bây giờ không?',
].join('\n');

const PROTECTED_BRAND_PHRASES: RegExp[] = [
  /(?<![\p{L}\p{N}_])nein\.\s+voice(?![\p{L}\p{N}_])/giu,
];

const PROTECTED_ABBREVIATIONS = [
  'TP.',
  'PGS.',
  'ThS.',
  'TS.',
  'GS.',
  'BS.',
  'KS.',
  'CN.',
  'Mr.',
  'Mrs.',
  'Ms.',
  'Dr.',
  'St.',
  'VD.',
  'v.v.',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeStudioStatus(raw: string): StudioOrderStatus {
  const upper = String(raw || '').trim().toUpperCase();
  if (
    upper === 'PAID' ||
    upper === 'UPLOADED' ||
    upper === 'TRAINING' ||
    upper === 'DELIVERED' ||
    upper === 'PENDING'
  ) {
    return upper;
  }
  return 'PENDING';
}

export function isStudioStatusAllowed(raw: string): boolean {
  const normalized = normalizeStudioStatus(raw);
  return ALLOWED_STUDIO_STATUSES.has(normalized);
}

export function inferPackageTier(packageName: string, amount?: number): StudioPackageTier {
  const normalized = String(packageName || '').toLowerCase();
  if (
    normalized.includes('trọn gói') ||
    normalized.includes('tron goi') ||
    normalized.includes('1.368') ||
    (typeof amount === 'number' && amount >= 1_000_000)
  ) {
    return 'TRON_GOI';
  }
  return 'CO_BAN';
}

/**
 * Tách kịch bản tiếng Việt thành danh sách câu hợp lý theo dấu ., ?, !, … và xuống dòng.
 * Bảo toàn số thập phân/tiền tệ (1.368.000, 16.5), URL và các từ viết tắt phổ biến (TP., TS., ThS.).
 */
export function splitVietnameseScript(rawText: string): string[] {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const results: string[] = [];

  for (const paragraph of paragraphs) {
    const tokens: string[] = [];
    const protect = (match: string): string => {
      const placeholder = `@@NEINTOK${tokens.length}@@`;
      tokens.push(match);
      return placeholder;
    };

    let masked = paragraph;

    // 1. Protect URLs (http/https, www, and domain.tld/path)
    masked = masked.replace(
      /(?:https?:\/\/[^\s]+|www\.[^\s]+|\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\.[a-z]{2,}(?:\/[^\s]*)?)/gi,
      (match) => {
        // Keep trailing sentence punctuation outside URL protection when present
        const trailingMatch = match.match(/([.!?…]+)$/);
        if (trailingMatch) {
          const core = match.slice(0, -trailingMatch[1].length);
          return `${protect(core)}${trailingMatch[1]}`;
        }
        return protect(match);
      }
    );

    // 2. Protect brand phrases containing internal periods (e.g. "nein. Voice")
    for (const phrasePattern of PROTECTED_BRAND_PHRASES) {
      masked = masked.replace(phrasePattern, (match) => protect(match));
    }

    // 3. Protect decimal and thousand-separated numbers (e.g. 1.368.000, 16.5, 3.14)
    masked = masked.replace(/\d+(?:\.\d+)+/g, (match) => protect(match));

    // 4. Protect known abbreviations (TP., TS., ThS., PGS., ...)
    const abbrPattern = PROTECTED_ABBREVIATIONS.map((abbr) => escapeRegExp(abbr)).join('|');
    const abbrRegex = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${abbrPattern})`, 'giu');
    masked = masked.replace(abbrRegex, (match) => protect(match));

    // 5. Protect multi-dot ellipsis so it acts as a single terminator rather than multiple dots
    masked = masked.replace(/\.{3,}/g, '…');

    // 5. Split after sentence-ending punctuation + optional closing quotes/brackets + whitespace
    const parts = masked
      .split(/(?<=[.!?…][”"'»)\]]*)\s+/u)
      .map((part) => part.trim())
      .filter(Boolean);

    for (const part of parts) {
      let restored = part;
      // Restore nested placeholders if any
      for (let i = tokens.length - 1; i >= 0; i--) {
        restored = restored.split(`@@NEINTOK${i}@@`).join(tokens[i]);
      }
      const cleaned = restored.replace(/\s+/g, ' ').trim();
      if (cleaned) {
        results.push(cleaned);
      }
    }
  }

  return results;
}

/**
 * Thay thế cụm từ theo từ điển phát âm ngành (không phân biệt hoa thường, tôn trọng ranh giới từ Unicode).
 */
export function applyPronunciationDictionary(
  text: string,
  rules: PronunciationRule[]
): string {
  const input = String(text || '');
  if (!input || !Array.isArray(rules) || rules.length === 0) {
    return input;
  }

  const validRules = rules
    .map((rule) => ({
      source: String(rule.source || '').trim(),
      spoken: String(rule.spoken || '').trim(),
    }))
    .filter((rule) => rule.source.length > 0 && rule.spoken.length > 0)
    .sort((a, b) => b.source.length - a.source.length);

  let output = input;
  for (const rule of validRules) {
    const escaped = escapeRegExp(rule.source);
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`,
      'giu'
    );
    output = output.replace(pattern, () => rule.spoken);
  }

  return output;
}

/**
 * Ước tính thời lượng nói tiếng Việt (giây) theo chuẩn ~145 từ/phút chia cho speed.
 */
export function estimateDurationSeconds(text: string, speed = 1): number {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;

  const words = cleaned
    .split(/\s+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);

  if (words.length === 0) return 0;

  const safeSpeed = Math.min(2.0, Math.max(0.5, Number.isFinite(speed) ? speed : 1));
  const rawSeconds = ((words.length / 145) * 60) / safeSpeed;
  const clamped = Math.max(0.6, rawSeconds);
  return Math.round(clamped * 100) / 100;
}

export function formatSrtTimestamp(totalMs: number): string {
  const safeMs = Math.max(0, Math.round(Number.isFinite(totalMs) ? totalMs : 0));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const milliseconds = safeMs % 1000;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const mmm = String(milliseconds).padStart(3, '0');
  return `${hh}:${mm}:${ss},${mmm}`;
}

/**
 * Xuất nội dung phụ đề .SRT chuẩn HH:MM:SS,mmm --> HH:MM:SS,mmm
 * cộng dồn chính xác thời lượng từng câu và khoảng nghỉ pauseMs.
 */
export function buildSrtContent(
  sentences: Array<{ text: string; durationSec: number }>,
  pauseMs: number
): string {
  if (!Array.isArray(sentences) || sentences.length === 0) {
    return '';
  }

  const safePauseMs = Math.max(0, Math.round(Number.isFinite(pauseMs) ? pauseMs : 0));
  const blocks: string[] = [];
  let cursorMs = 0;
  let index = 1;

  for (const item of sentences) {
    const cleanText = String(item.text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) continue;

    const durationMs = Math.max(
      200,
      Math.round((Number.isFinite(item.durationSec) ? item.durationSec : 0) * 1000)
    );
    const startMs = cursorMs;
    const endMs = startMs + durationMs;

    blocks.push(
      `${index}\n${formatSrtTimestamp(startMs)} --> ${formatSrtTimestamp(endMs)}\n${cleanText}`
    );

    cursorMs = endMs + safePauseMs;
    index += 1;
  }

  return blocks.join('\n\n');
}

/**
 * Đánh giá trạng thái Fair Use (mặc định 300 phút/tháng, cảnh báo từ 240 phút).
 */
export function evaluateFairUseStatus(
  usedMinutes: number,
  limitMinutes = FAIR_USE_LIMIT_MINUTES,
  warnThresholdMinutes = FAIR_USE_WARN_THRESHOLD_MINUTES
): FairUseQuota {
  const safeLimit = Math.max(1, Number.isFinite(limitMinutes) ? limitMinutes : FAIR_USE_LIMIT_MINUTES);
  const safeWarn = Math.min(
    safeLimit,
    Math.max(0, Number.isFinite(warnThresholdMinutes) ? warnThresholdMinutes : Math.round(safeLimit * 0.8))
  );
  const safeUsed = Math.max(0, Number.isFinite(usedMinutes) ? usedMinutes : 0);
  const remainingMinutes = Math.max(0, Math.round((safeLimit - safeUsed) * 10) / 10);
  const percent = Math.min(100, Math.round((safeUsed / safeLimit) * 1000) / 10);

  let level: FairUseQuota['level'] = 'normal';
  if (safeUsed >= safeLimit) {
    level = 'exceeded';
  } else if (safeUsed >= safeWarn) {
    level = 'warning';
  }

  return {
    usedMinutes: Math.round(safeUsed * 10) / 10,
    limitMinutes: safeLimit,
    warnThresholdMinutes: safeWarn,
    remainingMinutes,
    percent,
    level,
  };
}

export function formatDurationBadge(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 60) {
    return `${safe.toFixed(1)}s`;
  }
  const mins = Math.floor(safe / 60);
  const rem = Math.round(safe % 60);
  return `${mins}p ${String(rem).padStart(2, '0')}s`;
}

export function formatMinutesVi(minutes: number): string {
  const safe = Math.max(0, Number.isFinite(minutes) ? minutes : 0);
  return safe.toFixed(1).replace('.', ',');
}

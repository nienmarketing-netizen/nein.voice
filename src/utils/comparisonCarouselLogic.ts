import { PACKAGES } from '../config';
import { formatVnd } from './voiceLabLogic';

export type ComparisonSlideId =
  | 'annual-cost'
  | 'voice-data'
  | 'vietnamese-tones'
  | 'sentence-refine'
  | 'capcut-export';

export interface CompetitorCardData {
  title: string;
  summary: string;
  statusLabel: string;
  meterLabel: string;
  meterPct: number;
  tone: 'low' | 'medium' | 'warning';
  meterPosition?: 'inline' | 'below';
}

export interface ComparisonSlide {
  id: ComparisonSlideId;
  number: string;
  tabLabel: string;
  freeTool: CompetitorCardData;
  elevenLabs: CompetitorCardData;
  spotlightTitle: string;
  spotlightSummary: string;
}

export interface SummaryMetric {
  highlight: string;
  detail: string;
}

export const ELEVENLABS_CREATOR_MONTHLY_USD = 22;
export const ELEVENLABS_CREATOR_ANNUAL_VND = 6_732_000;

export interface AnnualCostComparisonMetrics {
  elevenLabsMonthlyUsd: number;
  elevenLabsAnnualPrice: number;
  elevenLabsAnnualLabel: string;
  neinVoicePrice: number;
  neinVoicePriceLabel: string;
  savingsAmount: number;
  savingsAmountLabel: string;
  neinVoiceBarPct: number;
  savingsPct: number;
  savingsShortText: string;
  savingsBadgeText: string;
  spotlightTitle: string;
}

export function computeAnnualCostComparison(
  neinVoiceTotalPrice: number = PACKAGES.GOI_TRON_GOI.totalPrice,
  elevenLabsAnnualPrice: number = ELEVENLABS_CREATOR_ANNUAL_VND
): AnnualCostComparisonMetrics {
  const safeNeinPrice = Math.max(0, Math.round(neinVoiceTotalPrice));
  const safeCompetitorAnnual = Math.max(1, Math.round(elevenLabsAnnualPrice));
  const savingsAmount = Math.max(0, safeCompetitorAnnual - safeNeinPrice);
  const rawBarPct = Math.round((safeNeinPrice / safeCompetitorAnnual) * 100);
  const neinVoiceBarPct = Math.min(100, Math.max(1, rawBarPct));
  const savingsPct = Math.max(0, 100 - neinVoiceBarPct);

  const neinVoicePriceLabel = formatVnd(safeNeinPrice);
  const elevenLabsAnnualLabel = formatVnd(safeCompetitorAnnual);
  const savingsAmountLabel = formatVnd(savingsAmount);

  return {
    elevenLabsMonthlyUsd: ELEVENLABS_CREATOR_MONTHLY_USD,
    elevenLabsAnnualPrice: safeCompetitorAnnual,
    elevenLabsAnnualLabel,
    neinVoicePrice: safeNeinPrice,
    neinVoicePriceLabel,
    savingsAmount,
    savingsAmountLabel,
    neinVoiceBarPct,
    savingsPct,
    savingsShortText: `Tiết kiệm ${savingsAmountLabel} ngay năm đầu`,
    savingsBadgeText: '0đ phí hàng tháng',
    spotlightTitle: 'TRẢ MỘT LẦN,\nDÙNG TRỌN ĐỜI',
  };
}

export const ANNUAL_COST_COMPARISON: AnnualCostComparisonMetrics =
  computeAnnualCostComparison(PACKAGES.GOI_TRON_GOI.totalPrice);

export const COMPARISON_SLIDES: readonly ComparisonSlide[] = [
  {
    id: 'annual-cost',
    number: '01',
    tabLabel: 'Chi phí 12 tháng',
    freeTool: {
      title: 'App tự làm giá rẻ / Clone 10 giây',
      summary: 'Giới hạn lượt xuất mỗi ngày, bản quyền thương mại không rõ ràng khi chạy kênh.',
      statusLabel: 'Giới hạn & bản quyền',
      meterLabel: 'Khó dùng làm kênh lâu dài',
      meterPct: 20,
      tone: 'low',
    },
    elevenLabs: {
      title: 'Thuê bao ngoại (ElevenLabs)',
      summary: `Gói Creator ${ANNUAL_COST_COMPARISON.elevenLabsMonthlyUsd}$/tháng (~${ANNUAL_COST_COMPARISON.elevenLabsAnnualLabel}/năm) — ngưng gia hạn là mất quyền sử dụng.`,
      statusLabel: 'Chi phí định kỳ cao',
      meterLabel: `${ANNUAL_COST_COMPARISON.elevenLabsAnnualLabel} / năm`,
      meterPct: 100,
      tone: 'warning',
    },
    spotlightTitle: ANNUAL_COST_COMPARISON.spotlightTitle,
    spotlightSummary:
      'Không khóa theo gói thuê bao hàng tháng, không lo phát sinh phí USD khi đội ngũ mở rộng sản lượng video.',
  },
  {
    id: 'voice-data',
    number: '02',
    tabLabel: 'Dữ liệu học giọng',
    freeTool: {
      title: 'App tự làm giá rẻ / Clone 10 giây',
      summary:
        'Chỉ quét 10–30 giây từ file thu thô nên dễ dính tiếng vang phòng, bị mỏng hơi thở và hụt chất giọng ở bài dài.',
      statusLabel: 'Xử lý âm & độ sâu mẫu: Thấp',
      meterLabel: '10–30s thu thô',
      meterPct: 8,
      tone: 'low',
    },
    elevenLabs: {
      title: 'Thuê bao ngoại (ElevenLabs)',
      summary: 'Học mẫu 1–5 phút, thiên về âm vị tiếng Anh nên câu dài dễ đổi chất giọng.',
      statusLabel: 'Độ sâu mẫu giọng: Trung bình',
      meterLabel: '1–5 phút',
      meterPct: 30,
      tone: 'medium',
    },
    spotlightTitle: 'HỌC SÂU TỪ 12–15 PHÚT GIỌNG THẬT CHUẨN 6 THANH',
    spotlightSummary:
      'Đội ngũ kỹ thuật lọc vang, xử lý âm thanh chuẩn phòng thu trước khi huấn luyện mô hình giọng riêng biệt từ toàn bộ dải âm và nhịp hơi thở của bạn.',
  },
  {
    id: 'vietnamese-tones',
    number: '03',
    tabLabel: '6 thanh điệu Việt',
    freeTool: {
      title: 'App tự làm giá rẻ / Clone 10 giây',
      summary:
        'Đọc đều đều, dễ mỏng hơi thở ở đoạn dài và hay đọc sai số tiền, ngày tháng, tên riêng tiếng Việt.',
      statusLabel: 'Chuẩn thanh điệu & ngữ cảnh Việt: Kém',
      meterLabel: '2 / 6 thanh ổn định',
      meterPct: 28,
      tone: 'low',
      meterPosition: 'below',
    },
    elevenLabs: {
      title: 'Thuê bao ngoại (ElevenLabs)',
      summary: 'Nghe khá mượt ở câu ngắn, nhưng khẩu ngữ và từ lóng Việt đôi lúc bị lơ lớ.',
      statusLabel: 'Chuẩn thanh điệu Việt và ngữ cảnh Việt: Khá',
      meterLabel: '4.5 / 6 thanh tự nhiên',
      meterPct: 68,
      tone: 'medium',
      meterPosition: 'below',
    },
    spotlightTitle: 'TRỌN VẸN 6 THANH ĐIỆU & KHẨU NGỮ TIẾNG VIỆT',
    spotlightSummary:
      'Đội ngũ kỹ thuật lọc vang, chuẩn hóa cách đọc số tiền, ngày tháng, tên riêng cùng 6 thanh điệu và thuật ngữ ngành bạn hay dùng.',
  },
  {
    id: 'sentence-refine',
    number: '04',
    tabLabel: 'Tinh chỉnh từng câu',
    freeTool: {
      title: 'App tự làm giá rẻ / Clone 10 giây',
      summary: 'Đọc sai một chữ phải xuất lại toàn bộ đoạn hoặc tự cắt ghép thủ công.',
      statusLabel: 'Kiểm soát ngắt nghỉ: Không có',
      meterLabel: 'Xuất lại 100% bài',
      meterPct: 12,
      tone: 'low',
    },
    elevenLabs: {
      title: 'Thuê bao ngoại (ElevenLabs)',
      summary: 'Mỗi lần bấm thử lại để đổi sắc thái đều bị trừ thêm hạn mức ký tự tháng.',
      statusLabel: 'Hao hụt hạn mức khi thử lại',
      meterLabel: 'Tốn thêm ký tự',
      meterPct: 48,
      tone: 'warning',
    },
    spotlightTitle: 'BẤM ĐỌC LẠI RIÊNG TỪNG CÂU CHỈ TRONG 5 GIÂY',
    spotlightSummary:
      'Tự động ngắt nhịp theo dấu câu tiếng Việt — chưa ưng sắc thái câu nào chỉ cần bấm tạo lại đúng câu đó.',
  },
  {
    id: 'capcut-export',
    number: '05',
    tabLabel: 'Xuất file CapCut',
    freeTool: {
      title: 'App tự làm giá rẻ / Clone 10 giây',
      summary: 'Chỉ tải về file .MP3 nén thấp, âm lượng lúc to lúc nhỏ, không có phụ đề.',
      statusLabel: 'Định dạng hậu kỳ: Hạn chế',
      meterLabel: 'Chỉ .MP3 cơ bản',
      meterPct: 22,
      tone: 'low',
    },
    elevenLabs: {
      title: 'Thuê bao ngoại (ElevenLabs)',
      summary: 'Chỉ xuất tệp âm thanh rời, dựng video vẫn phải qua công cụ khác tạo phụ đề.',
      statusLabel: 'Thiếu phụ đề & chuẩn âm lượng',
      meterLabel: 'Cần thêm 2 bước dựng',
      meterPct: 52,
      tone: 'medium',
    },
    spotlightTitle: 'TRỌN BỘ .WAV + .MP3 + .SRT KÉO THẲNG VÀO CAPCUT',
    spotlightSummary:
      'Xuất đồng thời âm thanh chuẩn phát sóng -16 LUFS và tệp phụ đề khớp mili-giây cho TikTok, Reels, YouTube.',
  },
];

export const COMPARISON_SUMMARY_METRICS: readonly SummaryMetric[] = [
  { highlight: '12–15 phút', detail: 'Học trọn 6 thanh điệu' },
  { highlight: '5 giây / câu', detail: 'Đọc lại riêng từng câu' },
  { highlight: '.WAV + .SRT', detail: 'Chuẩn -16 LUFS CapCut' },
  { highlight: '0đ / tháng', detail: 'Trả 1 lần dùng trọn đời' },
];

export const SWIPE_THRESHOLD_PX = 40;

export function clampSlideIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  const rounded = Math.trunc(index);
  if (rounded < 0) return 0;
  if (rounded >= total) return total - 1;
  return rounded;
}

export function getNextSlideIndex(currentIndex: number, total: number): number {
  if (total <= 0) return 0;
  const normalized = ((Math.trunc(currentIndex) % total) + total) % total;
  return (normalized + 1) % total;
}

export function getPrevSlideIndex(currentIndex: number, total: number): number {
  if (total <= 0) return 0;
  const normalized = ((Math.trunc(currentIndex) % total) + total) % total;
  return (normalized - 1 + total) % total;
}

export function formatSlideCounter(currentIndex: number, total: number): string {
  const safeTotal = Math.max(1, Math.trunc(total));
  const safeIndex = clampSlideIndex(currentIndex, safeTotal) + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(safeIndex)} / ${pad(safeTotal)}`;
}

export type SwipeDirection = 'next' | 'prev' | null;

/**
 * Resolves a horizontal touch swipe gesture while ignoring vertical scrolling
 * or tiny taps below the threshold.
 */
export function resolveSwipeDirection(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  thresholdPx: number = SWIPE_THRESHOLD_PX
): SwipeDirection {
  const deltaX = endX - startX;
  const deltaY = endY - startY;

  if (Math.abs(deltaX) < thresholdPx) {
    return null;
  }

  // Ignore diagonal/vertical scrolls so normal page scrolling stays smooth
  if (Math.abs(deltaY) >= Math.abs(deltaX)) {
    return null;
  }

  // Swiping left (endX < startX) advances to the next slide
  return deltaX < 0 ? 'next' : 'prev';
}

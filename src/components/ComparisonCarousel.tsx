import { KeyboardEvent, TouchEvent, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Captions,
  Check,
  FileAudio,
  Minus,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { PACKAGES, VIETNAMESE_TONES_SAMPLE_AUDIO_URL } from '../config';
import {
  COMPARISON_SLIDES,
  COMPARISON_SUMMARY_METRICS,
  ComparisonSlide,
  CompetitorCardData,
  computeAnnualCostComparison,
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
  resolveSwipeDirection,
} from '../utils/comparisonCarouselLogic';

interface ComparisonCarouselProps {
  onScrollToPricing: () => void;
}

const VIETNAMESE_TONES = [
  { name: 'Ngang', example: 'ba' },
  { name: 'Huyền', example: 'bà' },
  { name: 'Sắc', example: 'bá' },
  { name: 'Hỏi', example: 'bả' },
  { name: 'Ngã', example: 'bã' },
  { name: 'Nặng', example: 'bạ' },
] as const;

const COLLOQUIAL_TAGS = ['nha', 'nè', 'nhé', 'nghen', 'hông', 'ha'] as const;

const RETAKE_VARIANTS = [
  'Chỉ cần gõ kịch bản, giữ trọn chất giọng và nhịp thở của bạn.',
  'Chỉ cần gõ kịch bản — giữ trọn chất giọng ấm và nhịp lấy hơi của bạn.',
  'Chỉ cần gõ kịch bản, nhấn chậm đầy thuyết phục đúng phong cách của bạn.',
] as const;

const CAPCUT_FILES = [
  { ext: '.WAV', spec: '48kHz', note: 'Âm thanh gốc phòng thu', kind: 'audio' as const },
  { ext: '.MP3', spec: 'Chuẩn nén', note: 'Nhẹ, đăng nhanh đa kênh', kind: 'audio' as const },
  { ext: '.SRT', spec: 'Phụ đề', note: 'Khớp từng mili-giây', kind: 'caption' as const },
] as const;

const LUFS_SEGMENTS = [
  { level: -36, active: true, target: false },
  { level: -32, active: true, target: false },
  { level: -28, active: true, target: false },
  { level: -24, active: true, target: false },
  { level: -20, active: true, target: false },
  { level: -18, active: true, target: false },
  { level: -16, active: true, target: true },
  { level: -14, active: false, target: false },
  { level: -10, active: false, target: false },
  { level: -6, active: false, target: false },
  { level: -3, active: false, target: false },
  { level: 0, active: false, target: false },
] as const;

function CompetitorCard({
  data,
  variant,
}: {
  data: CompetitorCardData;
  variant: 'free' | 'elevenlabs';
}) {
  const isWarning = data.tone === 'warning';
  const barColorClass =
    variant === 'free'
      ? 'bg-[#A3A3A3]'
      : isWarning
        ? 'bg-[#C81E1E]'
        : 'bg-[#525252]';

  return (
    <div className="flex-1 bg-[#F5F5F5] border border-[#E5E5E5] p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4">
      <div>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`w-7 h-7 flex items-center justify-center shrink-0 border ${
              variant === 'free'
                ? 'bg-white border-[#E5E5E5] text-[#737373]'
                : isWarning
                  ? 'bg-white border-[#C81E1E]/40 text-[#C81E1E]'
                  : 'bg-white border-[#D4D4D4] text-[#404040]'
            }`}
          >
            {variant === 'free' ? (
              <X className="w-4 h-4" />
            ) : isWarning ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <Minus className="w-4 h-4" />
            )}
          </span>
          <h3 className="text-base font-bold text-[#111111] leading-snug">
            {data.title}
          </h3>
        </div>
        <p className="mt-3 text-sm text-[#737373] leading-relaxed">{data.summary}</p>
      </div>

      <div className="pt-3 border-t border-[#E5E5E5]">
        {data.meterPosition === 'below' ? (
          <>
            <div className="text-xs text-left text-[#737373]">{data.statusLabel}</div>
            <div
              className="mt-2 h-1.5 w-full bg-[#E5E5E5] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full ${barColorClass} transition-[width] duration-300`}
                style={{ width: `${data.meterPct}%` }}
              />
            </div>
            <div
              className={`mt-1.5 text-right font-mono-tech text-xs font-semibold ${
                isWarning ? 'text-[#C81E1E]' : 'text-[#404040]'
              }`}
            >
              {data.meterLabel}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#737373]">{data.statusLabel}</span>
              <span
                className={`font-mono-tech font-semibold whitespace-nowrap ${
                  isWarning ? 'text-[#C81E1E]' : 'text-[#404040]'
                }`}
              >
                {data.meterLabel}
              </span>
            </div>
            <div
              className="mt-2 h-1.5 w-full bg-[#E5E5E5] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full ${barColorClass} transition-[width] duration-300`}
                style={{ width: `${data.meterPct}%` }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SlideVisualVoiceData() {
  const bars = [
    {
      label: 'Tool miễn phí',
      value: '10–30 giây',
      pct: 8,
      highlight: false,
      barClass: 'bg-white/30',
    },
    {
      label: 'ElevenLabs',
      value: '1–5 phút',
      pct: 30,
      highlight: false,
      barClass: 'bg-white/55',
    },
    {
      label: 'NEIN // VOICE',
      value: '12–15 phút',
      pct: 100,
      highlight: true,
      barClass: 'bg-[#C81E1E]',
      caption: 'Huấn luyện từ giọng thật chuẩn 6 thanh',
    },
  ];

  return (
    <div className="space-y-3.5" aria-label="Biểu đồ so sánh độ sâu dữ liệu mẫu học giọng">
      <div className="font-mono-tech text-xs uppercase tracking-wider text-white/60">
        Độ sâu mẫu dữ liệu huấn luyện giọng
      </div>
      {bars.map((bar) => (
        <div key={bar.label} className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
            <span
              className={
                bar.highlight
                  ? 'font-semibold text-white flex items-center gap-1.5'
                  : 'text-white/70'
              }
            >
              {bar.highlight && (
                <Check className="w-3.5 h-3.5 text-[#C81E1E] shrink-0" aria-hidden="true" />
              )}
              {bar.label}
            </span>
            <span
              className={`font-mono-tech ${
                bar.highlight ? 'text-white font-semibold' : 'text-white/65'
              }`}
            >
              {bar.value}
            </span>
          </div>
          <div className="h-2.5 w-full bg-white/10 overflow-hidden">
            <div
              className={`h-full ${bar.barClass}`}
              style={{ width: `${bar.pct}%` }}
            />
          </div>
          {'caption' in bar && bar.caption && (
            <div className="text-right text-xs text-white/75">
              {bar.caption}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function SlideVisualVietnameseTones() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const audioUrl = VIETNAMESE_TONES_SAMPLE_AUDIO_URL.trim();
  const hasRealAudio = audioUrl.length > 0;

  useEffect(() => {
    const handleOtherActivate = (event: Event) => {
      const customEvent = event as CustomEvent<{ sectionId?: string }>;
      if (customEvent.detail?.sectionId === 'comparison_tones_sample') return;
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
    };

    window.addEventListener('nein-voice-bar-activate', handleOtherActivate);
    return () => {
      window.removeEventListener('nein-voice-bar-activate', handleOtherActivate);
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    window.dispatchEvent(
      new CustomEvent('nein-voice-bar-activate', {
        detail: { sectionId: 'comparison_tones_sample' },
      })
    );

    if (hasRealAudio && audioRef.current) {
      audioRef.current.currentTime = 0;
      const playPromise = audioRef.current.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setIsPlaying(true);
          })
          .catch(() => {
            setIsPlaying(false);
          });
      } else {
        setIsPlaying(true);
      }
      return;
    }

    // Preview animated speaker emitting state until audio file URL is configured
    setIsPlaying(true);
    previewTimerRef.current = window.setTimeout(() => {
      setIsPlaying(false);
      previewTimerRef.current = null;
    }, 12000);
  };

  return (
    <div className="space-y-4" aria-label="Minh họa 6 thanh điệu và khẩu ngữ tiếng Việt">
      <div>
        <div className="font-mono-tech text-xs uppercase tracking-wider text-white/60 mb-2">
          6 thanh điệu tiếng Việt đạt chuẩn
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {VIETNAMESE_TONES.map((tone) => (
            <div
              key={tone.name}
              className="border border-white/15 bg-white/[0.05] px-2.5 py-2 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-tech text-xs text-white/65">{tone.example}</span>
                <Check className="w-3.5 h-3.5 text-[#C81E1E] shrink-0" aria-hidden="true" />
              </div>
              <span className="mt-1 text-xs font-semibold text-white">{tone.name}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono-tech text-xs uppercase tracking-wider text-white/60">
          Khẩu ngữ tự nhiên:
        </span>
        {COLLOQUIAL_TAGS.map((word) => (
          <span
            key={word}
            className="font-mono-tech text-xs text-white border border-[#C81E1E]/80 bg-[#C81E1E]/20 px-2.5 py-0.5"
          >
            “{word}”
          </span>
        ))}
        <span className="font-mono-tech text-xs text-white/60" aria-hidden="true">
          ...
        </span>
      </div>

      <div className="border border-white/15 bg-white/[0.04] px-3.5 py-3 flex items-start gap-3">
        {hasRealAudio && (
          <audio
            ref={audioRef}
            src={audioUrl}
            preload="none"
            onEnded={() => setIsPlaying(false)}
            onError={() => setIsPlaying(false)}
          />
        )}
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-pressed={isPlaying}
          aria-label={
            isPlaying
              ? 'Dừng nghe mẫu đọc 6 thanh điệu và khẩu ngữ'
              : 'Nghe mẫu đọc 6 thanh điệu và khẩu ngữ'
          }
          className={`w-9 h-9 shrink-0 mt-0.5 flex items-center justify-center border transition-all cursor-pointer [-webkit-tap-highlight-color:transparent] ${
            isPlaying
              ? 'border-[#C81E1E] bg-[#C81E1E] text-white ring-2 ring-[#C81E1E]/40'
              : 'border-white/20 bg-white/[0.06] text-[#C81E1E] hover:border-[#C81E1E] hover:bg-[#C81E1E]/15 hover:text-white'
          }`}
        >
          {isPlaying ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-[18px] h-[18px]"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path
                d="M15.54 8.46a5 5 0 0 1 0 7.07"
                className="voice-wave-inner"
              />
              <path
                d="M19.07 4.93a10 10 0 0 1 0 14.14"
                className="voice-wave-outer"
              />
            </svg>
          ) : (
            <Volume2 className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </button>
        <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
          “Nghe kỹ nhịp lấy hơi đoạn này{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            nè
          </span>{' '}
          <span className="font-mono-tech text-xs text-white/60 border border-white/20 px-1.5 py-0.5 mx-0.5">
            ngắt nhẹ
          </span>{' '}
          — hỏi thật{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            ha
          </span>
          , giọng lên xuống đủ dấu sắc, huyền, hỏi, ngã, nặng rõ chữ, mượt như đang ngồi kể chuyện
          vậy, nghe đã tai{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            hông
          </span>
          ? Không hề cứng đơ hay đọc ngang đâu{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            nghen
          </span>{' '}
          — tự nhiên đúng chất giọng thật của mình luôn{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            nha
          </span>
          , thử để ý từng nhịp nghỉ{' '}
          <span className="text-white font-semibold underline decoration-[#C81E1E] underline-offset-4">
            nhé
          </span>
          !”
        </p>
      </div>
    </div>
  );
}

function SlideVisualSentenceRefine() {
  const [takeIndex, setTakeIndex] = useState(0);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleRetake = () => {
    if (isRegenerating) return;
    setIsRegenerating(true);
    timerRef.current = window.setTimeout(() => {
      setTakeIndex((prev) => (prev + 1) % RETAKE_VARIANTS.length);
      setIsRegenerating(false);
    }, 450);
  };

  return (
    <div className="space-y-2.5" aria-label="Mô phỏng giao diện tinh chỉnh riêng từng câu">
      {/* Sentence 01 */}
      <div className="border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex items-center gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="font-mono-tech text-xs text-white/45 shrink-0">01</span>
          <p className="text-xs text-white/65 leading-snug">
            Không còn mất 2 giờ thu đi thu lại.
          </p>
        </div>
      </div>

      {/* Sentence 02 — Highlighted with interactive retake button */}
      <div className="border border-[#C81E1E] bg-[#C81E1E]/15 px-3.5 py-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span className="font-mono-tech text-xs font-bold text-[#F87171] shrink-0">
              02
            </span>
            <p className="text-xs sm:text-sm text-white font-medium leading-snug">
              {RETAKE_VARIANTS[takeIndex]}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleRetake}
            disabled={isRegenerating}
            className="inline-flex items-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] disabled:opacity-75 text-white text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw
              className={`w-3.5 h-3.5 shrink-0 ${isRegenerating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isRegenerating
                ? 'Đang tạo lại câu 02...'
                : 'Đọc lại riêng câu này (5s)'}
            </span>
          </button>
          <span className="font-mono-tech text-xs text-white/75">
            {takeIndex === 0
              ? 'Không xuất lại cả bài'
              : `Bản đọc #${takeIndex + 1} · Đã cập nhật (5s)`}
          </span>
        </div>
      </div>

      {/* Sentence 03 */}
      <div className="border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex items-center gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="font-mono-tech text-xs text-white/45 shrink-0">03</span>
          <p className="text-xs text-white/65 leading-snug">
            Xuất trọn bộ âm thanh kèm phụ đề CapCut.
          </p>
        </div>
      </div>
    </div>
  );
}

function SlideVisualCapCutExport() {
  return (
    <div className="space-y-3.5" aria-label="Minh họa bộ 3 tệp xuất dựng CapCut và chuẩn âm lượng -16 LUFS">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {CAPCUT_FILES.map((file) => (
          <div
            key={file.ext}
            className="border border-white/15 bg-white/[0.05] p-3 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-xs font-bold text-white bg-white/10 px-2 py-0.5">
                {file.ext}
              </span>
              {file.kind === 'audio' ? (
                <FileAudio className="w-4 h-4 text-[#C81E1E] shrink-0" aria-hidden="true" />
              ) : (
                <Captions className="w-4 h-4 text-[#C81E1E] shrink-0" aria-hidden="true" />
              )}
            </div>
            <div>
              <div className="text-xs font-semibold text-white">{file.spec}</div>
              <div className="text-xs text-white/65 mt-0.5">{file.note}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Broadcast loudness connector + meter */}
      <div className="border border-white/15 bg-white/[0.04] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Volume2 className="w-4 h-4 text-[#C81E1E] shrink-0" aria-hidden="true" />
            <span className="font-mono-tech">-16 LUFS · Kéo thẳng vào CapCut</span>
          </div>
          <span className="font-mono-tech text-xs text-white/65">
            Chuẩn TikTok / Reels / YouTube
          </span>
        </div>

        <div className="grid grid-cols-12 gap-1 items-end h-5" aria-hidden="true">
          {LUFS_SEGMENTS.map((seg) => (
            <div
              key={seg.level}
              className={`h-full transition-colors ${
                seg.target
                  ? 'bg-[#C81E1E] ring-1 ring-white'
                  : seg.active
                    ? 'bg-white/75'
                    : 'bg-white/12'
              }`}
            />
          ))}
        </div>
        <div className="mt-1.5 flex items-center justify-between font-mono-tech text-xs text-white/55">
          <span>-36 dB</span>
          <span className="text-white font-semibold">Mục tiêu -16 LUFS</span>
          <span>0 dB</span>
        </div>
      </div>
    </div>
  );
}

function SlideVisualAnnualCost() {
  const cost = computeAnnualCostComparison(PACKAGES.GOI_TRON_GOI.totalPrice);

  return (
    <div className="space-y-4" aria-label="Đối chiếu chi phí 12 tháng">
      <div className="font-mono-tech text-xs uppercase tracking-wider text-white/60">
        Đối chiếu tổng chi phí 12 tháng sử dụng
      </div>

      {/* ElevenLabs */}
      <div className="space-y-1 pb-3.5 border-b border-white/10">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="text-white/80 font-medium">
            ElevenLabs Creator ({cost.elevenLabsMonthlyUsd}$/tháng)
          </span>
          <span className="font-mono-tech text-sm font-bold text-white/90">
            {cost.elevenLabsAnnualLabel} / năm
          </span>
        </div>
        <p className="text-xs text-white/60">
          Lặp lại mỗi năm · Ngưng đóng mất quyền dùng
        </p>
      </div>

      {/* NEIN // VOICE */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="text-white font-semibold">NEIN // VOICE (Trả 1 lần trọn đời)</span>
          <span className="font-mono-tech text-base font-bold text-white">
            {cost.neinVoicePriceLabel}
          </span>
        </div>
        <div>
          <span className="inline-flex items-center gap-1.5 bg-[#C81E1E] text-white font-mono-tech text-xs font-semibold px-2.5 py-1">
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {cost.savingsBadgeText}
          </span>
        </div>
      </div>
    </div>
  );
}

function SlideMiniVisual({ slideId }: { slideId: ComparisonSlide['id'] }) {
  switch (slideId) {
    case 'voice-data':
      return <SlideVisualVoiceData />;
    case 'vietnamese-tones':
      return <SlideVisualVietnameseTones />;
    case 'sentence-refine':
      return <SlideVisualSentenceRefine />;
    case 'capcut-export':
      return <SlideVisualCapCutExport />;
    case 'annual-cost':
      return <SlideVisualAnnualCost />;
  }
}

export function ComparisonCarousel({ onScrollToPricing }: ComparisonCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasInteractedRef = useRef(false);

  const totalSlides = COMPARISON_SLIDES.length;
  const activeSlide = COMPARISON_SLIDES[activeIndex];

  useEffect(() => {
    if (!hasInteractedRef.current) return;
    const activeTab = tabRefs.current[activeIndex];
    if (activeTab && typeof activeTab.scrollIntoView === 'function') {
      activeTab.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [activeIndex]);

  const selectSlide = (index: number) => {
    hasInteractedRef.current = true;
    setActiveIndex(index);
  };

  const goToNext = () => {
    hasInteractedRef.current = true;
    setActiveIndex((prev) => getNextSlideIndex(prev, totalSlides));
  };

  const goToPrev = () => {
    hasInteractedRef.current = true;
    setActiveIndex((prev) => getPrevSlideIndex(prev, totalSlides));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPrev();
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectSlide(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectSlide(totalSlides - 1);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;

    const direction = resolveSwipeDirection(
      start.x,
      start.y,
      touch.clientX,
      touch.clientY
    );
    if (direction === 'next') {
      goToNext();
    } else if (direction === 'prev') {
      goToPrev();
    }
  };

  return (
    <div
      className="mt-8"
      role="region"
      aria-roledescription="carousel"
      aria-label="So sánh tương tác 5 tiêu chí mô hình giọng huấn luyện riêng"
      onKeyDown={handleKeyDown}
    >
      {/* 1. 5-Criteria Navigation Tabs */}
      <div className="lg:hidden mb-1.5 flex items-center justify-end">
        <span className="font-mono-tech text-xs text-[#737373]">
          Vuốt ngang 5 tiêu chí →
        </span>
      </div>
      <div className="relative">
        <div
          role="tablist"
          aria-label="Chọn tiêu chí so sánh"
          className="flex overflow-x-auto snap-x snap-mandatory gap-2 pb-2 pr-8 lg:pr-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {COMPARISON_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`comparison-tab-${slide.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`comparison-panel-${slide.id}`}
                onClick={() => selectSlide(idx)}
                className={`relative snap-start shrink-0 whitespace-nowrap min-h-[44px] px-3.5 py-2.5 border text-left transition-colors duration-150 cursor-pointer flex items-center gap-2 [-webkit-tap-highlight-color:transparent] ${
                  isActive
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-[#F5F5F5] text-[#111111] border-[#E5E5E5] hover:border-[#111111] hover:bg-white'
                }`}
              >
                <span
                  className={`font-mono-tech text-xs font-semibold ${
                    isActive ? 'text-white/75' : 'text-[#737373]'
                  }`}
                >
                  {slide.number}.
                </span>
                <span className="text-xs sm:text-sm font-semibold truncate">
                  {slide.tabLabel}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] bg-[#C81E1E]"
                  />
                )}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none lg:hidden absolute top-0 right-0 bottom-2 w-10 bg-gradient-to-l from-white via-white/85 to-transparent"
        />
      </div>

      {/* 2. Interactive Comparison Slide Frame (12-col Desktop / Stacked Mobile) */}
      <div
        id={`comparison-panel-${activeSlide.id}`}
        role="tabpanel"
        aria-labelledby={`comparison-tab-${activeSlide.id}`}
        tabIndex={0}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="mt-4 sm:mt-5 outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-2"
      >
        <div
          key={activeSlide.id}
          className="comparison-slide-enter grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 lg:gap-6 items-stretch lg:min-h-[472px]"
        >
          {/* Left 5 Cols: 2 Stacked Competitor Comparison Cards */}
          <div className="lg:col-span-5 flex flex-col gap-3 sm:gap-4">
            <CompetitorCard data={activeSlide.freeTool} variant="free" />
            <CompetitorCard data={activeSlide.elevenLabs} variant="elevenlabs" />
          </div>

          {/* Right 7 Cols: Prominent Dark Spotlight Card with 4px #C81E1E Left Border */}
          <div className="lg:col-span-7 bg-[#111111] text-white border border-[#111111] border-l-4 border-l-[#C81E1E] p-5 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="inline-block bg-[#C81E1E] text-white font-mono-tech text-xs font-semibold uppercase tracking-wider px-2.5 py-1">
                NEIN//VOICE · HUẤN LUYỆN GIỌNG RIÊNG
              </div>
              <h3 className="type-subdisplay text-white mt-3.5 whitespace-pre-line">
                {activeSlide.spotlightTitle}
              </h3>
              <p className="mt-2.5 type-body text-[#D4D4D4]">
                {activeSlide.spotlightSummary}
              </p>
            </div>

            <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-white/15">
              <SlideMiniVisual slideId={activeSlide.id} />
            </div>
          </div>
        </div>
      </div>

      {/* Carousel Footer Controls: Counter + Pagination Dots + Prev/Next Arrows */}
      <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#E5E5E5] pt-4">
        <div className="flex items-center gap-3">
          <span
            data-testid="carousel-counter"
            aria-live="polite"
            className="font-mono-tech text-sm font-bold text-[#111111] tracking-wider"
          >
            {formatSlideCounter(activeIndex, totalSlides)}
          </span>
          <span className="hidden sm:inline text-xs text-[#737373]">
            · Dùng phím ← → hoặc vuốt ngang để xem tiếp
          </span>
        </div>

        {/* Pagination Dots */}
        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label="Chấm tiến độ tiêu chí so sánh"
        >
          {COMPARISON_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => selectSlide(idx)}
                aria-label={`Chuyển tới tiêu chí ${slide.number}: ${slide.tabLabel}`}
                aria-current={isActive ? 'step' : undefined}
                className="p-2 flex items-center justify-center cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className={`block h-2 transition-all duration-200 ${
                    isActive
                      ? 'w-7 bg-[#C81E1E]'
                      : 'w-2 bg-[#D4D4D4] hover:bg-[#737373]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Prev / Next Arrow Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Tiêu chí trước"
            className="w-11 h-11 border border-[#111111] bg-white hover:bg-[#111111] hover:text-white text-[#111111] flex items-center justify-center transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goToNext}
            aria-label="Tiêu chí tiếp theo"
            className="w-11 h-11 border border-[#111111] bg-white hover:bg-[#111111] hover:text-white text-[#111111] flex items-center justify-center transition-colors duration-150 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 3. Compact 4-Column Summary Metric Strip + Secondary CTA */}
      <div className="mt-8 bg-[#F5F5F5] border border-[#E5E5E5]">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {COMPARISON_SUMMARY_METRICS.map((item, idx) => (
            <div
              key={item.highlight}
              className={`px-3 sm:px-3.5 py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 text-xs min-w-0 border-[#E5E5E5] ${
                idx % 2 === 0 ? 'border-r' : ''
              } ${idx >= 2 ? 'border-t lg:border-t-0' : ''} ${
                idx < COMPARISON_SUMMARY_METRICS.length - 1 ? 'lg:border-r' : 'lg:border-r-0'
              }`}
            >
              <span className="font-mono-tech font-bold text-[#C81E1E] shrink-0">
                {item.highlight}
              </span>
              <span className="hidden sm:inline text-[#737373] shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="text-[#111111] font-medium leading-snug">
                {item.detail}
              </span>
            </div>
          ))}
        </div>

        <div className="border-t border-[#E5E5E5] px-4 sm:px-5 py-4 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-sm sm:text-base font-bold text-[#111111] leading-snug">
            Sở hữu mô hình giọng chính chủ huấn luyện riêng — duyệt 3 mẫu đọc hài lòng mới nhận bàn giao.
          </p>
          <button
            type="button"
            onClick={onScrollToPricing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#111111] hover:bg-[#262626] text-white text-sm font-semibold uppercase tracking-wide px-6 sm:px-7 py-3.5 sm:py-4 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap shrink-0 [-webkit-tap-highlight-color:transparent]"
          >
            <span>Xem bảng giá &amp; đăng ký</span>
            <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Square,
  Sun,
  Type,
} from 'lucide-react';
import { BRAND_NAME } from '../config';
import { RECORDING_SCRIPT_SECTIONS } from '../data/recordingScript';

interface ProtectedScriptViewerProps {
  orderCode: string;
  customerEmail: string;
  onTriggerProtectionNotice: () => void;
}

const SPEED_LABELS: Record<number, string> = {
  1: 'Chậm',
  2: 'Vừa',
  3: 'Nhanh',
};

const SPEED_PX_PER_SEC: Record<number, number> = {
  1: 24,
  2: 44,
  3: 70,
};

export function ProtectedScriptViewer({
  orderCode,
  customerEmail,
  onTriggerProtectionNotice,
}: ProtectedScriptViewerProps) {
  const [fontSize, setFontSize] = useState(18);
  const [darkReading, setDarkReading] = useState(false);
  const [teleprompterOn, setTeleprompterOn] = useState(false);
  const [teleprompterPlaying, setTeleprompterPlaying] = useState(false);
  const [speedLevel, setSpeedLevel] = useState<1 | 2 | 3>(2);
  const [completedIds, setCompletedIds] = useState<number[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<number>(1);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const speedRef = useRef<number>(SPEED_PX_PER_SEC[2]);
  speedRef.current = SPEED_PX_PER_SEC[speedLevel];

  // Smooth requestAnimationFrame Teleprompter scrolling
  useEffect(() => {
    if (!teleprompterOn || !teleprompterPlaying) return;

    let rafId = 0;
    let lastTimestamp = performance.now();
    let fractionalScroll = 0;

    const step = (now: number) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const deltaSec = Math.min(0.1, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      fractionalScroll += speedRef.current * deltaSec;
      const wholePixels = Math.floor(fractionalScroll);
      if (wholePixels >= 1) {
        container.scrollTop += wholePixels;
        fractionalScroll -= wholePixels;
      }

      const reachedEnd =
        container.scrollTop + container.clientHeight >= container.scrollHeight - 2;
      if (reachedEnd) {
        setTeleprompterPlaying(false);
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [teleprompterOn, teleprompterPlaying]);

  const watermarkText = useMemo(
    () => `BẢN QUYỀN ${BRAND_NAME} · ${orderCode} · ${customerEmail}`,
    [orderCode, customerEmail]
  );

  const watermarkRows = useMemo(() => Array.from({ length: 34 }, (_, i) => i), []);

  const toggleCompleted = (id: number) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const jumpToSection = (id: number) => {
    setActiveSectionId(id);
    const el = document.getElementById(`script-section-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const resetTeleprompter = () => {
    setTeleprompterPlaying(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const blockAction = (e: React.SyntheticEvent) => {
    e.preventDefault();
    onTriggerProtectionNotice();
  };

  const progressCount = completedIds.length;
  const totalSections = RECORDING_SCRIPT_SECTIONS.length;

  return (
    <section
      aria-label="Kịch bản thu âm độc quyền chỉ xem"
      className="border border-[#111111] bg-white"
    >
      {/* Top Toolbar */}
      <div className="p-4 sm:p-5 border-b border-[#111111] bg-[#F5F5F5] flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
              KỊCH BẢN ĐỘC QUYỀN · 6 PHÂN ĐOẠN (~12–15 PHÚT)
            </div>
            <h2 className="font-display-editorial text-2xl sm:text-3xl text-[#111111] mt-0.5">
              BẢN ĐỌC CHUẨN 6 THANH ĐIỆU &amp; DẢI CẢM XÚC
            </h2>
          </div>

          <div className="flex items-center gap-2 font-mono-tech text-xs">
            <span className="text-[#737373]">TIẾN ĐỘ ĐỌC:</span>
            <span className="font-bold text-[#111111] border border-[#111111] bg-white px-2.5 py-1">
              {progressCount}/{totalSections} PHẦN
            </span>
          </div>
        </div>

        {/* Reading Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E5E5]">
          <div className="flex flex-wrap items-center gap-2">
            {/* Font Size */}
            <div className="inline-flex items-center border border-[#111111] bg-white">
              <span className="px-2.5 py-1.5 text-xs text-[#737373] border-r border-[#E5E5E5] inline-flex items-center gap-1">
                <Type className="w-3.5 h-3.5" />
                <span className="font-mono-tech">{fontSize}px</span>
              </span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(15, s - 2))}
                aria-label="Giảm cỡ chữ kịch bản"
                className="px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-[#F5F5F5] cursor-pointer"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(28, s + 2))}
                aria-label="Tăng cỡ chữ kịch bản"
                className="px-3 py-1.5 text-xs font-bold text-[#111111] border-l border-[#E5E5E5] hover:bg-[#F5F5F5] cursor-pointer"
              >
                A+
              </button>
            </div>

            {/* Light / Dark Reading Mode */}
            <button
              type="button"
              onClick={() => setDarkReading((d) => !d)}
              aria-pressed={darkReading}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                darkReading
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-[#111111] border-[#111111] hover:bg-[#F5F5F5]'
              }`}
            >
              {darkReading ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Nền sáng</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Nền tối phòng thu</span>
                </>
              )}
            </button>
          </div>

          {/* Teleprompter Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTeleprompterOn((prev) => {
                  const next = !prev;
                  if (!next) setTeleprompterPlaying(false);
                  return next;
                });
              }}
              aria-pressed={teleprompterOn}
              className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-wide border transition-colors cursor-pointer whitespace-nowrap ${
                teleprompterOn
                  ? 'bg-[#C81E1E] text-white border-[#C81E1E]'
                  : 'bg-white text-[#111111] border-[#111111] hover:bg-[#F5F5F5]'
              }`}
            >
              Teleprompter: {teleprompterOn ? 'BẬT' : 'TẮT'}
            </button>

            {teleprompterOn && (
              <>
                <button
                  type="button"
                  onClick={() => setTeleprompterPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 bg-[#111111] hover:bg-[#C81E1E] text-white text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {teleprompterPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Tạm dừng cuộn</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Chạy cuộn chữ</span>
                    </>
                  )}
                </button>

                <div className="inline-flex items-center border border-[#111111] bg-white">
                  {([1, 2, 3] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSpeedLevel(lvl)}
                      className={`px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        speedLevel === lvl
                          ? 'bg-[#111111] text-white'
                          : 'text-[#111111] hover:bg-[#F5F5F5]'
                      }`}
                    >
                      {SPEED_LABELS[lvl]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={resetTeleprompter}
                  aria-label="Cuộn về đầu kịch bản"
                  className="p-1.5 border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Section Quick-Jump Progress Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {RECORDING_SCRIPT_SECTIONS.map((sec) => {
            const done = completedIds.includes(sec.id);
            const active = activeSectionId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSection(sec.id)}
                className={`font-mono-tech text-xs px-3 py-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  done
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : active
                      ? 'bg-white text-[#C81E1E] border-[#C81E1E] font-bold'
                      : 'bg-white text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                }`}
              >
                {done ? '✓ ' : ''}Phần {sec.id}/6
              </button>
            );
          })}
        </div>
      </div>

      {/* Print Blocked Fallback Message */}
      <div className="hidden print-blocked-notice p-8 text-center text-sm text-[#111111]">
        Tài liệu kịch bản thu âm {BRAND_NAME} được bảo vệ bản quyền và không hỗ trợ in hoặc xuất PDF.
      </div>

      {/* Protected Script Viewport with Dynamic Watermark */}
      <div
        ref={scrollContainerRef}
        onCopy={blockAction}
        onCut={blockAction}
        onContextMenu={blockAction}
        onDragStart={blockAction}
        className={`protected-script relative overflow-y-auto transition-colors duration-200 ${
          teleprompterOn ? 'max-h-[540px]' : 'max-h-[760px]'
        } ${
          darkReading
            ? 'bg-[#121212] text-[#F2F2F2]'
            : 'bg-white text-[#111111]'
        }`}
      >
        {/* Dynamic Diagonal Watermark Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-10 select-none"
        >
          <div className="w-[180%] min-h-[260%] -translate-x-[20%] -translate-y-[4%] -rotate-[22deg] flex flex-col justify-start gap-20 opacity-[0.06]">
            {watermarkRows.map((row) => (
              <div
                key={row}
                className={`font-mono-tech text-xs sm:text-sm font-bold tracking-[0.2em] whitespace-nowrap ${
                  darkReading ? 'text-white' : 'text-[#111111]'
                }`}
              >
                {`${watermarkText}     ·     ${watermarkText}     ·     ${watermarkText}`}
              </div>
            ))}
          </div>
        </div>

        {/* 6 Verbatim Script Sections */}
        <div className="relative z-20 p-5 sm:p-8 space-y-10">
          {RECORDING_SCRIPT_SECTIONS.map((section) => {
            const isDone = completedIds.includes(section.id);
            return (
              <article
                key={section.id}
                id={`script-section-${section.id}`}
                onClick={() => setActiveSectionId(section.id)}
                className={`pb-10 border-b last:border-b-0 ${
                  darkReading ? 'border-white/15' : 'border-[#E5E5E5]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-tech text-xs font-bold bg-[#C81E1E] text-white px-2.5 py-0.5 rounded-[4px]">
                        {section.code}
                      </span>
                      <span
                        className={`font-mono-tech text-xs ${
                          darkReading ? 'text-neutral-400' : 'text-[#737373]'
                        }`}
                      >
                        {section.durationLabel}
                      </span>
                    </div>
                    <h3
                      className={`font-display-editorial text-2xl sm:text-3xl mt-2 ${
                        darkReading ? 'text-white' : 'text-[#111111]'
                      }`}
                    >
                      {section.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCompleted(section.id);
                    }}
                    className={`inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 border transition-colors cursor-pointer whitespace-nowrap ${
                      isDone
                        ? 'bg-[#C81E1E] text-white border-[#C81E1E]'
                        : darkReading
                          ? 'bg-transparent text-neutral-200 border-white/25 hover:border-white'
                          : 'bg-[#F5F5F5] text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                    }`}
                  >
                    {isDone ? (
                      <CheckSquare className="w-4 h-4 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isDone ? 'Đã thu xong phần này' : 'Đánh dấu đã đọc'}</span>
                  </button>
                </div>

                {/* Vocal Delivery Guidance Box */}
                <div
                  className={`mt-4 p-4 border ${
                    darkReading
                      ? 'bg-white/[0.05] border-white/20 text-neutral-300'
                      : 'bg-[#F5F5F5] border-[#E5E5E5] text-[#111111]'
                  }`}
                >
                  <div
                    className={`font-mono-tech text-[11px] font-semibold uppercase tracking-wider ${
                      darkReading ? 'text-[#F87171]' : 'text-[#C81E1E]'
                    }`}
                  >
                    CHỈ DẪN SẮC THÁI · {section.toneSummary}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed">{section.guidance}</p>
                </div>

                {/* Verbatim Paragraphs */}
                <div
                  className="mt-5 space-y-5 leading-[1.85]"
                  style={{ fontSize: `${fontSize}px` }}
                >
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className={darkReading ? 'text-[#F5F5F5]' : 'text-[#111111]'}
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

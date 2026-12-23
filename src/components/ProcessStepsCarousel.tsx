import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  clampSlideIndex,
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
} from '../utils/comparisonCarouselLogic';
import { resolveScrollCarouselIndex } from '../utils/processCarouselLogic';

export interface ProcessStepItem {
  step: string;
  title: string;
  body: string;
}

interface ProcessStepsCarouselProps {
  steps: readonly ProcessStepItem[];
}

export function ProcessStepsCarousel({ steps }: ProcessStepsCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const suppressScrollSyncUntilRef = useRef<number>(0);

  const totalSteps = steps.length;

  const scrollToStep = (rawIndex: number) => {
    const nextIndex = clampSlideIndex(rawIndex, totalSteps);
    setActiveIndex(nextIndex);

    const track = trackRef.current;
    const card = cardRefs.current[nextIndex];
    if (!track || !card) return;

    suppressScrollSyncUntilRef.current = Date.now() + 450;
    const targetLeft = Math.max(0, card.offsetLeft - track.offsetLeft);
    track.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  const goToPrev = () => {
    scrollToStep(getPrevSlideIndex(activeIndex, totalSteps));
  };

  const goToNext = () => {
    scrollToStep(getNextSlideIndex(activeIndex, totalSteps));
  };

  const handleTrackScroll = () => {
    if (Date.now() < suppressScrollSyncUntilRef.current) {
      return;
    }

    const track = trackRef.current;
    if (!track) return;

    const itemOffsets = steps.map((_, idx) => {
      const card = cardRefs.current[idx];
      return card ? Math.max(0, card.offsetLeft - track.offsetLeft) : 0;
    });

    const resolved = resolveScrollCarouselIndex({
      scrollLeft: track.scrollLeft,
      clientWidth: track.clientWidth,
      scrollWidth: track.scrollWidth,
      itemOffsets,
    });

    if (resolved !== activeIndex) {
      setActiveIndex(resolved);
    }
  };

  return (
    <div
      className="mt-6 md:mt-8"
      role="region"
      aria-roledescription="carousel"
      aria-label="Quy trình 3 bước sở hữu bản sao giọng nói trong 24 giờ"
    >
      {/* Mobile-only swipe cue */}
      <div className="md:hidden mb-2 flex items-center justify-end">
        <span className="font-mono-tech text-xs text-[#737373]">
          Vuốt ngang {totalSteps} bước →
        </span>
      </div>

      {/* Mobile horizontal snap carousel; Desktop 3-column grid */}
      <div
        ref={trackRef}
        onScroll={handleTrackScroll}
        data-testid="process-steps-grid"
        className="relative flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {steps.map((item, idx) => (
          <article
            key={item.step}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            className="w-[86%] sm:w-[76%] md:w-auto shrink-0 snap-start bg-white border border-[#111111] p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="type-stat text-[#111111]">{item.step}</div>
              <h3 className="mt-5 sm:mt-6 type-card-title text-[#111111]">
                {item.title}
              </h3>
              <p className="mt-3 type-body text-[#737373]">{item.body}</p>
            </div>
          </article>
        ))}
      </div>

      {/* Mobile-only carousel footer controls */}
      <div className="mt-4 flex md:hidden items-center justify-between gap-3 border-t border-[#E5E5E5] pt-4">
        <span
          data-testid="process-carousel-counter"
          aria-live="polite"
          className="font-mono-tech text-sm font-bold text-[#111111] tracking-wider"
        >
          {formatSlideCounter(activeIndex, totalSteps)}
        </span>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Chấm tiến độ các bước quy trình"
        >
          {steps.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => scrollToStep(idx)}
                aria-label={`Chuyển tới bước ${item.step}: ${item.title}`}
                aria-current={isActive ? 'step' : undefined}
                className="p-2 flex items-center justify-center cursor-pointer [-webkit-tap-highlight-color:transparent]"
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToPrev}
            aria-label="Bước trước"
            className="w-11 h-11 border border-[#111111] bg-white hover:bg-[#111111] hover:text-white text-[#111111] flex items-center justify-center transition-colors duration-150 cursor-pointer [-webkit-tap-highlight-color:transparent]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goToNext}
            aria-label="Bước tiếp theo"
            className="w-11 h-11 border border-[#111111] bg-white hover:bg-[#111111] hover:text-white text-[#111111] flex items-center justify-center transition-colors duration-150 cursor-pointer [-webkit-tap-highlight-color:transparent]"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

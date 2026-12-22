import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
} from '../utils/comparisonCarouselLogic';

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
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);

  const getCardScrollOffset = (track: HTMLDivElement, card: HTMLDivElement) => {
    const firstCard = cardRefs.current[0];
    const baseOffset = firstCard
      ? firstCard.offsetParent === track
        ? firstCard.offsetLeft
        : firstCard.offsetLeft - track.offsetLeft
      : 0;
    const rawOffset =
      card.offsetParent === track ? card.offsetLeft : card.offsetLeft - track.offsetLeft;
    return Math.max(0, rawOffset - baseOffset);
  };

  const scrollToStep = (index: number) => {
    const track = trackRef.current;
    const card = cardRefs.current[index];
    setActiveIndex(index);
    if (!track || !card) return;

    const targetLeft = getCardScrollOffset(track, card);
    track.scrollTo({
      left: targetLeft,
      behavior: 'smooth',
    });
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track) return;

    const trackLeft = track.scrollLeft;
    let closestIndex = 0;
    let smallestDistance = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, index) => {
      if (!card) return;
      const cardOffset = getCardScrollOffset(track, card);
      const distance = Math.abs(cardOffset - trackLeft);
      if (distance < smallestDistance) {
        smallestDistance = distance;
        closestIndex = index;
      }
    });

    setActiveIndex((prev) => (prev === closestIndex ? prev : closestIndex));
  };

  const handlePrev = () => {
    scrollToStep(getPrevSlideIndex(activeIndex, steps.length));
  };

  const handleNext = () => {
    scrollToStep(getNextSlideIndex(activeIndex, steps.length));
  };

  return (
    <div className="mt-8">
      {/* Horizontal Snap Carousel on Mobile, 3-Column Grid on Tablet/Desktop */}
      <div
        ref={trackRef}
        onScroll={handleTrackScroll}
        role="region"
        aria-roledescription="carousel"
        aria-label="Quy trình 3 bước sở hữu trong 24 giờ"
        className="relative flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory scroll-smooth scroll-px-4 sm:scroll-px-6 -mx-4 px-4 sm:-mx-6 sm:px-6 md:mx-0 md:px-0 pb-1 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {steps.map((item, idx) => (
          <div
            key={item.step}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            className="w-[84vw] max-w-[330px] shrink-0 snap-start md:w-auto md:max-w-none md:shrink bg-white border border-[#111111] p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="font-display-editorial text-6xl text-[#111111] leading-none">
                  {item.step}
                </div>
                <span className="md:hidden font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#737373]">
                  Bước {item.step}/{String(steps.length).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-6 text-xl font-bold text-[#111111] leading-snug">
                {item.title}
              </h3>
              <p className="mt-3 text-sm sm:text-base text-[#737373] leading-relaxed">
                {item.body}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Mobile-Only Carousel Controls (Counter + Pagination Dots + Arrows) */}
      <div className="mt-4 flex md:hidden items-center justify-between gap-3 pt-3 border-t border-[#E5E5E5]">
        <div className="flex items-center gap-2">
          <span
            data-testid="process-carousel-counter"
            aria-live="polite"
            className="font-mono-tech text-xs font-bold text-[#111111] tracking-wider"
          >
            {formatSlideCounter(activeIndex, steps.length)}
          </span>
          <span className="text-[11px] text-[#737373]">· Vuốt ngang</span>
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Chọn bước trong quy trình"
        >
          {steps.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => scrollToStep(idx)}
                aria-label={`Xem bước ${item.step}: ${item.title}`}
                aria-current={isActive ? 'step' : undefined}
                className="p-2 flex items-center justify-center cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 transition-all duration-200 ${
                    isActive ? 'w-6 bg-[#C81E1E]' : 'w-1.5 bg-[#D4D4D4]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Bước quy trình trước"
            className="w-10 h-10 border border-[#111111] bg-white active:bg-[#111111] active:text-white text-[#111111] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Bước quy trình tiếp theo"
            className="w-10 h-10 border border-[#111111] bg-white active:bg-[#111111] active:text-white text-[#111111] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

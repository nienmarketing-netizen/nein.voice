import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
// Poster JPG đã được tối ưu nén nhẹ cho 4G; có thể thay thủ công sang bản .webp tại cùng thư mục nếu cần giảm thêm dung lượng.
import posterImage from '../assets/images/hero_voice_demo_poster_1797952199727.jpg';
import { HERO_DEMO_VIDEO, SUPPORT_ZALO_URL } from '../config';
import { BrandWordmark } from './BrandWordmark';
import {
  clampVideoTime,
  computeVideoProgressPct,
  parseVideoEmbedUrl,
  resolveActiveCaption,
} from '../utils/heroVideoLogic';
import { trackEvent } from '../utils/tracking';
import { formatDuration } from '../utils/voiceLabLogic';

export function HeroDemoVideo({ className = '' }: { className?: string }) {
  const parsedSource = parseVideoEmbedUrl(HERO_DEMO_VIDEO.videoUrl);

  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(HERO_DEMO_VIDEO.durationSec);
  const [posterFailed, setPosterFailed] = useState(false);
  const [directVideoFailed, setDirectVideoFailed] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const durationRef = useRef<number>(duration);
  const isMutedRef = useRef<boolean>(isMuted);

  durationRef.current = duration;
  isMutedRef.current = isMuted;

  const isEmbedMode =
    hasStarted && (parsedSource.kind === 'youtube' || parsedSource.kind === 'vimeo');
  const isDirectSource = parsedSource.kind === 'direct';
  const isEmptyNoticeVisible = hasStarted && parsedSource.kind === 'none';
  const isDirectErrorVisible = hasStarted && isDirectSource && directVideoFailed;
  const isDirectPlayerActive = hasStarted && isDirectSource && !directVideoFailed;

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const playDirectVideoSync = (resetToStart: boolean, reloadSource: boolean) => {
    const videoEl = videoRef.current;
    setHasStarted(true);
    if (!videoEl) {
      setIsPlaying(false);
      setDirectVideoFailed(true);
      return;
    }

    setDirectVideoFailed(false);
    if (reloadSource) {
      videoEl.load();
    }
    videoEl.muted = isMutedRef.current;
    if (resetToStart || currentTime >= durationRef.current - 0.1) {
      videoEl.currentTime = 0;
    }

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setDirectVideoFailed(false);
          setIsPlaying(true);
        })
        .catch(() => {
          setIsPlaying(false);
          setDirectVideoFailed(true);
        });
    } else {
      setIsPlaying(true);
    }
  };

  const handlePlayPause = () => {
    if (parsedSource.kind === 'none') {
      trackEvent('play_video_demo', {
        source: 'updating_notice',
        title: HERO_DEMO_VIDEO.title,
      });
      setHasStarted(true);
      return;
    }

    if (parsedSource.kind === 'youtube' || parsedSource.kind === 'vimeo') {
      if (!hasStarted) {
        trackEvent('play_video_demo', {
          source: parsedSource.kind,
          title: HERO_DEMO_VIDEO.title,
        });
        setHasStarted(true);
        setIsPlaying(true);
      }
      return;
    }

    if (isPlaying && videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
      return;
    }

    trackEvent('play_video_demo', {
      source: 'direct_mp4',
      title: HERO_DEMO_VIDEO.title,
    });

    playDirectVideoSync(false, directVideoFailed);
  };

  const handleRetryDirectVideo = () => {
    playDirectVideoSync(false, true);
  };

  const handleReplay = () => {
    setCurrentTime(0);
    playDirectVideoSync(true, directVideoFailed);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;

    if (isDirectSource && videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleSeek = (e: ChangeEvent<HTMLInputElement>) => {
    const nextSec = clampVideoTime(Number(e.target.value), duration);
    setCurrentTime(nextSec);

    if (isDirectPlayerActive && videoRef.current) {
      videoRef.current.currentTime = nextSec;
    }
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    const videoEl = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el?.requestFullscreen) {
        await el.requestFullscreen();
      } else if (typeof videoEl?.webkitEnterFullscreen === 'function') {
        videoEl.webkitEnterFullscreen();
      }
    } catch {
      if (typeof videoEl?.webkitEnterFullscreen === 'function') {
        try {
          videoEl.webkitEnterFullscreen();
        } catch {
          // Fullscreen may be restricted inside embedded preview iframes
        }
      }
    }
  };

  const activeCaption = resolveActiveCaption(HERO_DEMO_VIDEO.captions, currentTime);
  const progressPct = computeVideoProgressPct(currentTime, duration);
  const isFinished =
    isDirectPlayerActive && !isPlaying && currentTime >= duration - 0.1;

  return (
    <div
      id="nghe-thu"
      className={className ? `scroll-mt-24 ${className}` : 'mt-6 scroll-mt-24'}
      data-testid="hero-demo-video"
    >
      <div
        ref={containerRef}
        className="relative aspect-video w-full overflow-hidden bg-[#111111] border border-[#111111]"
      >
        {isEmbedMode ? (
          <iframe
            src={parsedSource.src}
            title={HERO_DEMO_VIDEO.title}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : (
          <>
            {/* Always keep <video> mounted when source is direct MP4 so iOS Safari allows synchronous play() in onClick */}
            {isDirectSource && (
              <video
                ref={videoRef}
                src={parsedSource.src}
                poster={posterFailed ? undefined : posterImage}
                preload="metadata"
                playsInline
                muted={isMuted}
                onLoadedMetadata={(e) => {
                  const vidDur = e.currentTarget.duration;
                  if (Number.isFinite(vidDur) && vidDur > 0) {
                    setDuration(vidDur);
                  }
                }}
                onPlaying={() => {
                  setDirectVideoFailed(false);
                }}
                onTimeUpdate={(e) => {
                  setCurrentTime(e.currentTarget.currentTime);
                }}
                onEnded={() => {
                  setIsPlaying(false);
                }}
                onError={() => {
                  setDirectVideoFailed(true);
                  setIsPlaying(false);
                }}
                className="w-full h-full object-cover"
              />
            )}

            {/* Studio Editorial Visual Stage (Poster before direct start, or backdrop for notice/error state) */}
            {(!isDirectSource || !hasStarted || directVideoFailed) && (
              <div
                className={`${
                  isDirectSource ? 'absolute inset-0' : 'relative w-full h-full'
                } overflow-hidden bg-[#141414]`}
              >
                {!posterFailed ? (
                  <img
                    src={posterImage}
                    alt="Khung hình video demo sản xuất hoàn toàn bằng giọng nói AI đã huấn luyện tại nein. Voice"
                    referrerPolicy="no-referrer"
                    onError={() => setPosterFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#1C1C1C] via-[#111111] to-[#261414] flex items-center justify-center gap-3">
                    <BrandWordmark
                      className="text-2xl sm:text-3xl text-white/35"
                      dotClassName="text-[#C81E1E]/60"
                    />
                    <span className="font-mono-tech text-sm uppercase tracking-widest text-white/25">
                      DEMO
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Measured contrast scrim so white typography & controls always exceed WCAG AA */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                isEmptyNoticeVisible || isDirectErrorVisible
                  ? 'bg-black/80'
                  : 'bg-gradient-to-t from-black/85 via-black/25 to-black/35'
              }`}
            />

            {isEmptyNoticeVisible ? (
              /* Polite Notice State when videoUrl is empty — zero synthesized audio */
              <div
                data-testid="hero-video-updating-notice"
                role="status"
                className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 py-4 sm:px-8 sm:py-6"
              >
                <div className="type-kicker text-[#F87171]">
                  {HERO_DEMO_VIDEO.kicker}
                </div>
                <p className="mt-2 max-w-md text-xs sm:text-base font-medium text-white leading-relaxed">
                  Video demo đang được cập nhật — Nhắn Zalo để nghe trực tiếp mẫu giọng theo đúng ngành của bạn
                </p>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('click_zalo_consult', { location: 'hero_video' })
                  }
                  className="mt-3.5 sm:mt-5 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs sm:text-sm font-semibold uppercase tracking-wide px-5 py-2.5 sm:px-6 sm:py-3 rounded-[6px] transition-colors whitespace-nowrap"
                >
                  <span>Nhắn Zalo nghe mẫu giọng</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              </div>
            ) : isDirectErrorVisible ? (
              /* Network Load / Playback Error State with Retry + Fallback Zalo Link */
              <div
                data-testid="hero-video-error-notice"
                role="alert"
                className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 py-4 sm:px-8 sm:py-6"
              >
                <p className="max-w-md text-xs sm:text-base font-medium text-white leading-relaxed">
                  Mạng đang tải chậm, vui lòng bấm Thử lại để phát video
                </p>
                <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleRetryDirectVideo}
                    className="inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs sm:text-sm font-semibold uppercase tracking-wide px-5 py-2.5 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                  <a
                    href={SUPPORT_ZALO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('click_zalo_consult', {
                        location: 'hero_video_error',
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white/90 hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap px-2 py-2"
                  >
                    <span>Nghe mẫu trực tiếp qua Zalo →</span>
                  </a>
                </div>
              </div>
            ) : (
              /* Structured Flex Overlay — guarantees zero overlap between top bar, Play CTA, and bottom text on 360px–375px */
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                {/* Top Editorial Metadata Bar (Unboxed Typography, Zero Pills) */}
                <div className="shrink-0 px-3 sm:px-5 pt-2 sm:pt-3 pb-1 flex items-center justify-between gap-2 sm:gap-3 text-xs text-white/95">
                  <div className="flex items-center gap-2 min-w-0 tracking-wide uppercase">
                    <span className="font-semibold text-white whitespace-nowrap shrink-0">
                      {HERO_DEMO_VIDEO.kicker}
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline text-white/45">
                      ·
                    </span>
                    <span className="hidden sm:inline text-white/80 truncate">
                      {HERO_DEMO_VIDEO.voiceTag}
                    </span>
                  </div>
                  <span className="font-mono-tech text-white/90 whitespace-nowrap shrink-0">
                    16:9 · {formatDuration(duration)}
                  </span>
                </div>

                {/* Middle Action Slot: Center on mobile (never collides with 12px bottom caption), Center-Low on sm+ */}
                <div
                  className={`flex-1 min-h-0 flex justify-center px-3 py-1 ${
                    !hasStarted ? 'items-center sm:items-end sm:pb-5' : 'items-center'
                  }`}
                >
                  {!hasStarted && (
                    <button
                      type="button"
                      onClick={handlePlayPause}
                      aria-label="Phát video demo giọng đã huấn luyện"
                      className="pointer-events-auto group inline-flex items-center gap-2.5 sm:gap-3 bg-[#C81E1E] hover:bg-[#A51616] text-white pl-3 pr-3.5 py-2 sm:pl-4 sm:pr-5 sm:py-3 rounded-[6px] shadow-xl transition-transform duration-150 hover:scale-[1.02] active:scale-[0.99] cursor-pointer"
                    >
                      <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-[4px] bg-black/20 flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white text-white ml-0.5" />
                      </span>
                      <span className="text-left">
                        <span className="block text-xs sm:text-sm font-semibold uppercase tracking-wide whitespace-nowrap leading-tight">
                          Nghe thử video demo
                        </span>
                        <span className="block text-xs text-white/85 whitespace-nowrap leading-tight mt-0.5">
                          100% Voice đã huấn luyện
                        </span>
                      </span>
                    </button>
                  )}

                  {isFinished && (
                    <button
                      type="button"
                      onClick={handleReplay}
                      aria-label="Xem lại video demo"
                      className="pointer-events-auto inline-flex items-center gap-2.5 bg-[#111111]/90 hover:bg-[#C81E1E] text-white border border-white/25 px-5 py-3 rounded-[6px] text-xs sm:text-sm font-semibold uppercase tracking-wide transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>Xem lại video demo</span>
                    </button>
                  )}
                </div>

                {/* Bottom Area: Idle Summary OR Direct Video Controls + Synced SRT Caption */}
                <div className="pointer-events-auto shrink-0 px-3 sm:px-5 pb-2 sm:pb-3.5 pt-1 sm:pt-2">
                  {!hasStarted ? (
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-white leading-snug truncate sm:whitespace-normal">
                        {HERO_DEMO_VIDEO.title}
                      </p>
                      <p className="hidden sm:block text-xs text-white/75 mt-0.5">
                        {HERO_DEMO_VIDEO.subtitle}
                      </p>
                    </div>
                  ) : (
                    <>
                      {activeCaption && (
                        <div
                          className="mb-1.5 sm:mb-2.5 max-w-[96%] sm:max-w-[92%] mx-auto text-center"
                          data-testid="hero-video-caption"
                        >
                          <span className="inline-block bg-black/80 text-white text-xs sm:text-sm font-medium leading-snug sm:leading-relaxed px-2.5 py-1 sm:px-3 sm:py-1.5 border border-white/15">
                            {activeCaption.text}
                          </span>
                        </div>
                      )}

                      {/* Scrubber Bar */}
                      <div className="flex items-center gap-2 sm:gap-2.5">
                        <button
                          type="button"
                          onClick={handlePlayPause}
                          aria-label={isPlaying ? 'Tạm dừng video demo' : 'Tiếp tục phát video demo'}
                          className="w-8 h-8 flex items-center justify-center bg-[#C81E1E] hover:bg-[#A51616] text-white rounded-[4px] transition-colors cursor-pointer shrink-0"
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>

                        <span
                          className="font-mono-tech text-xs text-white/90 shrink-0"
                          data-testid="hero-video-time"
                        >
                          {formatDuration(currentTime)} / {formatDuration(duration)}
                        </span>

                        <div className="relative flex-1 flex items-center">
                          <input
                            type="range"
                            min={0}
                            max={duration}
                            step={0.1}
                            value={currentTime}
                            onChange={handleSeek}
                            aria-label="Thanh tiến trình video demo"
                            className="w-full accent-[#C81E1E] h-1.5 bg-white/25 cursor-pointer"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleToggleMute}
                          aria-label={isMuted ? 'Bật âm thanh video demo' : 'Tắt âm thanh video demo'}
                          className="w-8 h-8 flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 rounded-[4px] transition-colors cursor-pointer shrink-0"
                        >
                          {isMuted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleFullscreen()}
                          aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                          className="w-8 h-8 flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 rounded-[4px] transition-colors cursor-pointer shrink-0"
                        >
                          {isFullscreen ? (
                            <Minimize2 className="w-4 h-4" />
                          ) : (
                            <Maximize2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      {/* Thin Crimson Progress Hairline */}
                      <div
                        aria-hidden="true"
                        className="mt-1.5 sm:mt-2 h-[2px] w-full bg-white/15 overflow-hidden"
                      >
                        <div
                          className="h-full bg-[#C81E1E] transition-transform duration-100 origin-left"
                          style={{ transform: `scaleX(${(progressPct / 100).toFixed(4)})` }}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

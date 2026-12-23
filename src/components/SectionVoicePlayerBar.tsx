import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  SECTION_01_VOICE_TRACKS,
  SectionVoiceTrackConfig,
  SectionVoiceVariant,
} from '../config';
import { trackEvent } from '../utils/tracking';
import { formatDuration } from '../utils/voiceLabLogic';

type VoiceBarTheme = 'light' | 'muted' | 'dark';

interface SectionVoicePlayerBarProps {
  sectionId?: string;
  sectionLabel?: string;
  tracks?: SectionVoiceTrackConfig[];
  theme?: VoiceBarTheme;
}

const VOICE_BAR_ACTIVATE_EVENT = 'nein-voice-bar-activate';

function getTrackColorClasses(
  variant: SectionVoiceVariant,
  isActive: boolean,
  theme: VoiceBarTheme
): string {
  const ringOffset =
    theme === 'dark'
      ? 'ring-offset-[#111111]'
      : theme === 'muted'
        ? 'ring-offset-[#F5F5F5]'
        : 'ring-offset-white';

  if (theme === 'dark') {
    switch (variant) {
      case 'white':
        return [
          'bg-white text-[#111111] border border-white hover:bg-[#EAEAEA]',
          isActive ? `ring-2 ring-white ring-offset-1 ${ringOffset}` : '',
        ].join(' ');
      case 'black':
        return [
          'bg-[#111111] text-white border border-white/35 hover:bg-white/10',
          isActive ? `ring-2 ring-white ring-offset-1 ${ringOffset}` : '',
        ].join(' ');
      case 'red':
        return [
          'bg-[#C81E1E] text-white border border-[#C81E1E] hover:bg-[#A51616]',
          isActive ? `ring-2 ring-[#F87171] ring-offset-1 ${ringOffset}` : '',
        ].join(' ');
    }
  }

  switch (variant) {
    case 'white':
      return [
        'bg-white text-[#111111] border border-[#111111] hover:bg-[#F5F5F5]',
        isActive ? `ring-2 ring-[#111111] ring-offset-1 ${ringOffset}` : '',
      ].join(' ');
    case 'black':
      return [
        'bg-[#111111] text-white border border-[#111111] hover:bg-[#262626]',
        isActive ? `ring-2 ring-[#111111] ring-offset-1 ${ringOffset}` : '',
      ].join(' ');
    case 'red':
      return [
        'bg-[#C81E1E] text-white border border-[#C81E1E] hover:bg-[#A51616]',
        isActive ? `ring-2 ring-[#C81E1E] ring-offset-1 ${ringOffset}` : '',
      ].join(' ');
  }
}

export function SectionVoicePlayerBar({
  sectionId = 'section_01',
  sectionLabel = 'mục 01',
  tracks = SECTION_01_VOICE_TRACKS,
  theme = 'light',
}: SectionVoicePlayerBarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTrackId, setActiveTrackId] = useState<SectionVoiceTrackConfig['id'] | null>(
    null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const isDark = theme === 'dark';
  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? null;
  const activeUrl = activeTrack?.audioUrl.trim() ?? '';
  const hasRealAudio = activeUrl.length > 0;
  const showActiveBanner = Boolean(activeTrack && !audioError);
  const showErrorNotice = Boolean(activeTrack && hasRealAudio && audioError);
  const isSpeakerEmitting = Boolean(
    activeTrack && !audioError && (!hasRealAudio || (isPlaying && !isMuted))
  );

  // Stop this bar cleanly whenever another section's voice bar activates
  useEffect(() => {
    const handleOtherActivate = (event: Event) => {
      const customEvent = event as CustomEvent<{ sectionId?: string }>;
      if (customEvent.detail?.sectionId === sectionId) return;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setAudioError(false);
      setActiveTrackId(null);
    };

    window.addEventListener(VOICE_BAR_ACTIVATE_EVENT, handleOtherActivate);
    return () => {
      window.removeEventListener(VOICE_BAR_ACTIVATE_EVENT, handleOtherActivate);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [sectionId]);

  const notifyOtherBars = () => {
    window.dispatchEvent(
      new CustomEvent(VOICE_BAR_ACTIVATE_EVENT, { detail: { sectionId } })
    );
  };

  const playAudioSource = (track: SectionVoiceTrackConfig, forceReload = false) => {
    const audioEl = audioRef.current;
    const url = track.audioUrl.trim();
    if (!audioEl || !url) {
      setIsPlaying(false);
      return;
    }

    setAudioError(false);
    const needsSourceChange = forceReload || audioEl.dataset.trackId !== track.id;
    if (needsSourceChange) {
      audioEl.src = url;
      audioEl.dataset.trackId = track.id;
      audioEl.currentTime = 0;
      setCurrentTime(0);
      setDuration(0);
      audioEl.load();
    }

    audioEl.muted = isMuted;
    const playPromise = audioEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setAudioError(false);
          setIsPlaying(true);
        })
        .catch(() => {
          setIsPlaying(false);
          setAudioError(true);
        });
    } else {
      setIsPlaying(true);
    }
  };

  const handleSelectTrack = (track: SectionVoiceTrackConfig) => {
    setHasInteracted(true);
    const url = track.audioUrl.trim();

    if (!url) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setAudioError(false);

      if (activeTrackId === track.id) {
        setActiveTrackId(null);
        return;
      }

      notifyOtherBars();
      setActiveTrackId(track.id);
      trackEvent('play_audio_demo', {
        section: sectionId,
        voice_id: track.id,
        voice_label: track.label,
        source: 'updating_notice',
      });
      return;
    }

    if (activeTrackId === track.id && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    notifyOtherBars();
    setActiveTrackId(track.id);
    trackEvent('play_audio_demo', {
      section: sectionId,
      voice_id: track.id,
      voice_label: track.label,
      source: 'direct_audio',
    });
    playAudioSource(track, audioError);
  };

  const handleSpeakerClick = () => {
    setHasInteracted(true);
    if (activeTrack && hasRealAudio) {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      if (audioRef.current) {
        audioRef.current.muted = nextMuted;
      }
      return;
    }

    if (tracks.length > 0) {
      handleSelectTrack(tracks[0]);
    }
  };

  const handleSeek = (e: ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    setCurrentTime(nextSec);
    if (audioRef.current) {
      audioRef.current.currentTime = nextSec;
    }
  };

  const handleRetry = () => {
    if (activeTrack) {
      playAudioSource(activeTrack, true);
    }
  };

  const handleDismissNotice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setAudioError(false);
    setActiveTrackId(null);
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const hairlineClass = isDark ? 'border-white/15' : 'border-[#111111]/10';
  const speakerHoverClass = isDark ? 'hover:bg-white/10' : 'hover:bg-[#F5F5F5]';
  const speakerColorClass = isSpeakerEmitting
    ? isDark
      ? 'text-[#F87171]'
      : 'text-[#C81E1E]'
    : isDark
      ? 'text-white'
      : 'text-[#111111]';

  return (
    <div
      data-testid={`${sectionId}-voice-bar`}
      className={`relative w-full border ${hairlineClass}`}
    >
      {/* Hidden native audio element kept mounted so mobile Safari allows synchronous play() on click */}
      <audio
        ref={audioRef}
        preload="none"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
        }}
        onError={() => {
          if (hasRealAudio) {
            setAudioError(true);
            setIsPlaying(false);
          }
        }}
      />

      {/* Main Horizontal Basic Box: Far-left Speaker + 3 Distinct Colored Voice Blocks */}
      <div className="flex items-stretch">
        {/* Far-left Speaker Box */}
        <button
          type="button"
          onClick={handleSpeakerClick}
          aria-label={
            activeTrack && hasRealAudio
              ? isMuted
                ? `Bật âm thanh đọc ${sectionLabel}`
                : `Tắt âm thanh đọc ${sectionLabel}`
              : `Nghe giọng đọc nội dung ${sectionLabel}`
          }
          className={`shrink-0 w-9 sm:w-12 flex items-center justify-center border-r ${hairlineClass} ${speakerHoverClass} transition-colors cursor-pointer [-webkit-tap-highlight-color:transparent] ${speakerColorClass}`}
        >
          {isMuted && hasRealAudio ? (
            <VolumeX className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          ) : isSpeakerEmitting ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 sm:w-[18px] sm:h-[18px]"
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
            <Volume2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
          )}
        </button>

        {/* 3 Colored Blocks (always single row on mobile & desktop) + Right-side Playback Status/Scrubber */}
        <div
          onClick={() => {
            if (!hasInteracted) {
              setHasInteracted(true);
            }
          }}
          className={`flex-1 min-w-0 px-1.5 sm:px-3.5 py-2 sm:py-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            !hasInteracted ? 'cursor-pointer' : ''
          }`}
        >
          <div
            className={`relative w-full flex items-center justify-between gap-2 sm:gap-3 ${
              activeTrack && hasRealAudio && !audioError
                ? 'flex-wrap lg:flex-nowrap'
                : 'flex-nowrap'
            }`}
          >
            <div
              role="group"
              aria-label={`Chọn giọng nghe đọc nội dung ${sectionLabel}`}
              className="flex flex-nowrap items-center gap-1 sm:gap-2 w-full sm:w-auto"
            >
              {tracks.map((track) => {
                const isSelected = activeTrackId === track.id;
                const isTrackPlaying = isSelected && isPlaying;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(track)}
                    aria-pressed={isSelected}
                    data-testid={`${sectionId}-voice-btn-${track.id}`}
                    className={`grow sm:grow-0 shrink-0 inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold tracking-[-0.02em] sm:tracking-tight transition-colors cursor-pointer whitespace-nowrap [-webkit-tap-highlight-color:transparent] ${getTrackColorClasses(
                      track.variant,
                      isSelected,
                      theme
                    )}`}
                  >
                    {isTrackPlaying ? (
                      <Pause className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play
                        className="hidden sm:inline-block w-3.5 h-3.5 shrink-0 fill-current"
                        aria-hidden="true"
                      />
                    )}
                    <span>{track.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Side: Live Audio Scrubber when active real track, otherwise concise caption */}
            {activeTrack && hasRealAudio && !audioError ? (
              <div className="w-full lg:w-auto lg:min-w-[240px] flex items-center gap-2.5 pt-1 lg:pt-0">
                <span
                  className={`font-mono-tech text-xs whitespace-nowrap shrink-0 ${
                    isDark ? 'text-white/90' : 'text-[#111111]'
                  }`}
                >
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={currentTime}
                  onChange={handleSeek}
                  aria-label={`Thanh tiến trình đọc ${activeTrack.label}`}
                  className={`w-full lg:w-36 accent-[#C81E1E] h-1.5 cursor-pointer ${
                    isDark ? 'bg-white/25' : 'bg-[#D4D4D4]'
                  }`}
                />
              </div>
            ) : (
              <span
                className={`hidden md:inline-block min-w-0 truncate font-mono-tech text-xs ${
                  isDark ? 'text-white/60' : 'text-[#737373]'
                }`}
              >
                Bấm chọn để nghe đọc nội dung mục này
              </span>
            )}

            {/* Alternating Attention Overlay — exact height of the voice buttons, never covers left speaker icon */}
            {!hasInteracted && (
              <div
                aria-hidden="true"
                data-testid={`${sectionId}-voice-hint-overlay`}
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-2.5 sm:px-4 select-none bg-[#C81E1E] text-white voice-hint-overlay"
              >
                <span className="text-[11.5px] sm:text-sm font-semibold tracking-tight text-center leading-tight">
                  Click để nghe thử voice đã huấn luyện
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Subtle Bottom Progress Hairline when real audio is loaded */}
      {activeTrack && hasRealAudio && !audioError && (
        <div
          aria-hidden="true"
          className={`h-[2px] w-full overflow-hidden ${isDark ? 'bg-white/15' : 'bg-[#E5E5E5]'}`}
        >
          <div
            className="h-full bg-[#C81E1E] transition-transform duration-100 origin-left"
            style={{ transform: `scaleX(${(progressPct / 100).toFixed(4)})` }}
          />
        </div>
      )}

      {/* Expanded Voice Preview Caption */}
      {showActiveBanner && activeTrack && (
        <div
          role="status"
          data-testid={`${sectionId}-voice-notice`}
          className={`border-t ${hairlineClass} px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm`}
        >
          <p className={isDark ? 'text-white/90' : 'text-[#111111]'}>
            Bản nghe thử <strong className="font-semibold">{activeTrack.label}</strong> đọc nội dung
            mục này.
          </p>
          <button
            type="button"
            onClick={handleDismissNotice}
            aria-label="Đóng bản nghe thử"
            className={`p-1 transition-colors cursor-pointer shrink-0 ${
              isDark ? 'text-white/60 hover:text-white' : 'text-[#737373] hover:text-[#111111]'
            }`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Inline Network Error Notice with Retry when direct audio fails */}
      {showErrorNotice && activeTrack && (
        <div
          role="alert"
          data-testid={`${sectionId}-voice-error`}
          className={`border-t ${hairlineClass} px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm`}
        >
          <p className={isDark ? 'text-[#F87171]' : 'text-[#C81E1E]'}>
            Không tải được bản thu <strong className="font-semibold">{activeTrack.label}</strong>.
            Vui lòng thử lại.
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs font-semibold uppercase tracking-wide px-3 py-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
            <button
              type="button"
              onClick={handleDismissNotice}
              aria-label="Đóng thông báo lỗi"
              className={`p-1 transition-colors cursor-pointer ${
                isDark ? 'text-white/60 hover:text-white' : 'text-[#737373] hover:text-[#111111]'
              }`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

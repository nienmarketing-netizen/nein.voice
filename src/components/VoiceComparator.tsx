import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, Volume2 } from 'lucide-react';
import { DEMO_AUDIOS, DemoAudioSample } from '../config';
import { trackEvent } from '../utils/tracking';
import { formatDuration } from '../utils/voiceLabLogic';
import { StudioAudioSynth } from '../utils/webAudioFallback';

type VoiceChannel = 'ORIGINAL' | 'AI';

const WAVE_BAR_COUNT = 34;

const IDLE_BARS = Array.from({ length: WAVE_BAR_COUNT }, (_, idx) => {
  const norm = Math.abs(Math.sin(idx * 0.48) * 0.55 + Math.cos(idx * 0.23) * 0.25);
  return Math.max(0.16, Math.min(0.88, norm + 0.14));
});

export function VoiceComparator() {
  const [selectedSampleId, setSelectedSampleId] = useState<DemoAudioSample['id']>(
    DEMO_AUDIOS[0].id
  );
  const [channel, setChannel] = useState<VoiceChannel>('AI');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [slowLoadError, setSlowLoadError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(DEMO_AUDIOS[0].durationSec);
  const [isUsingSynth, setIsUsingSynth] = useState(false);
  const [bars, setBars] = useState<number[]>(IDLE_BARS);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<StudioAudioSynth | null>(null);
  const rafRef = useRef<number | null>(null);
  const synthStartWallRef = useRef<number>(0);
  const synthOffsetRef = useRef<number>(0);
  const isPlayingRef = useRef(false);
  const channelRef = useRef<VoiceChannel>(channel);
  const sampleRef = useRef<DemoAudioSample>(DEMO_AUDIOS[0]);
  const attemptIdRef = useRef<number>(0);

  const currentSample =
    DEMO_AUDIOS.find((item) => item.id === selectedSampleId) || DEMO_AUDIOS[0];

  channelRef.current = channel;
  sampleRef.current = currentSample;
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    synthRef.current = new StudioAudioSynth();
    return () => {
      attemptIdRef.current += 1;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
      synthRef.current?.stop();
    };
  }, []);

  const stopPlayback = () => {
    attemptIdRef.current += 1;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
      audioRef.current = null;
    }
    synthRef.current?.stop();
    setIsLoadingAudio(false);
    setIsPlaying(false);
    setBars(IDLE_BARS);
  };

  const startSynthPlayback = (sample: DemoAudioSample, activeChannel: VoiceChannel, startAt: number) => {
    setIsUsingSynth(true);
    setDuration(sample.durationSec);
    synthOffsetRef.current = startAt >= sample.durationSec ? 0 : startAt;
    synthStartWallRef.current = performance.now();

    synthRef.current?.start({
      baseFreq:
        activeChannel === 'AI'
          ? sample.synthProfile.baseFreqAi
          : sample.synthProfile.baseFreqOriginal,
      cadenceHz: sample.synthProfile.cadenceHz,
      isAiChannel: activeChannel === 'AI',
    });

    setIsPlaying(true);

    const tick = () => {
      const elapsed =
        synthOffsetRef.current + (performance.now() - synthStartWallRef.current) / 1000;
      const maxDur = sampleRef.current.durationSec;

      if (elapsed >= maxDur) {
        setCurrentTime(0);
        synthOffsetRef.current = 0;
        stopPlayback();
        return;
      }

      setCurrentTime(elapsed);
      if (synthRef.current) {
        setBars(
          synthRef.current.getWaveformBars(
            WAVE_BAR_COUNT,
            elapsed,
            channelRef.current === 'AI'
          )
        );
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const startPlayback = async (
    sample: DemoAudioSample,
    activeChannel: VoiceChannel,
    startAt: number
  ) => {
    stopPlayback();
    const attemptId = ++attemptIdRef.current;
    setSlowLoadError(null);
    setIsLoadingAudio(true);

    const targetUrl =
      activeChannel === 'AI' ? sample.aiUrl : sample.originalUrl;

    trackEvent('play_audio_demo', {
      sample_id: sample.id,
      sample_label: sample.label,
      channel: activeChannel,
    });

    try {
      const audio = new Audio(targetUrl);
      audio.preload = 'metadata';
      audioRef.current = audio;

      await new Promise<void>((resolve, reject) => {
        const onCanPlay = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('AUDIO_FILE_ERROR'));
        };
        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error('AUDIO_LOAD_TIMEOUT'));
        }, 5000);

        const cleanup = () => {
          window.clearTimeout(timeout);
          audio.removeEventListener('canplay', onCanPlay);
          audio.removeEventListener('error', onError);
        };

        audio.addEventListener('canplay', onCanPlay);
        audio.addEventListener('error', onError);
      });

      if (attemptIdRef.current !== attemptId) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        return;
      }

      const realDuration = Number.isFinite(audio.duration)
        ? audio.duration
        : sample.durationSec;
      setDuration(realDuration);
      setIsUsingSynth(false);
      audio.currentTime = startAt < realDuration ? startAt : 0;

      await audio.play();
      if (attemptIdRef.current !== attemptId) {
        audio.pause();
        return;
      }

      setIsLoadingAudio(false);
      setIsPlaying(true);

      const tickHtmlAudio = () => {
        if (!audioRef.current || audioRef.current.paused || attemptIdRef.current !== attemptId) {
          return;
        }
        const t = audioRef.current.currentTime;
        setCurrentTime(t);
        setBars(
          Array.from({ length: WAVE_BAR_COUNT }, (_, idx) => {
            const v =
              0.42 +
              0.38 * Math.sin(t * 6.5 + idx * 0.45) +
              0.16 * Math.cos(t * 3.1 - idx * 0.3);
            return Math.max(0.14, Math.min(1, v));
          })
        );
        if (t >= realDuration) {
          setCurrentTime(0);
          stopPlayback();
          return;
        }
        rafRef.current = window.requestAnimationFrame(tickHtmlAudio);
      };

      audio.onended = () => {
        setCurrentTime(0);
        stopPlayback();
      };

      rafRef.current = window.requestAnimationFrame(tickHtmlAudio);
    } catch (err) {
      if (attemptIdRef.current !== attemptId) {
        return;
      }
      setIsLoadingAudio(false);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
      const isFileError =
        err instanceof Error &&
        (err.message === 'AUDIO_FILE_ERROR' || err.name === 'NotSupportedError');

      if (isFileError) {
        startSynthPlayback(sample, activeChannel, startAt);
      } else {
        setIsUsingSynth(false);
        setIsPlaying(false);
        setBars(IDLE_BARS);
        setSlowLoadError(
          'Mạng đang tải chậm, vui lòng bấm Phát lại để nghe mẫu giọng.'
        );
      }
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      void startPlayback(currentSample, channel, currentTime);
    }
  };

  const handleSwitchChannel = (nextChannel: VoiceChannel) => {
    if (nextChannel === channel) return;
    setSlowLoadError(null);
    setChannel(nextChannel);
    if (isPlaying) {
      if (isUsingSynth) {
        synthRef.current?.updateChannel({
          baseFreq:
            nextChannel === 'AI'
              ? currentSample.synthProfile.baseFreqAi
              : currentSample.synthProfile.baseFreqOriginal,
          cadenceHz: currentSample.synthProfile.cadenceHz,
          isAiChannel: nextChannel === 'AI',
        });
        trackEvent('play_audio_demo', {
          sample_id: currentSample.id,
          sample_label: currentSample.label,
          channel: nextChannel,
        });
      } else {
        void startPlayback(currentSample, nextChannel, currentTime);
      }
    }
  };

  const handleSelectSample = (sample: DemoAudioSample) => {
    if (sample.id === selectedSampleId) return;
    stopPlayback();
    setSlowLoadError(null);
    setSelectedSampleId(sample.id);
    setCurrentTime(0);
    setDuration(sample.durationSec);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    setCurrentTime(nextSec);
    if (isPlaying) {
      if (isUsingSynth) {
        synthOffsetRef.current = nextSec;
        synthStartWallRef.current = performance.now();
      } else if (audioRef.current) {
        audioRef.current.currentTime = nextSec;
      }
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <section
      id="nghe-thu"
      aria-label="Trình đối chiếu giọng gốc và giọng AI"
      className="bg-[#111111] text-white border border-[#111111] p-6 sm:p-8 flex flex-col justify-between h-full"
    >
      <div>
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/15">
          <div className="flex items-center gap-3 min-w-0">
            <span className="bg-[#C81E1E] text-white text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-[4px] whitespace-nowrap shrink-0">
              LIVE DEMO
            </span>
            <span className="text-xs text-neutral-300 font-medium tracking-wide whitespace-nowrap">
              SO SÁNH A / B
            </span>
          </div>
          <span className="font-mono-tech text-xs text-neutral-400 whitespace-nowrap shrink-0">
            48kHz · -16 LUFS
          </span>
        </div>

        {/* Sample Selector */}
        <div className="mt-5 grid grid-cols-2 gap-2" role="tablist" aria-label="Chọn bộ giọng mẫu">
          {DEMO_AUDIOS.map((sample) => {
            const active = sample.id === currentSample.id;
            return (
              <button
                key={sample.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectSample(sample)}
                className={`text-left px-3.5 py-2.5 border transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-white text-[#111111] border-white'
                    : 'bg-transparent text-neutral-300 border-white/20 hover:border-white/50 hover:text-white'
                }`}
              >
                <div className="text-sm font-semibold leading-tight truncate">
                  {sample.label}
                </div>
                <div
                  className={`text-xs mt-0.5 truncate ${
                    active ? 'text-[#737373]' : 'text-neutral-400'
                  }`}
                >
                  {sample.role}
                </div>
              </button>
            );
          })}
        </div>

        {/* Channel A/B Toggle */}
        <div className="mt-5">
          <div className="text-xs text-neutral-400 mb-2">
            Bấm chuyển tức thì trong lúc đang nghe để so sánh:
          </div>
          <div className="grid grid-cols-2 border border-white/25 p-1 bg-white/5">
            <button
              type="button"
              onClick={() => handleSwitchChannel('ORIGINAL')}
              aria-pressed={channel === 'ORIGINAL'}
              className={`py-2.5 px-3 text-xs font-semibold uppercase tracking-wide transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                channel === 'ORIGINAL'
                  ? 'bg-white text-[#111111]'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              Giọng gốc thu thật
            </button>
            <button
              type="button"
              onClick={() => handleSwitchChannel('AI')}
              aria-pressed={channel === 'AI'}
              className={`py-2.5 px-3 text-xs font-semibold uppercase tracking-wide transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                channel === 'AI'
                  ? 'bg-[#C81E1E] text-white'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              Giọng AI đọc từ Text
            </button>
          </div>
        </div>

        {/* Waveform & Controls */}
        <div className="mt-6 bg-white/[0.04] border border-white/15 p-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isLoadingAudio}
              aria-label={
                isLoadingAudio
                  ? 'Đang tải mẫu giọng'
                  : isPlaying
                    ? 'Tạm dừng mẫu giọng'
                    : 'Phát mẫu giọng so sánh'
              }
              className="w-12 h-12 shrink-0 flex items-center justify-center bg-[#C81E1E] hover:bg-[#A51616] disabled:opacity-70 text-white rounded-[6px] transition-colors duration-150 cursor-pointer"
            >
              {isLoadingAudio ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" />
              )}
            </button>

            <div className="flex-1 min-w-0">
              <div
                className="flex items-end gap-[3px] h-12 w-full"
                aria-hidden="true"
                data-testid="demo-waveform"
              >
                {bars.map((height, idx) => {
                  const barPct = ((idx + 1) / WAVE_BAR_COUNT) * 100;
                  const isPassed = barPct <= progressPct;
                  const activeColor =
                    channel === 'AI' ? 'bg-[#C81E1E]' : 'bg-white';
                  return (
                    <span
                      key={idx}
                      className={`flex-1 transition-transform duration-75 origin-bottom ${
                        isPassed || isPlaying ? activeColor : 'bg-white/30'
                      }`}
                      style={{
                        height: '100%',
                        transform: `scaleY(${height.toFixed(2)})`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Scrubber & Monospace Timer */}
          <div className="mt-4 flex items-center gap-3">
            <span className="font-mono-tech text-xs text-neutral-300 w-11">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Thanh tiến trình phát mẫu giọng"
              className="flex-1 accent-[#C81E1E] h-1.5 bg-white/20 cursor-pointer"
            />
            <span className="font-mono-tech text-xs text-neutral-400 w-11 text-right">
              {formatDuration(duration)}
            </span>
          </div>

          {slowLoadError && (
            <div
              role="alert"
              className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-3 text-xs text-amber-200"
            >
              <span>{slowLoadError}</span>
              <button
                type="button"
                onClick={() => void startPlayback(currentSample, channel, currentTime)}
                className="text-white underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Phát lại
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Transcript & Engine Note */}
      <div className="mt-5 pt-4 border-t border-white/15">
        <p className="text-sm text-neutral-300 leading-relaxed italic">
          {currentSample.transcript}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Đang phát:{' '}
              <strong className="text-white font-medium">
                {channel === 'AI' ? 'Giọng AI NEIN // VOICE' : 'Bản thu gốc từ micro'}
              </strong>
            </span>
          </span>
          {isUsingSynth && (
            <span className="font-mono-tech text-[11px] text-neutral-400">
              Web Audio Preview
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

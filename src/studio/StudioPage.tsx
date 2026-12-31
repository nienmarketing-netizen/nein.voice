import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  Play,
  Plus,
  Scissors,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { SUPPORT_ZALO_URL } from '../config';
import { BrandWordmark } from '../components/BrandWordmark';
import {
  isAiStudioPreviewHostname,
  PREVIEW_STUDIO_ORDER,
  PREVIEW_STUDIO_TOKEN,
} from '../utils/previewHost';
import {
  createUncompressedZipBlob,
  encodePcm16MonoMp3,
  encodePcm16MonoWav,
  fireStudioGpuPrewarm,
  getStudioApiUrl,
  isStudioApiConnected,
  mergeSentenceAudioToPcm16,
  shouldTriggerGpuPrewarm,
  synthesizeSentence,
  triggerBlobDownload,
} from './studioEngine';
import {
  applyPronunciationDictionary,
  buildSrtContent,
  DEFAULT_PRONUNCIATION_RULES,
  estimateDurationSeconds,
  evaluateFairUseStatus,
  FAIR_USE_LIMIT_MINUTES,
  formatDurationBadge,
  SAMPLE_STUDIO_SCRIPT,
  splitVietnameseScript,
  VOICE_STYLE_OPTIONS,
} from './studioLogic';
import {
  PronunciationRule,
  ScriptSentence,
  StudioOrderStatus,
  StudioSession,
  VoiceStyleId,
} from './types';
import { ExportDock } from './components/ExportDock';
import { SentenceRow } from './components/SentenceRow';
import { StudioLoginGate } from './components/StudioLoginGate';

interface StudioPageProps {
  previewUnlocked?: boolean;
}

const VOICE_NOT_READY_MESSAGE =
  'Bộ giọng của bạn đang được xử lý và chưa bàn giao lên phòng thu. Vui lòng chờ thông báo hoặc nhắn Zalo hỗ trợ.';

const PREVIEW_SESSION: StudioSession = {
  orderCode: PREVIEW_STUDIO_ORDER.orderCode,
  clientId: 'vc849201_nguyen_minh_anh',
  signedToken: PREVIEW_STUDIO_TOKEN,
  fullName: PREVIEW_STUDIO_ORDER.fullName,
  email: PREVIEW_STUDIO_ORDER.email,
  avatarUrl: '',
  packageName: 'Thanh toán trọn gói 1 lần',
  packageTier: 'TRON_GOI',
  status: 'DELIVERED',
  usedMinutes: 18.5,
  isAdmin: false,
  isPreview: true,
  voiceReady: true,
  authenticatedAt: new Date().toISOString(),
};

function createSentenceItem(text: string, speed: number): ScriptSentence {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return {
    id: `sent_${Date.now()}_${randomSuffix}`,
    text,
    status: 'idle',
    durationSec: estimateDurationSeconds(text, speed),
  };
}

function getSafeAvatarUrl(url?: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function getShortDisplayName(fullName: string, email: string): string {
  const clean = (fullName || '').trim();
  if (!clean) return (email || 'Tài khoản').split('@')[0];
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return clean;
  return parts.slice(-2).join(' ');
}

function getAvatarInitials(fullName: string, email: string): string {
  const clean = (fullName || email || 'N').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getOrderProgressBannerText(status: StudioOrderStatus, orderCode: string): string {
  switch (status) {
    case 'PAID':
      return `Đơn ${orderCode} đã thanh toán · Vui lòng nộp file ghi âm để Studio bắt đầu huấn luyện giọng chính chủ.`;
    case 'UPLOADED':
      return `Đơn ${orderCode} đã nhận file ghi âm · Đội kỹ thuật đang xử lý dữ liệu giọng nói của bạn.`;
    case 'TRAINING':
      return `Đơn ${orderCode} đang huấn luyện mô hình giọng · Bạn có thể thử trước luồng tách câu & xuất .SRT tại đây.`;
    default:
      return '';
  }
}

export function StudioPage({ previewUnlocked = false }: StudioPageProps) {
  const [searchParams] = useSearchParams();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPreviewHost = previewUnlocked && isAiStudioPreviewHostname(hostname);
  const forceLoginView = searchParams.get('login') === '1';

  const [session, setSession] = useState<StudioSession | null>(() => {
    if (isPreviewHost && !forceLoginView) {
      return PREVIEW_SESSION;
    }
    return null;
  });
  const [restoringSession, setRestoringSession] = useState<boolean>(!isPreviewHost);

  const [voiceStyleId, setVoiceStyleId] = useState<VoiceStyleId>('default');
  const [speed, setSpeed] = useState<number>(1.0);
  const [pauseMs, setPauseMs] = useState<number>(400);
  const [rawScript, setRawScript] = useState<string>('');
  const [sentences, setSentences] = useState<ScriptSentence[]>([]);

  // Collapsed-by-default Advanced Settings accordion (speed, pause, pronunciation dictionary)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [rules, setRules] = useState<PronunciationRule[]>(DEFAULT_PRONUNCIATION_RULES);
  const [newRuleSource, setNewRuleSource] = useState('');
  const [newRuleSpoken, setNewRuleSpoken] = useState('');

  // Account dropdown menu
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Batch generation & playback state
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [playingSentenceId, setPlayingSentenceId] = useState<string | null>(null);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [mobileTab, setMobileTab] = useState<'script' | 'sentences'>('script');
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playAllCancelledRef = useRef(false);
  const pauseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastGpuWarmAtRef = useRef<number>(0);
  const sentencesRef = useRef<ScriptSentence[]>(sentences);
  sentencesRef.current = sentences;

  const apiConnected = isStudioApiConnected();

  // Restore HttpOnly cookie session on production hosts
  useEffect(() => {
    if (isPreviewHost) {
      setRestoringSession(false);
      return;
    }

    let cancelled = false;
    const restore = async () => {
      try {
        const res = await fetch('/api/auth-google', {
          method: 'GET',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          authenticated?: boolean;
          session?: StudioSession;
        };
        if (!cancelled && data.authenticated && data.session) {
          setSession({
            ...data.session,
            fullName: data.session.fullName || 'Khách hàng nein. Voice',
          });
        }
      } catch {
        // Ignore network errors and show login gate
      } finally {
        if (!cancelled) {
          setRestoringSession(false);
        }
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [isPreviewHost]);

  // Close account dropdown on click-outside or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 3400);
  }, []);

  const stopPlayback = useCallback(() => {
    playAllCancelledRef.current = true;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setPlayingSentenceId(null);
    setIsPlayingAll(false);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      for (const item of sentencesRef.current) {
        if (item.audioUrl) {
          URL.revokeObjectURL(item.audioUrl);
        }
      }
    };
  }, [stopPlayback]);

  const fairUseQuota = useMemo(
    () => evaluateFairUseStatus(session?.usedMinutes ?? 0, FAIR_USE_LIMIT_MINUTES),
    [session?.usedMinutes]
  );

  const canUseSecondaryStyles = Boolean(
    session && (session.packageTier === 'TRON_GOI' || session.isAdmin || session.isPreview)
  );

  const rawScriptMetrics = useMemo(() => {
    const split = splitVietnameseScript(rawScript);
    const totalSec = split.reduce((sum, line) => sum + estimateDurationSeconds(line, speed), 0);
    return {
      sentenceCount: split.length,
      estimatedSec: totalSec,
    };
  }, [rawScript, speed]);

  const readySentences = useMemo(
    () => sentences.filter((item) => item.status === 'ready' && Boolean(item.audioBlob)),
    [sentences]
  );

  const pendingSentences = useMemo(
    () =>
      sentences.filter(
        (item) =>
          item.text.trim().length > 0 &&
          (item.status === 'idle' || item.status === 'stale' || item.status === 'error')
      ),
    [sentences]
  );

  const totalReadyDurationSec = useMemo(
    () => readySentences.reduce((sum, item) => sum + item.durationSec, 0),
    [readySentences]
  );

  const handleAuthenticated = (nextSession: StudioSession) => {
    setSession({
      ...nextSession,
      fullName: nextSession.fullName || 'Khách hàng nein. Voice',
    });
    if (nextSession.packageTier === 'CO_BAN' && !nextSession.isAdmin && !nextSession.isPreview) {
      setVoiceStyleId('default');
    }
  };

  const handleLogout = async () => {
    stopPlayback();
    setAccountMenuOpen(false);
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Safe no-op
    }
    if (session && !session.isPreview) {
      try {
        await fetch('/api/auth-google', {
          method: 'DELETE',
          credentials: 'include',
          headers: {
            'X-Requested-With': 'fetch',
          },
        });
      } catch {
        // Proceed with client logout even if offline
      }
    }
    lastGpuWarmAtRef.current = 0;
    setSession(null);
  };

  const handleEnterPreview = () => {
    setSession(PREVIEW_SESSION);
  };

  const handleSplitScript = () => {
    stopPlayback();
    const parts = splitVietnameseScript(rawScript);
    if (parts.length === 0) {
      showToast('Kịch bản đang trống — hãy dán nội dung hoặc bấm "Mẫu".');
      return;
    }

    const now = Date.now();
    const apiUrl = getStudioApiUrl();
    if (
      session &&
      shouldTriggerGpuPrewarm({
        rawScript,
        session,
        apiUrl,
        isPreviewHost,
        lastGpuActivityAt: lastGpuWarmAtRef.current,
        now,
      })
    ) {
      lastGpuWarmAtRef.current = now;
      fireStudioGpuPrewarm({
        apiUrl,
        token: session.signedToken,
        clientId: session.clientId,
        orderCode: session.orderCode,
      });
    }

    for (const old of sentences) {
      if (old.audioUrl) URL.revokeObjectURL(old.audioUrl);
    }

    setSentences(parts.map((line) => createSentenceItem(line, speed)));
    setMobileTab('sentences');
    showToast(`Đã tách thành ${parts.length} câu.`);
  };

  const handleLoadSampleScript = () => {
    stopPlayback();
    setRawScript(SAMPLE_STUDIO_SCRIPT);
    for (const old of sentences) {
      if (old.audioUrl) URL.revokeObjectURL(old.audioUrl);
    }
    const parts = splitVietnameseScript(SAMPLE_STUDIO_SCRIPT);
    setSentences(parts.map((line) => createSentenceItem(line, speed)));
    showToast('Đã nạp kịch bản mẫu và tách câu.');
  };

  const handleClearDraft = () => {
    stopPlayback();
    for (const old of sentences) {
      if (old.audioUrl) URL.revokeObjectURL(old.audioUrl);
    }
    setRawScript('');
    setSentences([]);
    showToast('Đã xóa bản nháp.');
  };

  const handleAddPronunciationRule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanSource = newRuleSource.trim();
    const cleanSpoken = newRuleSpoken.trim();
    if (!cleanSource || !cleanSpoken) return;

    setRules((prev) => [
      {
        id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: cleanSource,
        spoken: cleanSpoken,
      },
      ...prev,
    ]);
    setNewRuleSource('');
    setNewRuleSpoken('');
  };

  const handleRemoveRule = (id: string) => {
    setRules((prev) => prev.filter((rule) => rule.id !== id));
  };

  const handleChangeSentenceText = (id: string, nextText: string) => {
    setSentences((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const wasReady = item.status === 'ready';
        const changed = nextText !== item.synthesizedText;
        return {
          ...item,
          text: nextText,
          durationSec:
            wasReady && !changed ? item.durationSec : estimateDurationSeconds(nextText, speed),
          status: wasReady && changed ? 'stale' : item.status === 'error' ? 'idle' : item.status,
          error: undefined,
        };
      })
    );
  };

  const handleInsertSentenceBelow = (afterId: string) => {
    setSentences((prev) => {
      const idx = prev.findIndex((item) => item.id === afterId);
      const created = createSentenceItem('', speed);
      if (idx === -1) return [...prev, created];
      return [...prev.slice(0, idx + 1), created, ...prev.slice(idx + 1)];
    });
  };

  const handleDeleteSentence = (id: string) => {
    if (playingSentenceId === id) {
      stopPlayback();
    }
    setSentences((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.audioUrl) {
        URL.revokeObjectURL(target.audioUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const addUsedSecondsToQuota = useCallback((durationSec: number) => {
    const addedMinutes = durationSec / 60;
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        usedMinutes: Math.round((prev.usedMinutes + addedMinutes) * 100) / 100,
      };
    });
  }, []);

  const synthesizeSingleById = useCallback(
    async (sentenceId: string): Promise<boolean> => {
      if (!session) return false;

      if (session.voiceReady === false && !session.isAdmin && !session.isPreview) {
        showToast(VOICE_NOT_READY_MESSAGE);
        return false;
      }

      const currentQuota = evaluateFairUseStatus(session.usedMinutes, FAIR_USE_LIMIT_MINUTES);
      if (currentQuota.level === 'exceeded') {
        setQuotaModalOpen(true);
        return false;
      }

      const target = sentencesRef.current.find((item) => item.id === sentenceId);
      if (!target || !target.text.trim()) return false;

      const spokenText = applyPronunciationDictionary(target.text, rules);

      setSentences((prev) =>
        prev.map((item) =>
          item.id === sentenceId ? { ...item, status: 'generating', error: undefined } : item
        )
      );

      try {
        const result = await synthesizeSentence({
          orderCode: session.orderCode,
          clientId: session.clientId,
          token: session.signedToken,
          text: spokenText,
          voiceStyleId,
          speed,
        });

        if (!result.simulated) {
          lastGpuWarmAtRef.current = Date.now();
        }

        const nextUrl = URL.createObjectURL(result.audioBlob);

        setSentences((prev) =>
          prev.map((item) => {
            if (item.id !== sentenceId) return item;
            if (item.audioUrl) {
              URL.revokeObjectURL(item.audioUrl);
            }
            return {
              ...item,
              status: 'ready',
              durationSec: result.durationSec,
              audioBlob: result.audioBlob,
              audioUrl: nextUrl,
              voiceStyleId,
              speed,
              synthesizedText: item.text,
              error: undefined,
            };
          })
        );

        addUsedSecondsToQuota(result.durationSec);
        return true;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Không thể tạo âm thanh cho câu này.';
        setSentences((prev) =>
          prev.map((item) =>
            item.id === sentenceId ? { ...item, status: 'error', error: message } : item
          )
        );
        return false;
      }
    },
    [addUsedSecondsToQuota, rules, session, showToast, speed, voiceStyleId]
  );

  const handleSynthesizeAllPending = async () => {
    if (!session) return;
    if (session.voiceReady === false && !session.isAdmin && !session.isPreview) {
      showToast(VOICE_NOT_READY_MESSAGE);
      return;
    }
    if (fairUseQuota.level === 'exceeded') {
      setQuotaModalOpen(true);
      return;
    }

    const queue = sentencesRef.current.filter(
      (item) =>
        item.text.trim().length > 0 &&
        (item.status === 'idle' || item.status === 'stale' || item.status === 'error')
    );

    if (queue.length === 0) {
      showToast('Tất cả câu đều đã sẵn sàng.');
      return;
    }

    stopPlayback();
    setBatchProgress({ current: 0, total: queue.length });

    let completed = 0;
    let accumulatedMinutes = session.usedMinutes;

    for (const item of queue) {
      if (accumulatedMinutes >= FAIR_USE_LIMIT_MINUTES) {
        setQuotaModalOpen(true);
        break;
      }
      const ok = await synthesizeSingleById(item.id);
      completed += 1;
      setBatchProgress({ current: completed, total: queue.length });

      if (ok) {
        const latest = sentencesRef.current.find((s) => s.id === item.id);
        accumulatedMinutes += (latest?.durationSec || item.durationSec) / 60;
      }
    }

    setBatchProgress(null);
    showToast(`Hoàn tất dựng ${completed}/${queue.length} câu.`);
  };

  const handleTogglePlaySingle = (sentenceId: string) => {
    if (playingSentenceId === sentenceId && !isPlayingAll) {
      stopPlayback();
      return;
    }

    const target = sentencesRef.current.find((item) => item.id === sentenceId);
    if (!target?.audioUrl) return;

    stopPlayback();
    const audio = new Audio(target.audioUrl);
    audioRef.current = audio;
    setPlayingSentenceId(sentenceId);

    audio.onended = () => {
      audioRef.current = null;
      setPlayingSentenceId(null);
    };
    audio.onerror = () => {
      audioRef.current = null;
      setPlayingSentenceId(null);
      showToast('Không thể phát tệp âm thanh trên trình duyệt này.');
    };
    void audio.play().catch(() => {
      audioRef.current = null;
      setPlayingSentenceId(null);
    });
  };

  const handleTogglePlayAll = () => {
    if (isPlayingAll) {
      stopPlayback();
      return;
    }

    const playable = sentencesRef.current.filter(
      (item) => item.status === 'ready' && Boolean(item.audioUrl)
    );
    if (playable.length === 0) {
      showToast('Hãy tạo giọng ít nhất 1 câu trước khi nghe toàn bài.');
      return;
    }

    stopPlayback();
    playAllCancelledRef.current = false;
    setIsPlayingAll(true);

    const playAtIndex = (idx: number) => {
      if (playAllCancelledRef.current || idx >= playable.length) {
        setPlayingSentenceId(null);
        setIsPlayingAll(false);
        audioRef.current = null;
        return;
      }

      const item = playable[idx];
      if (!item.audioUrl) {
        playAtIndex(idx + 1);
        return;
      }

      setPlayingSentenceId(item.id);
      const audio = new Audio(item.audioUrl);
      audioRef.current = audio;

      audio.onended = () => {
        if (playAllCancelledRef.current) return;
        if (idx + 1 < playable.length) {
          pauseTimerRef.current = window.setTimeout(() => {
            playAtIndex(idx + 1);
          }, pauseMs);
        } else {
          setPlayingSentenceId(null);
          setIsPlayingAll(false);
          audioRef.current = null;
        }
      };

      audio.onerror = () => {
        if (playAllCancelledRef.current) return;
        playAtIndex(idx + 1);
      };

      void audio.play().catch(() => {
        setPlayingSentenceId(null);
        setIsPlayingAll(false);
        audioRef.current = null;
      });
    };

    playAtIndex(0);
  };

  const buildFilePrefix = () => {
    const code = (session?.orderCode || 'studio').toLowerCase();
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `nein_voice_${code}_${stamp}`;
  };

  const handleExportWav = async () => {
    if (readySentences.length === 0) return;
    setIsExporting(true);
    try {
      const blobs = readySentences
        .map((item) => item.audioBlob)
        .filter((blob): blob is Blob => Boolean(blob));
      const { sampleRate, samples } = await mergeSentenceAudioToPcm16(blobs, pauseMs);
      const wavBlob = encodePcm16MonoWav(samples, sampleRate);
      triggerBlobDownload(wavBlob, `${buildFilePrefix()}_48khz.wav`);
      showToast(
        apiConnected
          ? 'Đã tải file .WAV 48kHz chuẩn phòng thu.'
          : 'Đã tải file .WAV 48kHz (chế độ mô phỏng MVP).'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi ghép file .WAV.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportMp3 = async () => {
    if (readySentences.length === 0) return;
    setIsExporting(true);
    try {
      const blobs = readySentences
        .map((item) => item.audioBlob)
        .filter((blob): blob is Blob => Boolean(blob));
      const { sampleRate, samples } = await mergeSentenceAudioToPcm16(blobs, pauseMs);
      const mp3Blob = await encodePcm16MonoMp3(samples, sampleRate, 192);
      triggerBlobDownload(mp3Blob, `${buildFilePrefix()}_192kbps.mp3`);
      showToast('Đã tải file .MP3 (192kbps) thành công.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi xuất file .MP3.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSrt = () => {
    if (readySentences.length === 0) return;
    const srtContent = buildSrtContent(
      readySentences.map((item) => ({ text: item.text, durationSec: item.durationSec })),
      pauseMs
    );
    const srtBlob = new Blob([`\uFEFF${srtContent}`], {
      type: 'text/plain;charset=utf-8',
    });
    triggerBlobDownload(srtBlob, `${buildFilePrefix()}_capcut.srt`);
    showToast('Đã tải phụ đề .SRT chuẩn CapCut.');
  };

  const handleExportBundle = async () => {
    if (readySentences.length === 0) return;
    setIsExporting(true);
    try {
      const blobs = readySentences
        .map((item) => item.audioBlob)
        .filter((blob): blob is Blob => Boolean(blob));
      const prefix = buildFilePrefix();

      // Merge PCM16 once and reuse for both .WAV and .MP3
      const { sampleRate, samples } = await mergeSentenceAudioToPcm16(blobs, pauseMs);
      const wavBlob = encodePcm16MonoWav(samples, sampleRate);
      const mp3Blob = await encodePcm16MonoMp3(samples, sampleRate, 192);

      const srtContent = buildSrtContent(
        readySentences.map((item) => ({ text: item.text, durationSec: item.durationSec })),
        pauseMs
      );
      const srtBytes = new TextEncoder().encode(`\uFEFF${srtContent}`);

      const [wavBuffer, mp3Buffer] = await Promise.all([
        wavBlob.arrayBuffer(),
        mp3Blob.arrayBuffer(),
      ]);

      const zipBlob = createUncompressedZipBlob([
        { name: `${prefix}_48khz.wav`, data: new Uint8Array(wavBuffer) },
        { name: `${prefix}_192kbps.mp3`, data: new Uint8Array(mp3Buffer) },
        { name: `${prefix}_capcut.srt`, data: srtBytes },
      ]);

      triggerBlobDownload(zipBlob, `${prefix}_capcut_bundle.zip`);
      showToast('Đã tải trọn bộ .ZIP gồm .WAV + .MP3 + .SRT chuẩn CapCut.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi xuất trọn bộ file.');
    } finally {
      setIsExporting(false);
    }
  };

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-white text-[#737373] flex items-center justify-center px-6">
        <div className="font-mono-tech text-xs uppercase tracking-widest">
          Đang khôi phục phiên nein. Voice...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <StudioLoginGate
        canEnterPreview={isPreviewHost}
        onEnterPreview={handleEnterPreview}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const avatarSrc = getSafeAvatarUrl(session.avatarUrl);
  const shortName = getShortDisplayName(session.fullName, session.email);
  const initials = getAvatarInitials(session.fullName, session.email);
  const orderProgressText =
    session.status !== 'DELIVERED'
      ? getOrderProgressBannerText(session.status, session.orderCode)
      : '';

  const uploadPortalUrl = session.isPreview ? '/upload?preview=1' : '/upload';

  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col">
      {/* Single-Row Minimalist Header (h-14 sm:h-16 matching /ldp & /upload) */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 bg-white border-b border-[#E5E5E5]">
        <div className="max-w-[1440px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: BrandWordmark + subtle Studio label */}
          <div className="flex items-center gap-2.5 min-w-0">
            <a href="/" className="inline-flex items-center shrink-0">
              <BrandWordmark className="text-[22px] sm:text-[26px] text-[#111111]" />
            </a>
            <span className="h-4 w-px bg-[#E5E5E5] shrink-0" aria-hidden="true" />
            <span className="type-kicker text-[#737373] shrink-0 whitespace-nowrap">Studio</span>
          </div>

          {/* Right: Gmail Avatar Dropdown */}
          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 py-1 pl-1 pr-2 rounded border border-transparent hover:border-[#E5E5E5] hover:bg-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={session.fullName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full border border-[#E5E5E5] object-cover shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] inline-flex items-center justify-center text-[11px] font-semibold text-[#111111] shrink-0">
                    {initials}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-medium text-[#111111] max-w-[140px] truncate">
                  {shortName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#737373] shrink-0 transition-transform duration-150 ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu tài khoản"
                  className="absolute right-0 mt-2 w-64 bg-white border border-[#E5E5E5] rounded py-1.5 z-50"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#E5E5E5]">
                    <div className="text-sm font-semibold text-[#111111] truncate">
                      {session.fullName}
                    </div>
                    {session.email && (
                      <div className="text-xs text-[#737373] truncate mt-0.5">{session.email}</div>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5 font-mono-tech text-xs text-[#737373]">
                      <span className="text-[#111111] font-medium">{session.orderCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {session.isAdmin
                          ? 'Quản trị viên'
                          : session.packageTier === 'TRON_GOI'
                            ? 'Trọn gói'
                            : 'Cơ bản'}
                      </span>
                    </div>
                  </div>

                  <div className="py-1">
                    {(session.isAdmin === true ||
                      session.email.trim().toLowerCase() === 'nien.marketing@gmail.com') && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="w-full px-3.5 py-2 text-sm font-medium text-[#111111] hover:bg-[#F5F5F5] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
                      >
                        <span>Quản trị (/admin)</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#C81E1E] shrink-0" />
                      </Link>
                    )}

                    <a
                      href="/ldp"
                      role="menuitem"
                      className="w-full px-3.5 py-2 text-sm text-[#111111] hover:bg-[#F5F5F5] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
                    >
                      <span>Trang giới thiệu</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                    </a>

                    <a
                      href={SUPPORT_ZALO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      className="w-full px-3.5 py-2 text-sm text-[#111111] hover:bg-[#F5F5F5] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
                    >
                      <span>Zalo hỗ trợ</span>
                      <MessageCircle className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                    </a>

                    {isPreviewHost && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          void handleLogout();
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm text-[#111111] hover:bg-[#F5F5F5] flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Xem màn đăng nhập Google</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                      </button>
                    )}
                  </div>

                  <div className="pt-1 border-t border-[#E5E5E5]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        void handleLogout();
                      }}
                      className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#C81E1E] hover:bg-[#F5F5F5] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Non-DELIVERED Order Progress Notice */}
      {orderProgressText && (
        <div className="border-b border-[#E5E5E5] bg-[#FAFAFA]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start sm:items-center gap-2 text-[#111111]">
              <Mic className="w-3.5 h-3.5 text-[#C81E1E] shrink-0 mt-0.5 sm:mt-0" />
              <span>{orderProgressText}</span>
            </div>
            <Link
              to={uploadPortalUrl}
              className="inline-flex items-center gap-1 font-medium text-[#C81E1E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Mở cổng nộp file /upload</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Fair Use Exceeded Inline Banner */}
      {fairUseQuota.level === 'exceeded' && (
        <div className="border-b border-[#C81E1E] bg-[#C81E1E] text-white">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Bạn đã dùng hết 300 phút/tháng trên Web Studio. Bạn được tặng miễn phí Phòng Thu Đám
                Mây Độc Lập để sản xuất tiếp.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setQuotaModalOpen(true)}
              className="bg-white text-[#111111] font-semibold px-3.5 py-1.5 rounded text-sm hover:bg-[#F5F5F5] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Mở Phòng Thu Độc Lập →
            </button>
          </div>
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden border-b border-[#E5E5E5] bg-white">
        <div className="grid grid-cols-2" role="tablist" aria-label="Chuyển vùng làm việc">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'script'}
            onClick={() => setMobileTab('script')}
            className={`py-2.5 px-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mobileTab === 'script'
                ? 'border-[#C81E1E] text-[#111111] bg-white'
                : 'border-transparent text-[#737373] bg-[#FAFAFA]'
            }`}
          >
            1. Kịch bản
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'sentences'}
            onClick={() => setMobileTab('sentences')}
            className={`py-2.5 px-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mobileTab === 'sentences'
                ? 'border-[#C81E1E] text-[#111111] bg-white'
                : 'border-transparent text-[#737373] bg-[#FAFAFA]'
            }`}
          >
            2. Dựng câu ({sentences.length})
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace (42% / 58%) */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT COLUMN (42% -> 5/12): Script First -> Segmented Voice Style -> Collapsed Advanced Settings */}
        <section
          aria-label="Soạn kịch bản và tùy chỉnh giọng đọc"
          className={`${
            mobileTab === 'script' ? 'block' : 'hidden'
          } lg:block lg:col-span-5 lg:border-r border-[#E5E5E5] bg-white`}
        >
          <div className="p-5 sm:p-6 space-y-6">
            {/* 1. Spacious Script Editor (Primary Focus) */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="studio-script-input"
                  className="text-sm font-semibold text-[#111111]"
                >
                  Kịch bản
                </label>
                <span className="font-mono-tech text-xs text-[#737373] whitespace-nowrap">
                  {rawScriptMetrics.sentenceCount} câu · ~
                  {formatDurationBadge(rawScriptMetrics.estimatedSec)}
                </span>
              </div>

              <textarea
                id="studio-script-input"
                rows={9}
                value={rawScript}
                onChange={(e) => setRawScript(e.target.value)}
                placeholder="Dán kịch bản của bạn vào đây... (hoặc bấm nút Mẫu bên dưới để thử nhanh)"
                className="mt-2.5 w-full min-h-[210px] lg:min-h-[250px] bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#111111] rounded p-4 text-[15px] sm:text-base text-[#111111] leading-relaxed outline-none resize-y transition-colors"
              />

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSplitScript}
                  className="inline-flex items-center justify-center gap-1.5 bg-[#111111] hover:bg-[#262626] text-white text-sm font-semibold px-3.5 sm:px-4 py-2 rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Scissors className="w-4 h-4 shrink-0" />
                  <span>Tách câu</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleLoadSampleScript}
                    className="inline-flex items-center justify-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-sm font-medium px-3 py-2 rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-[#737373] shrink-0" />
                    <span>Mẫu</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="inline-flex items-center justify-center gap-1.5 border border-[#E5E5E5] hover:border-[#C81E1E] hover:text-[#C81E1E] bg-white text-[#737373] text-sm font-medium px-3 py-2 rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Xóa</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Compact 1-Row Segmented Control for Voice Style */}
            <div className="pt-5 border-t border-[#E5E5E5]">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-sm font-semibold text-[#111111]">Sắc thái giọng</span>
                <span className="text-xs text-[#737373] truncate">
                  {VOICE_STYLE_OPTIONS.find((opt) => opt.id === voiceStyleId)?.label}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Chọn sắc thái giọng"
                className="grid grid-cols-3 gap-1 p-1 bg-[#F5F5F5] border border-[#E5E5E5] rounded"
              >
                {VOICE_STYLE_OPTIONS.map((option) => {
                  const locked = option.requiresFullPackage && !canUseSecondaryStyles;
                  const active = voiceStyleId === option.id;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={locked}
                      title={locked ? 'Mở khóa ở gói Trọn gói' : option.description}
                      onClick={() => {
                        if (!locked) setVoiceStyleId(option.id);
                      }}
                      className={`inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-2 rounded text-sm transition-colors whitespace-nowrap ${
                        locked
                          ? 'text-[#737373]/60 cursor-not-allowed'
                          : active
                            ? 'bg-white text-[#111111] font-semibold border border-[#E5E5E5] cursor-pointer'
                            : 'text-[#737373] hover:text-[#111111] font-medium cursor-pointer'
                      }`}
                    >
                      {locked && <Lock className="w-3.5 h-3.5 shrink-0" />}
                      <span>{option.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Collapsed-by-Default Advanced Settings Accordion */}
            <div className="border border-[#E5E5E5] rounded bg-white">
              <button
                type="button"
                onClick={() => setAdvancedOpen((prev) => !prev)}
                aria-expanded={advancedOpen}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] rounded transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal className="w-4 h-4 text-[#737373] shrink-0" />
                  <span className="text-sm font-semibold text-[#111111] whitespace-nowrap">
                    Cài đặt nâng cao
                  </span>
                  <span className="text-[#E5E5E5]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tech text-xs text-[#737373] truncate">
                    {speed.toFixed(2)}x · Nghỉ {pauseMs}ms · {rules.length} từ điển
                  </span>
                </div>
                {advancedOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#737373] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#737373] shrink-0" />
                )}
              </button>

              {advancedOpen && (
                <div className="px-4 pb-4 pt-3 border-t border-[#E5E5E5] space-y-5">
                  {/* Speed & Pause Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="studio-speed" className="text-sm font-medium text-[#111111]">
                          Tốc độ đọc
                        </label>
                        <span className="font-mono-tech text-xs font-semibold text-[#111111]">
                          {speed.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="studio-speed"
                        type="range"
                        min={0.85}
                        max={1.25}
                        step={0.05}
                        value={speed}
                        onChange={(e) => setSpeed(Number(e.target.value))}
                        className="mt-2 w-full accent-[#111111] cursor-pointer"
                      />
                      <div className="mt-1 flex justify-between font-mono-tech text-xs text-[#737373]">
                        <span>0.85x</span>
                        <span>1.00x</span>
                        <span>1.25x</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="studio-pause" className="text-sm font-medium text-[#111111]">
                          Ngắt nghỉ giữa câu
                        </label>
                        <span className="font-mono-tech text-xs font-semibold text-[#111111]">
                          {pauseMs}ms
                        </span>
                      </div>
                      <input
                        id="studio-pause"
                        type="range"
                        min={250}
                        max={800}
                        step={50}
                        value={pauseMs}
                        onChange={(e) => setPauseMs(Number(e.target.value))}
                        className="mt-2 w-full accent-[#111111] cursor-pointer"
                      />
                      <div className="mt-1 flex justify-between font-mono-tech text-xs text-[#737373]">
                        <span>250ms</span>
                        <span>400ms</span>
                        <span>800ms</span>
                      </div>
                    </div>
                  </div>

                  {/* Pronunciation Dictionary */}
                  <div className="pt-4 border-t border-[#E5E5E5] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#111111]">
                        Từ điển phát âm ngành ({rules.length})
                      </span>
                      <span className="text-xs text-[#737373] whitespace-nowrap">
                        Từ viết → Cách đọc
                      </span>
                    </div>

                    <form
                      onSubmit={handleAddPronunciationRule}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                    >
                      <input
                        type="text"
                        value={newRuleSource}
                        onChange={(e) => setNewRuleSource(e.target.value)}
                        placeholder="Từ viết (VD: CapCut)"
                        className="sm:col-span-5 bg-[#FAFAFA] border border-[#E5E5E5] focus:border-[#111111] focus:bg-white rounded px-3 py-2 text-sm text-[#111111] outline-none"
                      />
                      <input
                        type="text"
                        value={newRuleSpoken}
                        onChange={(e) => setNewRuleSpoken(e.target.value)}
                        placeholder="Cách đọc (VD: cáp cắt)"
                        className="sm:col-span-5 bg-[#FAFAFA] border border-[#E5E5E5] focus:border-[#111111] focus:bg-white rounded px-3 py-2 text-sm text-[#111111] outline-none"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 inline-flex items-center justify-center gap-1 bg-[#111111] hover:bg-[#262626] text-white text-sm font-medium px-3 py-2 rounded cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Thêm</span>
                      </button>
                    </form>

                    {rules.length > 0 && (
                      <div className="border border-[#E5E5E5] rounded divide-y divide-[#E5E5E5]">
                        {rules.map((rule) => (
                          <div
                            key={rule.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-tech font-medium text-[#111111] truncate">
                                {rule.source}
                              </span>
                              <span className="text-[#737373]" aria-hidden="true">
                                →
                              </span>
                              <span className="text-[#737373] truncate">{rule.spoken}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveRule(rule.id)}
                              aria-label={`Xóa quy tắc ${rule.source}`}
                              className="text-[#737373] hover:text-[#C81E1E] p-1 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (58% -> 7/12): Airy Sentence Queue */}
        <section
          aria-label="Danh sách câu dựng giọng nói"
          className={`${
            mobileTab === 'sentences' ? 'flex' : 'hidden'
          } lg:flex lg:col-span-7 flex-col bg-[#FAFAFA] min-h-[540px]`}
        >
          {/* Minimalist Sentence Toolbar */}
          <div className="border-b border-[#E5E5E5] bg-white px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  Boolean(batchProgress) ||
                  sentences.length === 0 ||
                  pendingSentences.length === 0 ||
                  fairUseQuota.level === 'exceeded'
                }
                onClick={handleSynthesizeAllPending}
                className="inline-flex items-center justify-center bg-[#C81E1E] hover:bg-[#A51616] disabled:bg-[#E5E5E5] disabled:text-[#737373] disabled:cursor-not-allowed text-white text-sm font-semibold px-3.5 sm:px-4 py-2 rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  {batchProgress
                    ? `Đang tạo ${batchProgress.current}/${batchProgress.total}...`
                    : `Tạo tất cả (${pendingSentences.length})`}
                </span>
              </button>

              <button
                type="button"
                disabled={
                  sentences.length === 0 || readySentences.length === 0 || Boolean(batchProgress)
                }
                onClick={handleTogglePlayAll}
                className={`inline-flex items-center justify-center gap-1.5 border text-sm font-medium px-3 sm:px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                  sentences.length === 0 || readySentences.length === 0 || Boolean(batchProgress)
                    ? 'border-[#E5E5E5] bg-white text-[#737373]/45 cursor-not-allowed'
                    : isPlayingAll
                      ? 'border-[#111111] bg-[#111111] text-white cursor-pointer'
                      : 'border-[#E5E5E5] bg-white hover:border-[#111111] text-[#111111] cursor-pointer'
                }`}
              >
                {isPlayingAll ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Dừng nghe</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Nghe toàn bài</span>
                  </>
                )}
              </button>
            </div>

            <div className="font-mono-tech text-xs text-[#737373] whitespace-nowrap">
              {readySentences.length}/{sentences.length} câu sẵn sàng
            </div>
          </div>

          {/* Spacious Sentence Cards */}
          <div className="flex-1 p-5 sm:p-6 space-y-3.5">
            {sentences.length === 0 ? (
              <div className="border border-[#E5E5E5] rounded bg-white p-10 text-center">
                <p className="type-body text-[#737373] max-w-md mx-auto">
                  Nhập hoặc dán kịch bản vào ô bên trái, sau đó bấm{' '}
                  <strong className="font-semibold text-[#111111]">Tách câu</strong> để bắt đầu.
                </p>
              </div>
            ) : (
              sentences.map((sentence, idx) => (
                <SentenceRow
                  key={sentence.id}
                  index={idx}
                  sentence={sentence}
                  isPlaying={playingSentenceId === sentence.id}
                  isQuotaExceeded={fairUseQuota.level === 'exceeded'}
                  disableDelete={sentences.length <= 1 && sentence.text.trim() === ''}
                  onChangeText={handleChangeSentenceText}
                  onSynthesizeOne={(id) => {
                    void synthesizeSingleById(id);
                  }}
                  onTogglePlay={handleTogglePlaySingle}
                  onInsertBelow={handleInsertSentenceBelow}
                  onDelete={handleDeleteSentence}
                />
              ))
            )}
          </div>
        </section>
      </main>

      {/* Clean Bottom Export Dock */}
      <ExportDock
        readyCount={readySentences.length}
        totalCount={sentences.length}
        totalReadyDurationSec={totalReadyDurationSec}
        isExporting={isExporting}
        isSimulatedMode={!apiConnected}
        onExportWav={() => {
          void handleExportWav();
        }}
        onExportMp3={() => {
          void handleExportMp3();
        }}
        onExportSrt={handleExportSrt}
        onExportBundle={() => {
          void handleExportBundle();
        }}
      />

      {/* Fair Use Exceeded Modal */}
      {quotaModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fair-use-modal-title"
          className="fixed inset-0 z-50 bg-[#111111]/55 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E5E5] rounded p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="type-kicker text-[#C81E1E]">Đạt hạn mức 300 phút / tháng</div>
              <button
                type="button"
                onClick={() => setQuotaModalOpen(false)}
                aria-label="Đóng thông báo"
                className="text-[#737373] hover:text-[#111111] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 id="fair-use-modal-title" className="mt-2.5 type-subdisplay text-[#111111]">
              Chuyển sang Phòng Thu Đám Mây Độc Lập miễn phí
            </h2>

            <p className="mt-2.5 type-body text-[#737373]">
              Web Studio dùng chung áp dụng Fair Use 300 phút/tháng để giữ tốc độ ổn định. Với nhu
              cầu sản xuất sách nói hoặc đa kênh lớn, bạn được kích hoạt miễn phí{' '}
              <strong className="text-[#111111]">Phòng Thu Đám Mây Độc Lập</strong> chạy bằng mô
              hình giọng chính chủ của riêng bạn.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <a
                href={SUPPORT_ZALO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white text-sm font-semibold px-4 py-2.5 rounded transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Nhắn Zalo kích hoạt ngay</span>
              </a>
              <button
                type="button"
                onClick={() => setQuotaModalOpen(false)}
                className="border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-sm font-medium px-4 py-2.5 rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Action Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 right-4 sm:right-6 z-50 bg-[#111111] text-white rounded px-4 py-2.5 text-sm font-medium max-w-sm"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default StudioPage;

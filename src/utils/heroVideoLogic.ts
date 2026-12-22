export interface HeroVideoCaption {
  startSec: number;
  endSec: number;
  text: string;
}

export interface ParsedVideoSource {
  kind: 'youtube' | 'vimeo' | 'direct' | 'none';
  src: string;
}

export function clampVideoTime(timeSec: number, durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return 0;
  }
  if (!Number.isFinite(timeSec) || timeSec <= 0) {
    return 0;
  }
  return Math.min(timeSec, durationSec);
}

export function computeVideoProgressPct(
  currentTimeSec: number,
  durationSec: number
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return 0;
  }
  const clamped = clampVideoTime(currentTimeSec, durationSec);
  return Math.round((clamped / durationSec) * 10000) / 100;
}

export function resolveActiveCaption(
  captions: readonly HeroVideoCaption[],
  currentTimeSec: number
): HeroVideoCaption | null {
  if (!captions.length || !Number.isFinite(currentTimeSec) || currentTimeSec < 0) {
    return null;
  }

  for (const cue of captions) {
    if (currentTimeSec >= cue.startSec && currentTimeSec < cue.endSec) {
      return cue;
    }
  }

  const lastCue = captions[captions.length - 1];
  if (lastCue && currentTimeSec === lastCue.endSec) {
    return lastCue;
  }

  return null;
}

export function parseVideoEmbedUrl(rawUrl: string): ParsedVideoSource {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { kind: 'none', src: '' };
  }

  // Match youtube.com/watch?v=ID, youtu.be/ID, youtube.com/embed/ID, youtube.com/shorts/ID
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  if (ytMatch) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1`,
    };
  }

  // Match vimeo.com/ID or player.vimeo.com/video/ID
  const vimeoMatch = trimmed.match(
    /(?:player\.)?vimeo\.com\/(?:video\/)?(\d{5,15})/i
  );
  if (vimeoMatch) {
    return {
      kind: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`,
    };
  }

  return { kind: 'direct', src: trimmed };
}

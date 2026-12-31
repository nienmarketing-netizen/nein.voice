import { PREVIEW_STUDIO_TOKEN } from '../utils/previewHost';
import { estimateDurationSeconds } from './studioLogic';
import { StudioRenderResult, StudioSession, VoiceStyleId } from './types';

const SAMPLE_RATE = 48_000;

export const GPU_PREWARM_COOLDOWN_MS = 100_000;

export function getStudioApiUrl(): string {
  const raw = import.meta.env?.VITE_STUDIO_API_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function isStudioApiConnected(): boolean {
  return getStudioApiUrl().length > 0;
}

export function resolveStudioWarmUrl(apiUrl: string): string {
  const cleaned = String(apiUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const base = cleaned.replace(/\/synthesize$/i, '').replace(/\/+$/, '');
  return base ? `${base}/warm` : '';
}

export function resolveStudioSynthesizeUrl(apiUrl: string): string {
  const cleaned = String(apiUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const base = cleaned.replace(/\/synthesize$/i, '').replace(/\/+$/, '');
  return base ? `${base}/synthesize` : '';
}

export function parseSynthesizeDurationHeader(headers: Pick<Headers, 'get'>): number | null {
  const candidates = [headers.get('X-Duration-Seconds'), headers.get('x-audio-duration')];
  for (const raw of candidates) {
    if (raw === null || raw === undefined) continue;
    const trimmed = String(raw).trim();
    if (!trimmed) continue;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return null;
}

export function extractSynthesizeErrorMessage(payload: unknown, status: number): string {
  const fallback = `Máy chủ tạo giọng phản hồi lỗi (${status}).`;
  if (!payload || typeof payload !== 'object') {
    return fallback;
  }

  const record = payload as { detail?: unknown; error?: unknown };

  if (typeof record.detail === 'string' && record.detail.trim().length > 0) {
    return record.detail.trim();
  }

  if (Array.isArray(record.detail)) {
    const messages = record.detail
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object' && 'msg' in item) {
          const msg = (item as { msg?: unknown }).msg;
          return typeof msg === 'string' ? msg.trim() : '';
        }
        return '';
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join('; ');
    }
  }

  if (typeof record.error === 'string' && record.error.trim().length > 0) {
    return record.error.trim();
  }

  return fallback;
}

export interface GpuPrewarmGuardInput {
  rawScript: string;
  session: Pick<StudioSession, 'signedToken' | 'clientId' | 'orderCode' | 'isPreview' | 'isAdmin' | 'voiceReady'> | null;
  apiUrl: string;
  isPreviewHost: boolean;
  lastGpuActivityAt: number;
  now: number;
  cooldownMs?: number;
}

export function shouldTriggerGpuPrewarm(input: GpuPrewarmGuardInput): boolean {
  const {
    rawScript,
    session,
    apiUrl,
    isPreviewHost,
    lastGpuActivityAt,
    now,
    cooldownMs = GPU_PREWARM_COOLDOWN_MS,
  } = input;

  if (!rawScript || rawScript.trim().length === 0) return false;
  if (isPreviewHost) return false;
  if (!session || session.isPreview) return false;

  const signedToken = typeof session.signedToken === 'string' ? session.signedToken.trim() : '';
  if (!signedToken || signedToken === PREVIEW_STUDIO_TOKEN) return false;

  if (session.voiceReady === false && !session.isAdmin) return false;

  if (!resolveStudioWarmUrl(apiUrl)) return false;

  if (lastGpuActivityAt > 0 && now - lastGpuActivityAt < cooldownMs) {
    return false;
  }

  return true;
}

export interface PrewarmStudioGpuParams {
  apiUrl: string;
  token: string;
  clientId?: string;
  orderCode: string;
  fetchImpl?: typeof fetch;
}

export function fireStudioGpuPrewarm(params: PrewarmStudioGpuParams): boolean {
  const warmUrl = resolveStudioWarmUrl(params.apiUrl);
  if (!warmUrl) return false;

  const fetcher = params.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetcher) return false;

  void Promise.resolve()
    .then(() =>
      fetcher(warmUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token: params.token,
          clientId: params.clientId,
          orderCode: params.orderCode,
        }),
      })
    )
    .catch(() => {});

  return true;
}

export interface SynthesizeSentenceParams {
  orderCode: string;
  clientId?: string;
  token: string;
  text: string;
  voiceStyleId: VoiceStyleId;
  speed: number;
}

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Đóng gói mảng mẫu PCM 16-bit mono thành file .WAV 48kHz chuẩn RIFF/WAVE.
 */
export function encodePcm16MonoWav(samples: Int16Array, sampleRate = SAMPLE_RATE): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAsciiString(view, 8, 'WAVE');

  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Sinh tệp .WAV mô phỏng 48kHz mono có nhịp âm mềm tượng trưng theo độ dài câu & sắc thái giọng
 * giúp trình duyệt phát nghe và tải xuống thật ở chế độ MVP Frontend (khi chưa nối GPU Modal).
 */
function generateSimulatedVoiceWav(
  text: string,
  durationSec: number,
  voiceStyleId: VoiceStyleId
): Blob {
  const safeDuration = Math.max(0.6, Math.min(45, durationSec));
  const totalSamples = Math.round(safeDuration * SAMPLE_RATE);
  const samples = new Int16Array(totalSamples);

  const baseFreq =
    voiceStyleId === 'storytelling' ? 148 : voiceStyleId === 'sales_energetic' ? 210 : 176;

  // Deterministic syllable rhythm derived from character count and punctuation
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const wordCount = Math.max(1, words.length);
  const samplesPerWord = totalSamples / wordCount;
  const fadeSamples = Math.min(Math.round(SAMPLE_RATE * 0.025), Math.floor(totalSamples / 4));

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const wordIdx = Math.min(wordCount - 1, Math.floor(i / samplesPerWord));
    const localPos = (i - wordIdx * samplesPerWord) / samplesPerWord;

    // Gentle syllable envelope: warm vowel core + tiny breath gap between words
    const syllableGate =
      localPos > 0.84 ? 0.08 : Math.sin(Math.min(1, localPos / 0.84) * Math.PI);

    // Subtle intonation contour per word based on Vietnamese text hash
    const wordStr = words[wordIdx] || '';
    const charSeed = wordStr.charCodeAt(0) || 65;
    const pitchFactor = 0.92 + ((charSeed % 11) / 10) * 0.18;
    const f0 = baseFreq * pitchFactor;

    // Soft warm harmonic blend (fundamental + subtle 2nd & 3rd harmonics, low amplitude ~ -16 LUFS feel)
    const wave =
      Math.sin(2 * Math.PI * f0 * t) * 0.65 +
      Math.sin(2 * Math.PI * f0 * 2 * t) * 0.24 +
      Math.sin(2 * Math.PI * f0 * 3 * t) * 0.11;

    // Smooth global fade-in / fade-out to avoid click artifacts
    let edgeGain = 1;
    if (i < fadeSamples) {
      edgeGain = i / fadeSamples;
    } else if (i > totalSamples - fadeSamples) {
      edgeGain = (totalSamples - i) / fadeSamples;
    }

    const amplitude = 0.17 * syllableGate * edgeGain;
    samples[i] = Math.max(-32767, Math.min(32767, Math.round(wave * amplitude * 32767)));
  }

  return encodePcm16MonoWav(samples, SAMPLE_RATE);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Lớp adapter thống nhất:
 * - Có VITE_STUDIO_API_URL: gọi POST ${resolveStudioSynthesizeUrl(apiUrl)}
 * - Chưa có VITE_STUDIO_API_URL: chạy mô phỏng PCM .WAV 48kHz nhẹ (~600ms)
 */
export async function synthesizeSentence(
  params: SynthesizeSentenceParams
): Promise<StudioRenderResult> {
  const apiUrl = getStudioApiUrl();
  const synthesizeUrl = resolveStudioSynthesizeUrl(apiUrl);
  const estimatedSec = estimateDurationSeconds(params.text, params.speed);

  if (synthesizeUrl) {
    const response = await fetch(synthesizeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        orderCode: params.orderCode,
        clientId: params.clientId,
        token: params.token,
        text: params.text,
        voiceStyleId: params.voiceStyleId,
        speed: params.speed,
      }),
    });

    if (!response.ok) {
      let errPayload: unknown = null;
      try {
        errPayload = await response.json();
      } catch {
        // Keep null payload to fall back to HTTP status message
      }
      throw new Error(extractSynthesizeErrorMessage(errPayload, response.status));
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        durationSec?: number;
        error?: string;
      };
      if (!data.audioBase64) {
        throw new Error(data.error || 'Phản hồi API không chứa dữ liệu âm thanh.');
      }
      const audioBlob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const headerDuration = parseSynthesizeDurationHeader(response.headers);
      const durationSec =
        typeof data.durationSec === 'number' && data.durationSec > 0
          ? Math.round(data.durationSec * 100) / 100
          : headerDuration !== null
            ? headerDuration
            : estimatedSec;
      return {
        audioBlob,
        durationSec,
        simulated: false,
      };
    }

    const audioBlob = await response.blob();
    const headerDuration = parseSynthesizeDurationHeader(response.headers);
    const durationSec = headerDuration !== null ? headerDuration : estimatedSec;

    return {
      audioBlob,
      durationSec,
      simulated: false,
    };
  }

  // MVP Frontend Simulation Mode (~600ms gentle latency)
  await new Promise((resolve) => window.setTimeout(resolve, 600));
  const durationSec = Math.max(0.8, estimatedSec);
  const audioBlob = generateSimulatedVoiceWav(params.text, durationSec, params.voiceStyleId);

  return {
    audioBlob,
    durationSec,
    simulated: true,
  };
}

interface ParsedWav {
  sampleRate: number;
  samples: Int16Array;
}

async function decodeBlobToPcm16Mono(blob: Blob): Promise<ParsedWav> {
  const buffer = await blob.arrayBuffer();
  const view = new DataView(buffer);

  // Fast path: standard RIFF/WAVE PCM16 parser
  if (
    buffer.byteLength >= 44 &&
    view.getUint32(0, false) === 0x52494646 && // "RIFF"
    view.getUint32(8, false) === 0x57415645 // "WAVE"
  ) {
    let offset = 12;
    let sampleRate = SAMPLE_RATE;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 8 <= buffer.byteLength) {
      const chunkId = view.getUint32(offset, false);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 0x666d7420) {
        // "fmt "
        numChannels = view.getUint16(offset + 10, true);
        sampleRate = view.getUint32(offset + 12, true);
        bitsPerSample = view.getUint16(offset + 22, true);
      } else if (chunkId === 0x64617461) {
        // "data"
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, buffer.byteLength - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (dataOffset > 0 && bitsPerSample === 16 && numChannels >= 1) {
      const frameCount = Math.floor(dataSize / (2 * numChannels));
      const mono = new Int16Array(frameCount);
      for (let i = 0; i < frameCount; i++) {
        let sum = 0;
        for (let ch = 0; ch < numChannels; ch++) {
          sum += view.getInt16(dataOffset + (i * numChannels + ch) * 2, true);
        }
        mono[i] = Math.round(sum / numChannels);
      }
      return { sampleRate, samples: mono };
    }
  }

  // Fallback: browser Web Audio API decoding for non-PCM or compressed audio blobs
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Trình duyệt không hỗ trợ ghép định dạng âm thanh này.');
  }

  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const channelData = decoded.getChannelData(0);
    const mono = new Int16Array(channelData.length);
    for (let i = 0; i < channelData.length; i++) {
      const s = Math.max(-1, Math.min(1, channelData[i]));
      mono[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
    return { sampleRate: decoded.sampleRate, samples: mono };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

function resampleLinear(samples: Int16Array, fromRate: number, toRate: number): Int16Array {
  if (fromRate === toRate || samples.length === 0) return samples;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcIdx = i * ratio;
    const left = Math.floor(srcIdx);
    const right = Math.min(samples.length - 1, left + 1);
    const frac = srcIdx - left;
    out[i] = Math.round(samples[left] * (1 - frac) + samples[right] * frac);
  }
  return out;
}

/**
 * Ghép tất cả các câu âm thanh đã tạo thành 1 mảng PCM 16-bit mono 48kHz duy nhất
 * kèm khoảng nghỉ pauseMs (dùng chung cho cả .WAV và .MP3).
 */
export async function mergeSentenceAudioToPcm16(
  blobs: Blob[],
  pauseMs: number
): Promise<{ sampleRate: number; samples: Int16Array }> {
  if (!blobs.length) {
    throw new Error('Chưa có câu âm thanh nào để ghép file.');
  }

  const decodedList = await Promise.all(blobs.map((blob) => decodeBlobToPcm16Mono(blob)));
  const targetRate = SAMPLE_RATE;
  const pauseSamples = Math.max(0, Math.round((Math.max(0, pauseMs) / 1000) * targetRate));

  const normalizedSegments = decodedList.map((seg) =>
    resampleLinear(seg.samples, seg.sampleRate, targetRate)
  );

  const totalLength = normalizedSegments.reduce(
    (sum, seg, idx) => sum + seg.length + (idx < normalizedSegments.length - 1 ? pauseSamples : 0),
    0
  );

  const merged = new Int16Array(totalLength);
  let writeOffset = 0;
  for (let i = 0; i < normalizedSegments.length; i++) {
    const segment = normalizedSegments[i];
    merged.set(segment, writeOffset);
    writeOffset += segment.length;
    if (i < normalizedSegments.length - 1) {
      writeOffset += pauseSamples; // Already zero-filled silence
    }
  }

  return { sampleRate: targetRate, samples: merged };
}

/**
 * Ghép tất cả các câu .WAV đã tạo thành 1 file .WAV 48kHz hoàn chỉnh kèm khoảng nghỉ pauseMs.
 */
export async function mergeSentenceWavsToBlob(blobs: Blob[], pauseMs: number): Promise<Blob> {
  const { sampleRate, samples } = await mergeSentenceAudioToPcm16(blobs, pauseMs);
  return encodePcm16MonoWav(samples, sampleRate);
}

/**
 * Nén mảng mẫu PCM 16-bit mono thành file .MP3 thật chuẩn audio/mpeg (192kbps mặc định)
 * thông qua dynamic import `@breezystack/lamejs` để tách thành chunk riêng.
 */
export async function encodePcm16MonoMp3(
  samples: Int16Array,
  sampleRate = SAMPLE_RATE,
  kbps = 192
): Promise<Blob> {
  const lameModule = await import('@breezystack/lamejs');
  const Mp3EncoderCtor =
    lameModule.Mp3Encoder ||
    (lameModule as unknown as { default?: { Mp3Encoder?: typeof lameModule.Mp3Encoder } }).default
      ?.Mp3Encoder;

  if (!Mp3EncoderCtor) {
    throw new Error('Không thể khởi tạo bộ nén MP3.');
  }

  const encoder = new Mp3EncoderCtor(1, sampleRate, kbps);
  const blockSize = 1152;
  const mp3Chunks: Uint8Array<ArrayBuffer>[] = [];

  for (let i = 0; i < samples.length; i += blockSize) {
    const chunk = samples.subarray(i, Math.min(i + blockSize, samples.length));
    const encoded = encoder.encodeBuffer(chunk);
    if (encoded.length > 0) {
      mp3Chunks.push(new Uint8Array(encoded));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Chunks.push(new Uint8Array(tail));
  }

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function computeCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Đóng gói nhiều tệp thành 1 file .ZIP chuẩn PKZIP (STORE method=0 kèm CRC32 & UTF-8 flag),
 * tương thích 100% macOS Finder, Windows Explorer và ứng dụng Tệp trên iOS.
 */
export function createUncompressedZipBlob(
  entries: Array<{ name: string; data: Uint8Array }>
): Blob {
  const textEncoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime(new Date());

  const prepared = entries.map((entry) => {
    const cleanName = entry.name.replace(/^\/+/, '');
    const nameBytes = textEncoder.encode(cleanName);
    const data = entry.data;
    const crc32 = computeCrc32(data);
    return {
      nameBytes,
      data,
      crc32,
      localHeaderOffset: 0,
    };
  });

  let localSectionSize = 0;
  let centralDirectorySize = 0;
  for (const item of prepared) {
    item.localHeaderOffset = localSectionSize;
    localSectionSize += 30 + item.nameBytes.length + item.data.length;
    centralDirectorySize += 46 + item.nameBytes.length;
  }

  const eocdSize = 22;
  const totalSize = localSectionSize + centralDirectorySize + eocdSize;
  const outBuffer = new ArrayBuffer(totalSize);
  const outBytes = new Uint8Array(outBuffer);
  const view = new DataView(outBuffer);

  // 1. Local file headers + raw file payloads (STORE method = 0)
  let offset = 0;
  for (const item of prepared) {
    view.setUint32(offset, 0x04034b50, true); // PK\x03\x04
    view.setUint16(offset + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(offset + 6, 0x0800, true); // General purpose bit flag: UTF-8 filename
    view.setUint16(offset + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc32, true);
    view.setUint32(offset + 18, item.data.length, true); // Compressed size
    view.setUint32(offset + 22, item.data.length, true); // Uncompressed size
    view.setUint16(offset + 26, item.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true); // Extra field length
    outBytes.set(item.nameBytes, offset + 30);
    offset += 30 + item.nameBytes.length;
    outBytes.set(item.data, offset);
    offset += item.data.length;
  }

  // 2. Central directory headers
  const centralDirOffset = offset;
  for (const item of prepared) {
    view.setUint32(offset, 0x02014b50, true); // PK\x01\x02
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed to extract
    view.setUint16(offset + 8, 0x0800, true); // General purpose bit flag: UTF-8
    view.setUint16(offset + 10, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc32, true);
    view.setUint32(offset + 20, item.data.length, true); // Compressed size
    view.setUint32(offset + 24, item.data.length, true); // Uncompressed size
    view.setUint16(offset + 28, item.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true); // Extra field length
    view.setUint16(offset + 32, 0, true); // File comment length
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal file attributes
    view.setUint32(offset + 38, 0, true); // External file attributes
    view.setUint32(offset + 42, item.localHeaderOffset, true);
    outBytes.set(item.nameBytes, offset + 46);
    offset += 46 + item.nameBytes.length;
  }

  // 3. End of central directory record (EOCD)
  view.setUint32(offset, 0x06054b50, true); // PK\x05\x06
  view.setUint16(offset + 4, 0, true); // Disk number
  view.setUint16(offset + 6, 0, true); // Disk where central directory starts
  view.setUint16(offset + 8, prepared.length, true); // Entries on this disk
  view.setUint16(offset + 10, prepared.length, true); // Total entries
  view.setUint32(offset + 12, centralDirectorySize, true);
  view.setUint32(offset + 16, centralDirOffset, true);
  view.setUint16(offset + 20, 0, true); // Comment length

  return new Blob([outBytes], { type: 'application/zip' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

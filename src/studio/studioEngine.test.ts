import test from 'node:test';
import assert from 'node:assert/strict';
import { PREVIEW_STUDIO_TOKEN } from '../utils/previewHost';
import {
  createUncompressedZipBlob,
  encodePcm16MonoMp3,
  encodePcm16MonoWav,
  extractSynthesizeErrorMessage,
  fireStudioGpuPrewarm,
  GPU_PREWARM_COOLDOWN_MS,
  mergeSentenceAudioToPcm16,
  parseSynthesizeDurationHeader,
  resolveStudioSynthesizeUrl,
  resolveStudioWarmUrl,
  shouldTriggerGpuPrewarm,
} from './studioEngine';

function createSineWavePcm16(durationSec: number, sampleRate = 48_000, freqHz = 220): Int16Array {
  const length = Math.round(durationSec * sampleRate);
  const samples = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 0.3 * 32767);
  }
  return samples;
}

function findBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

test('encodePcm16MonoMp3 produces real MPEG MP3 bytes (valid frame sync, non-empty, not RIFF)', async () => {
  const pcm = createSineWavePcm16(0.5, 48_000, 220);
  const mp3Blob = await encodePcm16MonoMp3(pcm, 48_000, 192);

  assert.equal(mp3Blob.type, 'audio/mpeg');
  const bytes = new Uint8Array(await mp3Blob.arrayBuffer());
  assert.ok(bytes.length > 1000, `Expected non-trivial MP3 size, got ${bytes.length} bytes`);

  // Must NEVER be a renamed RIFF/WAVE file
  const headerAscii = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  assert.notEqual(headerAscii, 'RIFF');

  // Verify valid MPEG audio frame sync (11-bit sync word: 0xFF followed by top 3 bits 111)
  let hasValidFrameSync = false;
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      hasValidFrameSync = true;
      break;
    }
  }
  assert.equal(hasValidFrameSync, true, 'Expected at least one valid MPEG frame sync header');
});

test('mergeSentenceAudioToPcm16 and createUncompressedZipBlob package WAV + MP3 + SRT in valid PKZIP archive', async () => {
  const seg1 = createSineWavePcm16(0.2, 48_000, 200);
  const seg2 = createSineWavePcm16(0.25, 48_000, 260);
  const wav1 = encodePcm16MonoWav(seg1, 48_000);
  const wav2 = encodePcm16MonoWav(seg2, 48_000);

  const pauseMs = 400;
  const merged = await mergeSentenceAudioToPcm16([wav1, wav2], pauseMs);
  assert.equal(merged.sampleRate, 48_000);
  const expectedPauseSamples = Math.round((pauseMs / 1000) * 48_000);
  assert.equal(merged.samples.length, seg1.length + expectedPauseSamples + seg2.length);

  const fullWavBlob = encodePcm16MonoWav(merged.samples, merged.sampleRate);
  const fullMp3Blob = await encodePcm16MonoMp3(merged.samples, merged.sampleRate, 192);
  const srtBytes = new TextEncoder().encode(
    '\uFEFF1\n00:00:00,000 --> 00:00:00,200\nXin chào nein. Voice.\n'
  );

  const wavName = 'nein_voice_vc849201_48khz.wav';
  const mp3Name = 'nein_voice_vc849201_192kbps.mp3';
  const srtName = 'nein_voice_vc849201_capcut.srt';

  const zipBlob = createUncompressedZipBlob([
    { name: wavName, data: new Uint8Array(await fullWavBlob.arrayBuffer()) },
    { name: mp3Name, data: new Uint8Array(await fullMp3Blob.arrayBuffer()) },
    { name: srtName, data: srtBytes },
  ]);

  assert.equal(zipBlob.type, 'application/zip');
  const zipBytes = new Uint8Array(await zipBlob.arrayBuffer());
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);

  // Starts with Local File Header signature PK\x03\x04
  assert.equal(zipBytes[0], 0x50); // P
  assert.equal(zipBytes[1], 0x4b); // K
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  // Contains all 3 entry filenames
  const encoder = new TextEncoder();
  assert.ok(findBytes(zipBytes, encoder.encode(wavName)) >= 0, 'ZIP should contain .wav entry');
  assert.ok(findBytes(zipBytes, encoder.encode(mp3Name)) >= 0, 'ZIP should contain .mp3 entry');
  assert.ok(findBytes(zipBytes, encoder.encode(srtName)) >= 0, 'ZIP should contain .srt entry');

  // Ends with End of Central Directory (EOCD) signature PK\x05\x06 and 3 entries
  const eocdOffset = zipBytes.length - 22;
  assert.ok(eocdOffset > 0);
  assert.equal(zipBytes[eocdOffset], 0x50); // P
  assert.equal(zipBytes[eocdOffset + 1], 0x4b); // K
  assert.equal(zipBytes[eocdOffset + 2], 0x05);
  assert.equal(zipBytes[eocdOffset + 3], 0x06);
  assert.equal(view.getUint16(eocdOffset + 8, true), 3);
  assert.equal(view.getUint16(eocdOffset + 10, true), 3);
});

test('resolveStudioWarmUrl derives /warm from Modal base URL or /synthesize URL', () => {
  assert.equal(resolveStudioWarmUrl(''), '');
  assert.equal(resolveStudioWarmUrl('   '), '');
  assert.equal(
    resolveStudioWarmUrl('https://nein-voice--worker.modal.run'),
    'https://nein-voice--worker.modal.run/warm'
  );
  assert.equal(
    resolveStudioWarmUrl('https://nein-voice--worker.modal.run///'),
    'https://nein-voice--worker.modal.run/warm'
  );
  assert.equal(
    resolveStudioWarmUrl('https://nein-voice--worker.modal.run/synthesize'),
    'https://nein-voice--worker.modal.run/warm'
  );
  assert.equal(
    resolveStudioWarmUrl('https://nein-voice--worker.modal.run/synthesize/'),
    'https://nein-voice--worker.modal.run/warm'
  );
});

test('shouldTriggerGpuPrewarm enforces strict Sync Guard, voiceReady, preview mock, and 100s cooldown rules', () => {
  const baseSession = {
    signedToken: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
    clientId: 'vc849201_nguyen_minh_anh',
    orderCode: 'VC849201',
    isPreview: false,
    isAdmin: false,
    voiceReady: true,
  };
  const baseInput = {
    rawScript: 'Xin chào các bạn hôm nay.',
    session: baseSession,
    apiUrl: 'https://nein-voice--worker.modal.run',
    isPreviewHost: false,
    lastGpuActivityAt: 0,
    now: 200_000,
  };

  assert.equal(GPU_PREWARM_COOLDOWN_MS, 100_000);
  assert.equal(shouldTriggerGpuPrewarm(baseInput), true);

  // Undefined voiceReady (legacy session payload) remains allowed
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, voiceReady: undefined },
    }),
    true
  );

  // voiceReady === false blocks non-admin customers, allows admins
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, voiceReady: false, isAdmin: false },
    }),
    false
  );
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, voiceReady: false, isAdmin: true },
    }),
    true
  );

  // Empty or whitespace-only script is blocked
  assert.equal(shouldTriggerGpuPrewarm({ ...baseInput, rawScript: '' }), false);
  assert.equal(shouldTriggerGpuPrewarm({ ...baseInput, rawScript: '   \n\t  ' }), false);

  // Missing session or signedToken is blocked
  assert.equal(shouldTriggerGpuPrewarm({ ...baseInput, session: null }), false);
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, signedToken: '' },
    }),
    false
  );

  // Preview mock environments / preview tokens are strictly blocked
  assert.equal(shouldTriggerGpuPrewarm({ ...baseInput, isPreviewHost: true }), false);
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, isPreview: true },
    }),
    false
  );
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      session: { ...baseSession, signedToken: PREVIEW_STUDIO_TOKEN },
    }),
    false
  );

  // Empty API URL is blocked
  assert.equal(shouldTriggerGpuPrewarm({ ...baseInput, apiUrl: '' }), false);

  // 100-second cooldown blocks repeats within < 100_000 ms and allows at >= 100_000 ms
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      lastGpuActivityAt: 100_001,
      now: 200_000,
    }),
    false
  );
  assert.equal(
    shouldTriggerGpuPrewarm({
      ...baseInput,
      lastGpuActivityAt: 100_000,
      now: 200_000,
    }),
    true
  );
});

test('fireStudioGpuPrewarm sends POST /warm with exact JSON payload and swallows errors silently', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    throw new Error('Simulated network timeout');
  }) as unknown as typeof fetch;

  const fired = fireStudioGpuPrewarm({
    apiUrl: 'https://nein-voice--worker.modal.run/synthesize',
    token: 'signed.jwt.token',
    clientId: 'vc901234_khach',
    orderCode: 'VC901234',
    fetchImpl: mockFetch,
  });

  assert.equal(fired, true);
  // Let microtask queue settle and ensure no unhandled rejection occurs
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://nein-voice--worker.modal.run/warm');
  assert.equal(calls[0].init?.method, 'POST');
  assert.deepEqual(calls[0].init?.headers, { 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    token: 'signed.jwt.token',
    clientId: 'vc901234_khach',
    orderCode: 'VC901234',
  });
});

test('resolveStudioSynthesizeUrl normalizes trailing slashes and avoids duplicating /synthesize', () => {
  assert.equal(resolveStudioSynthesizeUrl(''), '');
  assert.equal(resolveStudioSynthesizeUrl('   '), '');
  assert.equal(resolveStudioSynthesizeUrl('/synthesize'), '');
  assert.equal(
    resolveStudioSynthesizeUrl('https://nein-voice--worker.modal.run'),
    'https://nein-voice--worker.modal.run/synthesize'
  );
  assert.equal(
    resolveStudioSynthesizeUrl('https://nein-voice--worker.modal.run///'),
    'https://nein-voice--worker.modal.run/synthesize'
  );
  assert.equal(
    resolveStudioSynthesizeUrl('https://nein-voice--worker.modal.run/synthesize'),
    'https://nein-voice--worker.modal.run/synthesize'
  );
  assert.equal(
    resolveStudioSynthesizeUrl('https://nein-voice--worker.modal.run/SYNTHESIZE/'),
    'https://nein-voice--worker.modal.run/synthesize'
  );
});

test('parseSynthesizeDurationHeader prioritizes X-Duration-Seconds, falls back to x-audio-duration, and rejects invalid values', () => {
  // Priority: X-Duration-Seconds wins over x-audio-duration
  const bothHeaders = new Headers({
    'X-Duration-Seconds': '4.326',
    'x-audio-duration': '9.99',
  });
  assert.equal(parseSynthesizeDurationHeader(bothHeaders), 4.33);

  // Fallback to x-audio-duration when X-Duration-Seconds is missing or invalid
  const fallbackOnly = new Headers({ 'x-audio-duration': '3.451' });
  assert.equal(parseSynthesizeDurationHeader(fallbackOnly), 3.45);

  const invalidPrimary = new Headers({
    'X-Duration-Seconds': 'NaN',
    'x-audio-duration': '2.5',
  });
  assert.equal(parseSynthesizeDurationHeader(invalidPrimary), 2.5);

  const zeroPrimary = new Headers({
    'X-Duration-Seconds': '0',
    'x-audio-duration': '1.8',
  });
  assert.equal(parseSynthesizeDurationHeader(zeroPrimary), 1.8);

  // Empty, NaN, zero, negative, Infinity -> null
  assert.equal(parseSynthesizeDurationHeader(new Headers()), null);
  assert.equal(parseSynthesizeDurationHeader(new Headers({ 'X-Duration-Seconds': '' })), null);
  assert.equal(parseSynthesizeDurationHeader(new Headers({ 'X-Duration-Seconds': 'abc' })), null);
  assert.equal(parseSynthesizeDurationHeader(new Headers({ 'X-Duration-Seconds': '-1.5' })), null);
  assert.equal(parseSynthesizeDurationHeader(new Headers({ 'x-audio-duration': '0' })), null);
  assert.equal(
    parseSynthesizeDurationHeader(new Headers({ 'X-Duration-Seconds': 'Infinity' })),
    null
  );
});

test('extractSynthesizeErrorMessage reads FastAPI detail string/array, legacy error, and HTTP fallback', () => {
  // FastAPI detail string
  assert.equal(
    extractSynthesizeErrorMessage({ detail: 'Voice model not found on R2' }, 404),
    'Voice model not found on R2'
  );

  // FastAPI validation detail array [{ msg }]
  assert.equal(
    extractSynthesizeErrorMessage(
      {
        detail: [
          { loc: ['body', 'text'], msg: 'Field required', type: 'missing' },
          { loc: ['body', 'speed'], msg: 'Input should be <= 1.25', type: 'less_than_equal' },
        ],
      },
      422
    ),
    'Field required; Input should be <= 1.25'
  );

  // Legacy error field
  assert.equal(
    extractSynthesizeErrorMessage({ error: 'Token hết hạn.' }, 401),
    'Token hết hạn.'
  );

  // Status fallback for null, empty, or malformed payloads
  assert.equal(extractSynthesizeErrorMessage(null, 500), 'Máy chủ tạo giọng phản hồi lỗi (500).');
  assert.equal(
    extractSynthesizeErrorMessage({ detail: '   ' }, 502),
    'Máy chủ tạo giọng phản hồi lỗi (502).'
  );
  assert.equal(
    extractSynthesizeErrorMessage({ detail: [] }, 422),
    'Máy chủ tạo giọng phản hồi lỗi (422).'
  );
  assert.equal(
    extractSynthesizeErrorMessage('unexpected string', 503),
    'Máy chủ tạo giọng phản hồi lỗi (503).'
  );
});

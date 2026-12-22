import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVideoTime,
  computeVideoProgressPct,
  parseVideoEmbedUrl,
  resolveActiveCaption,
  HeroVideoCaption,
} from './heroVideoLogic';

const SAMPLE_CAPTIONS: HeroVideoCaption[] = [
  { startSec: 0, endSec: 6, text: 'Câu mở đầu demo giọng nói đã huấn luyện.' },
  { startSec: 6, endSec: 12, text: 'Ngắt nhịp chuẩn dấu câu tiếng Việt tự nhiên.' },
  { startSec: 12, endSec: 18, text: 'Sở hữu trọn đời, 0 phí thuê bao hàng tháng.' },
];

test('clampVideoTime bounds negative, NaN, and overflowing values', () => {
  assert.equal(clampVideoTime(-3, 45), 0);
  assert.equal(clampVideoTime(Number.NaN, 45), 0);
  assert.equal(clampVideoTime(12.5, 45), 12.5);
  assert.equal(clampVideoTime(60, 45), 45);
  assert.equal(clampVideoTime(10, 0), 0);
});

test('computeVideoProgressPct returns bounded percentage with 2-decimal precision', () => {
  assert.equal(computeVideoProgressPct(0, 40), 0);
  assert.equal(computeVideoProgressPct(10, 40), 25);
  assert.equal(computeVideoProgressPct(45, 40), 100);
  assert.equal(computeVideoProgressPct(5, 0), 0);
});

test('resolveActiveCaption selects the right cue for timestamps and boundaries', () => {
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, 0)?.text, SAMPLE_CAPTIONS[0].text);
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, 5.9)?.text, SAMPLE_CAPTIONS[0].text);
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, 6)?.text, SAMPLE_CAPTIONS[1].text);
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, 18)?.text, SAMPLE_CAPTIONS[2].text);
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, 20), null);
  assert.equal(resolveActiveCaption(SAMPLE_CAPTIONS, -1), null);
  assert.equal(resolveActiveCaption([], 3), null);
});

test('parseVideoEmbedUrl handles YouTube, Vimeo, direct MP4, and empty URLs', () => {
  assert.deepEqual(parseVideoEmbedUrl(''), { kind: 'none', src: '' });
  assert.deepEqual(parseVideoEmbedUrl('   '), { kind: 'none', src: '' });

  assert.deepEqual(
    parseVideoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    {
      kind: 'youtube',
      src: 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1',
    }
  );

  assert.deepEqual(parseVideoEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=12'), {
    kind: 'youtube',
    src: 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1',
  });

  assert.deepEqual(parseVideoEmbedUrl('https://vimeo.com/123456789'), {
    kind: 'vimeo',
    src: 'https://player.vimeo.com/video/123456789?autoplay=1',
  });

  assert.deepEqual(parseVideoEmbedUrl('/video/hero-demo-voice.mp4'), {
    kind: 'direct',
    src: '/video/hero-demo-voice.mp4',
  });
});

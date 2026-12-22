import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPARISON_SLIDES,
  COMPARISON_SUMMARY_METRICS,
  clampSlideIndex,
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
  resolveSwipeDirection,
} from './comparisonCarouselLogic';

test('Comparison carousel slide index helpers wrap and clamp safely', () => {
  assert.equal(clampSlideIndex(-2, 5), 0);
  assert.equal(clampSlideIndex(0, 5), 0);
  assert.equal(clampSlideIndex(4, 5), 4);
  assert.equal(clampSlideIndex(9, 5), 4);
  assert.equal(clampSlideIndex(Number.NaN, 5), 0);

  assert.equal(getNextSlideIndex(0, 5), 1);
  assert.equal(getNextSlideIndex(4, 5), 0);
  assert.equal(getPrevSlideIndex(0, 5), 4);
  assert.equal(getPrevSlideIndex(2, 5), 1);
  assert.equal(getNextSlideIndex(0, 0), 0);
  assert.equal(getPrevSlideIndex(0, 0), 0);
});

test('Slide counter formats zero-padded monospace label', () => {
  assert.equal(formatSlideCounter(0, 5), '01 / 05');
  assert.equal(formatSlideCounter(2, 5), '03 / 05');
  assert.equal(formatSlideCounter(4, 5), '05 / 05');
  assert.equal(formatSlideCounter(99, 5), '05 / 05');
});

test('Touch swipe detection distinguishes horizontal swipes from taps and vertical scroll', () => {
  // Left swipe -> next slide
  assert.equal(resolveSwipeDirection(260, 400, 180, 412), 'next');
  // Right swipe -> previous slide
  assert.equal(resolveSwipeDirection(120, 400, 210, 405), 'prev');
  // Too short -> ignore
  assert.equal(resolveSwipeDirection(200, 400, 170, 402), null);
  // Primarily vertical scroll -> ignore
  assert.equal(resolveSwipeDirection(200, 400, 140, 290), null);
  // Exact diagonal -> ignore
  assert.equal(resolveSwipeDirection(200, 400, 140, 340), null);
});

test('Comparison carousel has 5 criteria and contains zero internal or ads-sensitive terms', () => {
  assert.equal(COMPARISON_SLIDES.length, 5);
  assert.equal(COMPARISON_SUMMARY_METRICS.length, 4);

  const allText = [
    ...COMPARISON_SLIDES.flatMap((s) => [
      s.number,
      s.tabLabel,
      s.freeTool.title,
      s.freeTool.summary,
      s.freeTool.statusLabel,
      s.freeTool.meterLabel,
      s.elevenLabs.title,
      s.elevenLabs.summary,
      s.elevenLabs.statusLabel,
      s.elevenLabs.meterLabel,
      s.spotlightTitle,
      s.spotlightSummary,
    ]),
    ...COMPARISON_SUMMARY_METRICS.flatMap((m) => [m.highlight, m.detail]),
  ]
    .join(' ')
    .toLowerCase();

  const bannedTerms = [
    'lora',
    'vieneu',
    'colab',
    'ai đạo diễn',
    'giả giọng',
    'fake giọng',
    'deepfake',
  ];

  for (const banned of bannedTerms) {
    assert.equal(
      allText.includes(banned),
      false,
      `Found banned term "${banned}" in ComparisonCarousel copy`
    );
  }
});

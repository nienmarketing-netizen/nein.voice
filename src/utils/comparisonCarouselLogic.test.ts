import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGES } from '../config';
import {
  ANNUAL_COST_COMPARISON,
  COMPARISON_SLIDES,
  COMPARISON_SUMMARY_METRICS,
  ELEVENLABS_CREATOR_ANNUAL_VND,
  clampSlideIndex,
  computeAnnualCostComparison,
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
  resolveSwipeDirection,
} from './comparisonCarouselLogic';
import { formatVnd } from './voiceLabLogic';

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

test('Slide 01 annual cost comparison is default and dynamically matches PACKAGES.GOI_TRON_GOI.totalPrice with zero legacy prices', () => {
  const expectedTotal = PACKAGES.GOI_TRON_GOI.totalPrice;
  const expectedSavings = ELEVENLABS_CREATOR_ANNUAL_VND - expectedTotal;
  const expectedBarPct = Math.round((expectedTotal / ELEVENLABS_CREATOR_ANNUAL_VND) * 100);
  const expectedSavingsPct = 100 - expectedBarPct;

  assert.equal(COMPARISON_SLIDES[0].id, 'annual-cost');
  assert.equal(COMPARISON_SLIDES[0].number, '01');
  assert.deepEqual(
    COMPARISON_SLIDES.map((s) => ({ id: s.id, number: s.number })),
    [
      { id: 'annual-cost', number: '01' },
      { id: 'voice-data', number: '02' },
      { id: 'vietnamese-tones', number: '03' },
      { id: 'sentence-refine', number: '04' },
      { id: 'capcut-export', number: '05' },
    ]
  );

  assert.equal(expectedTotal, 1_368_000);
  assert.equal(ANNUAL_COST_COMPARISON.neinVoicePrice, expectedTotal);
  assert.equal(ANNUAL_COST_COMPARISON.neinVoicePriceLabel, formatVnd(expectedTotal));
  assert.equal(ANNUAL_COST_COMPARISON.neinVoicePriceLabel, '1.368.000đ');
  assert.equal(ANNUAL_COST_COMPARISON.savingsAmount, expectedSavings);
  assert.equal(ANNUAL_COST_COMPARISON.savingsAmountLabel, '5.364.000đ');
  assert.equal(ANNUAL_COST_COMPARISON.neinVoiceBarPct, expectedBarPct);
  assert.equal(ANNUAL_COST_COMPARISON.neinVoiceBarPct, 20);
  assert.equal(ANNUAL_COST_COMPARISON.savingsPct, expectedSavingsPct);
  assert.equal(ANNUAL_COST_COMPARISON.savingsPct, 80);
  assert.equal(
    ANNUAL_COST_COMPARISON.savingsShortText,
    'Tiết kiệm 5.364.000đ ngay năm đầu'
  );
  assert.equal(
    ANNUAL_COST_COMPARISON.savingsBadgeText,
    '0đ phí hàng tháng'
  );
  assert.equal(
    ANNUAL_COST_COMPARISON.spotlightTitle,
    'TRẢ MỘT LẦN,\nDÙNG TRỌN ĐỜI'
  );

  // Verify dynamic recalculation if config price changes in the future
  const customCalc = computeAnnualCostComparison(2_000_000);
  assert.equal(customCalc.neinVoicePriceLabel, '2.000.000đ');
  assert.equal(customCalc.savingsAmountLabel, '4.732.000đ');
  assert.equal(customCalc.neinVoiceBarPct, 30);
  assert.equal(customCalc.savingsPct, 70);

  const slide01 = COMPARISON_SLIDES[0];
  assert.equal(slide01.spotlightTitle, ANNUAL_COST_COMPARISON.spotlightTitle);
  assert.equal(slide01.freeTool.statusLabel, 'Giới hạn & bản quyền');
  assert.equal(slide01.elevenLabs.statusLabel, 'Chi phí định kỳ cao');

  const slide01CombinedText = [
    slide01.spotlightTitle,
    slide01.spotlightSummary,
    slide01.freeTool.summary,
    slide01.elevenLabs.summary,
    ANNUAL_COST_COMPARISON.neinVoicePriceLabel,
    ANNUAL_COST_COMPARISON.savingsShortText,
    ANNUAL_COST_COMPARISON.savingsBadgeText,
  ].join(' ');

  for (const legacy of ['1.490.000', '5.242.000', '78%']) {
    assert.equal(
      slide01CombinedText.includes(legacy),
      false,
      `Found legacy pricing string "${legacy}" in Slide 01`
    );
  }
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
    'nhại giọng',
  ];

  for (const banned of bannedTerms) {
    assert.equal(
      allText.includes(banned),
      false,
      `Found banned term "${banned}" in ComparisonCarousel copy`
    );
  }
});

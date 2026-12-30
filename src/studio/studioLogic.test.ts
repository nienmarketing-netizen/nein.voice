import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPronunciationDictionary,
  buildSrtContent,
  estimateDurationSeconds,
  evaluateFairUseStatus,
  inferPackageTier,
  isStudioStatusAllowed,
  SAMPLE_STUDIO_SCRIPT,
  splitVietnameseScript,
} from './studioLogic';

test('splitVietnameseScript splits sentences by punctuation and newlines while protecting decimals, URLs, brand names, and abbreviations', () => {
  const script = [
    'Giá trọn gói chỉ 1.368.000đ và chuẩn âm lượng -16.5 LUFS! Bạn xem thêm tại https://voice.nein.vn/ldp nhé.',
    'Tại TP. HCM, TS. Nguyễn và ThS. Minh đều sử dụng phòng thu nein. Voice... Quá tiện lợi?',
    'Phòng thu nein. Voice giúp bạn dựng giọng nhanh. Dòng riêng không có dấu chấm cuối',
  ].join('\n');

  const sentences = splitVietnameseScript(script);
  assert.deepEqual(sentences, [
    'Giá trọn gói chỉ 1.368.000đ và chuẩn âm lượng -16.5 LUFS!',
    'Bạn xem thêm tại https://voice.nein.vn/ldp nhé.',
    'Tại TP. HCM, TS. Nguyễn và ThS. Minh đều sử dụng phòng thu nein. Voice…',
    'Quá tiện lợi?',
    'Phòng thu nein. Voice giúp bạn dựng giọng nhanh.',
    'Dòng riêng không có dấu chấm cuối',
  ]);

  assert.equal(splitVietnameseScript(SAMPLE_STUDIO_SCRIPT).length, 4);
  assert.deepEqual(splitVietnameseScript('   \n\n  '), []);
});

test('applyPronunciationDictionary replaces terms case-insensitively respecting Unicode word boundaries', () => {
  const rules = [
    { id: '1', source: 'AI', spoken: 'ây ai' },
    { id: '2', source: 'nein. Voice', spoken: 'nên voi' },
    { id: '3', source: 'CapCut', spoken: 'cáp cắt' },
  ];

  // Should replace standalone "AI" but NOT "bài" or "tại" or "mail"
  const input = 'Phòng thu NEIN. VOICE dùng ai để xuất phụ đề capcut cho bài học tại nhà.';
  const output = applyPronunciationDictionary(input, rules);
  assert.equal(
    output,
    'Phòng thu nên voi dùng ây ai để xuất phụ đề cáp cắt cho bài học tại nhà.'
  );
});

test('estimateDurationSeconds computes Vietnamese speaking time at ~145 WPM scaled by speed', () => {
  assert.equal(estimateDurationSeconds('', 1), 0);

  // 145 words at 1.0x speed -> exactly 60 seconds
  const words145 = Array.from({ length: 145 }, () => 'tiếng').join(' ');
  assert.equal(estimateDurationSeconds(words145, 1), 60);

  // At 1.25x speed -> 48 seconds
  assert.equal(estimateDurationSeconds(words145, 1.25), 48);

  // Very short phrase respects minimum floor >= 0.6s
  assert.ok(estimateDurationSeconds('Chào bạn.', 1.25) >= 0.6);
});

test('buildSrtContent produces valid SRT blocks with exact cumulative timestamps and pauseMs', () => {
  const srt = buildSrtContent(
    [
      { text: 'Câu thứ nhất rất ngắn.', durationSec: 2.5 },
      { text: 'Câu thứ hai tiếp theo.', durationSec: 3.25 },
      { text: '   ', durationSec: 1.0 },
      { text: 'Câu cuối cùng.', durationSec: 1.5 },
    ],
    400
  );

  const expected = [
    '1\n00:00:00,000 --> 00:00:02,500\nCâu thứ nhất rất ngắn.',
    '2\n00:00:02,900 --> 00:00:06,150\nCâu thứ hai tiếp theo.',
    '3\n00:00:06,550 --> 00:00:08,050\nCâu cuối cùng.',
  ].join('\n\n');

  assert.equal(srt, expected);
  assert.equal(buildSrtContent([], 400), '');
});

test('evaluateFairUseStatus classifies normal, warning (>=240m), and exceeded (>=300m)', () => {
  const normal = evaluateFairUseStatus(90);
  assert.equal(normal.level, 'normal');
  assert.equal(normal.remainingMinutes, 210);
  assert.equal(normal.percent, 30);

  const warning = evaluateFairUseStatus(240);
  assert.equal(warning.level, 'warning');
  assert.equal(warning.remainingMinutes, 60);
  assert.equal(warning.percent, 80);

  const exceeded = evaluateFairUseStatus(305);
  assert.equal(exceeded.level, 'exceeded');
  assert.equal(exceeded.remainingMinutes, 0);
  assert.equal(exceeded.percent, 100);
});

test('status allowance and package tier helpers handle all 4 Studio statuses', () => {
  assert.equal(isStudioStatusAllowed('PENDING'), false);
  assert.equal(isStudioStatusAllowed('PAID'), true);
  assert.equal(isStudioStatusAllowed('UPLOADED'), true);
  assert.equal(isStudioStatusAllowed('TRAINING'), true);
  assert.equal(isStudioStatusAllowed('DELIVERED'), true);

  assert.equal(inferPackageTier('Đặt cọc duyệt mẫu', 368000), 'CO_BAN');
  assert.equal(inferPackageTier('Thanh toán trọn gói 1 lần', 1368000), 'TRON_GOI');
});

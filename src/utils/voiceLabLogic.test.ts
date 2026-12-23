import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientId,
  buildSepayQrUrl,
  buildTrackingEventIds,
  extractAttributionParams,
  extractOrderCode,
  formatDuration,
  formatFileSize,
  formatVnd,
  generateOrderCode,
  isScrolledPastHero,
  maskPhoneNumber,
  normalizeVietnamesePhone,
  suggestRemoveBgm,
  validateEmail,
  validateUploadFile,
  validateVietnamesePhone,
} from './voiceLabLogic';
import { RECORDING_SCRIPT_SECTIONS } from '../data/recordingScript';

test('Vietnamese phone validation and normalization', () => {
  assert.equal(normalizeVietnamesePhone('+84 912 345 678'), '0912345678');
  assert.equal(normalizeVietnamesePhone('84987654321'), '0987654321');
  assert.equal(validateVietnamesePhone('0912345678'), true);
  assert.equal(validateVietnamesePhone('0388-123-456'), true);
  assert.equal(validateVietnamesePhone('+84 702 111 222'), true);
  assert.equal(validateVietnamesePhone('0123456789'), false);
  assert.equal(validateVietnamesePhone('09123456'), false);
});

test('Email validation', () => {
  assert.equal(validateEmail('nien.marketing@gmail.com'), true);
  assert.equal(validateEmail('khach-hang@company.vn'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(validateEmail('a@b'), false);
});

test('Order code generation, extraction and SePay QR URL formatting', () => {
  const deterministicCode = generateOrderCode(() => 0.5);
  assert.match(deterministicCode, /^VC\d{6}$/);

  const cryptoCode = generateOrderCode();
  assert.match(cryptoCode, /^VC\d{6}$/);

  assert.equal(extractOrderCode('Thanh toan don VC849201 tai voice lab'), 'VC849201');
  assert.equal(extractOrderCode('vc123456'), 'VC123456');
  assert.equal(extractOrderCode('Khong co ma don'), null);

  const qrUrl = buildSepayQrUrl({
    sepayQrBaseUrl: 'https://qr.sepay.vn/img',
    accountNumber: '130291999999',
    bankCode: 'MB',
    amount: 368000,
    orderCode: 'VC849201',
  });
  assert.equal(
    qrUrl,
    'https://qr.sepay.vn/img?acc=130291999999&bank=MB&amount=368000&des=VC849201'
  );
});

test('iPhone / Safari extension-based file validation and MIME normalization', () => {
  // iOS Voice Memos often has empty type or audio/x-m4a
  const iosEmptyMime = validateUploadFile('Phan_01_ThuAm.M4A', '');
  assert.equal(iosEmptyMime.valid, true);
  assert.equal(iosEmptyMime.normalizedMimeType, 'audio/mp4');

  const iosXM4a = validateUploadFile('recording.m4a', 'audio/x-m4a');
  assert.equal(iosXM4a.valid, true);
  assert.equal(iosXM4a.normalizedMimeType, 'audio/mp4');

  const movFile = validateUploadFile('IMG_0421.MOV', '');
  assert.equal(movFile.valid, true);
  assert.equal(movFile.normalizedMimeType, 'video/quicktime');

  const wavFile = validateUploadFile('studio_master.wav', 'audio/wav');
  assert.equal(wavFile.valid, true);
  assert.equal(wavFile.normalizedMimeType, 'audio/wav');

  const rejected = validateUploadFile('malware.exe', 'application/octet-stream');
  assert.equal(rejected.valid, false);
});

test('UTM, Click IDs, _fbp and _fbc extraction and synthesis', () => {
  const result = extractAttributionParams(
    '?utm_source=facebook&utm_medium=cpc&utm_campaign=lora_q4&utm_content=video_a&fbclid=IwAR12345&gclid=Cj0KC',
    '_fbp=fb.1.1700000000.999999; other=1',
    1766380000000
  );
  assert.equal(result.utm_source, 'facebook');
  assert.equal(result.utm_medium, 'cpc');
  assert.equal(result.utm_campaign, 'lora_q4');
  assert.equal(result.utm_content, 'video_a');
  assert.equal(result.fbclid, 'IwAR12345');
  assert.equal(result.gclid, 'Cj0KC');
  assert.equal(result._fbp, 'fb.1.1700000000.999999');
  assert.equal(result._fbc, 'fb.1.1766380000000.IwAR12345');

  const withExistingFbc = extractAttributionParams(
    '?fbclid=NEWID',
    '_fbc=fb.1.1700000000.EXISTINGID',
    1766380000000
  );
  assert.equal(withExistingFbc._fbc, 'fb.1.1700000000.EXISTINGID');
});

test('Currency, duration, file size, and phone masking helpers', () => {
  assert.equal(formatVnd(368000), '368.000đ');
  assert.equal(formatVnd(1368000), '1.368.000đ');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatFileSize(1024 * 1024 * 12.5), '12.50 MB');
  assert.equal(maskPhoneNumber('0912345678'), '091****678');
});

test('Recording script contains all 6 verbatim sections without placeholders', () => {
  assert.equal(RECORDING_SCRIPT_SECTIONS.length, 6);
  for (const section of RECORDING_SCRIPT_SECTIONS) {
    assert.ok(section.guidance.length > 40);
    assert.ok(section.paragraphs.length >= 3);
    const fullText = section.paragraphs.join(' ');
    assert.equal(fullText.includes('TODO'), false);
    assert.equal(fullText.includes('...'), false);
  }
  assert.ok(
    RECORDING_SCRIPT_SECTIONS[3].paragraphs[3].includes(
      'marketing, content, podcast, deadline, checklist, workflow, feedback, KPI, ROI, AI và automation'
    )
  );
  assert.ok(
    RECORDING_SCRIPT_SECTIONS[5].paragraphs[2].includes(
      'Chúc bạn luôn giữ được sự bình an, tỉnh táo và thật nhiều năng lượng tích cực cho hành trình phía trước nhé!'
    )
  );
});

test('Colab ClientId builder strips Vietnamese tones, sanitizes symbols, and caps name at 24 chars', () => {
  assert.equal(
    buildClientId('VC849201', 'Nguyễn Minh Khôi'),
    'vc849201_nguyen_minh_khoi'
  );
  assert.equal(
    buildClientId('VC102938', 'Đặng Thị Phương Thảo Nguyên Anh'),
    'vc102938_dang_thi_phuong_thao_ngu'
  );
  assert.equal(buildClientId('VC999000', '   @@@   '), 'vc999000_customer');
});

test('Colab REMOVE_BGM suggestion and Meta/GA tracking eventID conventions', () => {
  assert.equal(suggestRemoveBgm('Tự thu âm mới 12–15 phút'), 'False');
  assert.equal(suggestRemoveBgm('Gửi video/audio cũ đã có sẵn'), 'True');

  const ids = buildTrackingEventIds('VC849201');
  assert.equal(ids.lead, 'VC849201_lead');
  assert.equal(ids.initiateCheckout, 'VC849201_ic');
  assert.equal(ids.purchase, 'VC849201');
});

test('isScrolledPastHero toggles cleanly once hero bottom clears header height', () => {
  assert.equal(isScrolledPastHero(800, 56), false);
  assert.equal(isScrolledPastHero(57, 56), false);
  assert.equal(isScrolledPastHero(56, 56), true);
  assert.equal(isScrolledPastHero(0, 56), true);
  assert.equal(isScrolledPastHero(-120, 56), true);
  assert.equal(isScrolledPastHero(10, 0), false);
  assert.equal(isScrolledPastHero(0, 0), true);
});

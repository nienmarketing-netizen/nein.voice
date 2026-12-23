export type PackageId = 'GOI_CO_BAN' | 'GOI_TRON_GOI';

export interface ServicePackage {
  id: PackageId;
  name: string;
  shortLabel: string;
  badge: string;
  price: number;
  totalPrice: number;
  remainingPrice: number;
  highlighted: boolean;
  subtitle: string;
  features: string[];
}

export const BRAND_NAME = 'NEIN // VOICE';

const rawAppsScriptUrl = (import.meta.env?.VITE_APPS_SCRIPT_URL || '').trim();
export const APPS_SCRIPT_URL = rawAppsScriptUrl;
export const DEMO_MODE = rawAppsScriptUrl.length === 0;

export const PACKAGES: Record<PackageId, ServicePackage> = {
  GOI_CO_BAN: {
    id: 'GOI_CO_BAN',
    name: 'Đặt cọc duyệt mẫu',
    shortLabel: 'Đặt cọc 368.000đ (Tổng 1.368.000đ)',
    badge: 'PHỔ BIẾN · RỦI RO 0Đ',
    price: 368_000,
    totalPrice: 1_368_000,
    remainingPrice: 1_000_000,
    highlighted: true,
    subtitle:
      'Tổng gói trọn đời 1.368.000đ — chỉ thanh toán nốt 1.000.000đ sau khi nghe duyệt 3 mẫu giọng hài lòng. Không hài lòng hoàn cọc 100%.',
    features: [
      'Huấn luyện mô hình giọng nói riêng biệt từ 12–15 phút giọng thật',
      'Nghe duyệt 3 mẫu đọc theo đúng kịch bản của bạn trước khi nhận bàn giao',
      'Xuất trọn bộ .WAV + .MP3 + phụ đề .SRT chuẩn -16 LUFS cho CapCut',
      'Dùng Web Studio ngay trên trình duyệt (không cần cài đặt hay PC cấu hình cao) — Fair Use ~200–300 phút/tháng',
      'Nhu cầu sản xuất công nghiệp (sách nói/đa kênh): tặng miễn phí Phòng Thu Đám Mây Độc Lập (tách riêng hoàn toàn khỏi máy chủ chung) chạy 0đ trọn đời',
    ],
  },
  GOI_TRON_GOI: {
    id: 'GOI_TRON_GOI',
    name: 'Thanh toán trọn gói 1 lần',
    shortLabel: 'Trọn gói 1 lần — 1.368.000đ',
    badge: 'TẶNG SẮC THÁI PHỤ + TỪ ĐIỂN NGÀNH',
    price: 1_368_000,
    totalPrice: 1_368_000,
    remainingPrice: 0,
    highlighted: false,
    subtitle:
      'Thanh toán gọn 1 lần, ưu tiên hàng đợi huấn luyện và tặng kèm bộ tinh chỉnh chuyên sâu. Vẫn cam kết hoàn tiền 100% nếu mẫu duyệt không đạt.',
    features: [
      'Toàn bộ quyền lợi sở hữu mô hình giọng chính chủ trọn đời, 0đ phí thuê bao tháng (Fair Use Web Studio ~200–300 phút/tháng)',
      'Tặng thêm tinh chỉnh 1 sắc thái giọng phụ (Kể chuyện trầm / Bán hàng năng lượng)',
      'Tặng bộ từ điển phát âm chuẩn cho thuật ngữ & tên thương hiệu ngành riêng',
      'Hỗ trợ bàn giao miễn phí Phòng Thu Đám Mây Độc Lập (tách riêng hoàn toàn khỏi máy chủ chung) cho nhu cầu xuất không giới hạn',
      'Ưu tiên bàn giao trong ngày và hỗ trợ tối ưu kịch bản 1-1 qua Zalo',
    ],
  },
};

export const PACKAGE_LIST: ServicePackage[] = [PACKAGES.GOI_CO_BAN, PACKAGES.GOI_TRON_GOI];

// TODO BEFORE GO-LIVE: Thay thông tin số tài khoản ngân hàng & tên chủ tài khoản thật đã kết nối SePay trước khi chạy Ads
export const BANK_INFO = {
  bankCode: 'MB',
  bankName: 'MB Bank (Ngân hàng Quân Đội)',
  accountNumber: '0399888686', // TODO BEFORE GO-LIVE: Thay số tài khoản thật
  accountName: 'NGUYEN NIEN VOICE LAB', // TODO BEFORE GO-LIVE: Thay tên chủ tài khoản thật
  sepayQrBaseUrl: 'https://qr.sepay.vn/img',
};

export interface HeroDemoVideoConfig {
  kicker: string;
  voiceTag: string;
  title: string;
  subtitle: string;
  /**
   * TODO BEFORE GO-LIVE:
   * Dán đường dẫn video MP4 thực tế (ví dụ: '/video/hero-demo-voice.mp4' đặt trong /public/video/)
   * hoặc link YouTube / Vimeo vào `videoUrl`. Khi để trống '', trình phát sẽ hiển thị thông báo cập nhật kèm nút nhắn Zalo.
   */
  videoUrl: string;
  durationSec: number;
  captions: Array<{
    startSec: number;
    endSec: number;
    text: string;
  }>;
}

export const HERO_DEMO_VIDEO: HeroDemoVideoConfig = {
  kicker: 'VIDEO DEMO THỰC TẾ',
  voiceTag: '100% VOICE ĐÃ TRAIN TỪ VĂN BẢN',
  title: 'Video dựng 100% từ giọng nói đã huấn luyện',
  subtitle: 'Bấm phát để nghe độ tự nhiên của nhịp thở, 6 thanh điệu Tiếng Việt và phụ đề .SRT khớp từng câu.',
  videoUrl: '',
  durationSec: 42,
  captions: [
    {
      startSec: 0,
      endSec: 7,
      text: '“Toàn bộ giọng nói bạn đang nghe trong video này được tạo 100% từ văn bản — không thu âm lại một chữ nào.”',
    },
    {
      startSec: 7,
      endSec: 15,
      text: '“Thay vì mất 2 tiếng ngồi trước micro chờ phòng yên tĩnh, bạn chỉ cần gõ kịch bản và xuất file trong 2 phút.”',
    },
    {
      startSec: 15,
      endSec: 23,
      text: '“Mô hình giọng được huấn luyện riêng từ 12–15 phút giọng thật nên giữ trọn nhịp thở, dấu hỏi ngã và khẩu ngữ của bạn.”',
    },
    {
      startSec: 23,
      endSec: 32,
      text: '“Xuất trọn bộ file .WAV chuẩn -16 LUFS kèm phụ đề .SRT kéo thẳng vào CapCut là có ngay video đăng đa kênh.”',
    },
    {
      startSec: 32,
      endSec: 42,
      text: '“Sở hữu bản sao giọng nói chính chủ trọn đời — thanh toán 1 lần, 0 phí thuê bao hàng tháng.”',
    },
  ],
};

export type SectionVoiceVariant = 'white' | 'black' | 'red';

export interface SectionVoiceTrackConfig {
  id: 'real' | 'male_nein' | 'female_nein';
  label: string;
  variant: SectionVoiceVariant;
  /**
   * TODO BEFORE GO-LIVE:
   * Dán đường dẫn file âm thanh thực tế (.mp3 / .wav đặt trong /public/audio/,
   * ví dụ: '/audio/section01-giong-that.mp3') vào `audioUrl`.
   * Khi để trống '', trình phát sẽ hiển thị thông báo cập nhật kèm nút nhắn Zalo.
   */
  audioUrl: string;
}

export const SECTION_01_VOICE_TRACKS: SectionVoiceTrackConfig[] = [
  {
    id: 'real',
    label: 'Giọng thật',
    variant: 'white',
    audioUrl: '',
  },
  {
    id: 'male_nein',
    label: 'Nam NEIN//VOICE',
    variant: 'black',
    audioUrl: '',
  },
  {
    id: 'female_nein',
    label: 'Nữ NEIN//VOICE',
    variant: 'red',
    audioUrl: '',
  },
];

export const SECTION_02_VOICE_TRACKS: SectionVoiceTrackConfig[] = [
  {
    id: 'real',
    label: 'Giọng thật',
    variant: 'white',
    audioUrl: '',
  },
  {
    id: 'male_nein',
    label: 'Nam NEIN//VOICE',
    variant: 'black',
    audioUrl: '',
  },
  {
    id: 'female_nein',
    label: 'Nữ NEIN//VOICE',
    variant: 'red',
    audioUrl: '',
  },
];

/**
 * TODO BEFORE GO-LIVE:
 * Dán đường dẫn file âm thanh mẫu đọc 6 thanh điệu & khẩu ngữ (Tab 03 — Section 02)
 * vào đây (ví dụ: '/audio/tab03-6-thanh-dieu.mp3' đặt trong /public/audio/).
 */
export const VIETNAMESE_TONES_SAMPLE_AUDIO_URL = '';

export const SECTION_03_VOICE_TRACKS: SectionVoiceTrackConfig[] = [
  {
    id: 'real',
    label: 'Giọng thật',
    variant: 'white',
    audioUrl: '',
  },
  {
    id: 'male_nein',
    label: 'Nam NEIN//VOICE',
    variant: 'black',
    audioUrl: '',
  },
  {
    id: 'female_nein',
    label: 'Nữ NEIN//VOICE',
    variant: 'red',
    audioUrl: '',
  },
];

export const SECTION_LEGAL_VOICE_TRACKS: SectionVoiceTrackConfig[] = [
  {
    id: 'real',
    label: 'Giọng thật',
    variant: 'white',
    audioUrl: '',
  },
  {
    id: 'male_nein',
    label: 'Nam NEIN//VOICE',
    variant: 'black',
    audioUrl: '',
  },
  {
    id: 'female_nein',
    label: 'Nữ NEIN//VOICE',
    variant: 'red',
    audioUrl: '',
  },
];

// TODO BEFORE GO-LIVE: Bổ sung mã số thuế & địa chỉ đơn vị vận hành trước khi bật Meta Ads & Google Ads
export const LEGAL_ENTITY = {
  operatorName: 'Hệ sinh thái NEIN // VOICE (nein.vn)',
  taxId: '',
  address: '',
};

export const SUPPORT_ZALO_PHONE = '+84909662723';
export const SUPPORT_ZALO_URL = 'https://zalo.me/84909662723';
export const SUPPORT_EMAIL = 'hi@nein.vn';
export const PAYMENT_TIMEOUT_SECONDS = 15 * 60;
export const POLL_INTERVAL_MS = 5000;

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

export interface DemoAudioSample {
  id: 'nu_podcast' | 'nam_chuyen_gia';
  label: string;
  role: string;
  originalUrl: string;
  aiUrl: string;
  durationSec: number;
  transcript: string;
  synthProfile: {
    baseFreqOriginal: number;
    baseFreqAi: number;
    cadenceHz: number;
  };
}

export const BRAND_NAME = 'VOICE // LAB';

const rawAppsScriptUrl = (import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();
export const APPS_SCRIPT_URL = rawAppsScriptUrl;
export const DEMO_MODE = rawAppsScriptUrl.length === 0;

export const PACKAGES: Record<PackageId, ServicePackage> = {
  GOI_CO_BAN: {
    id: 'GOI_CO_BAN',
    name: 'Đặt cọc duyệt mẫu',
    shortLabel: 'Đặt cọc 490.000đ (Tổng 1.490.000đ)',
    badge: 'PHỔ BIẾN · RỦI RO 0Đ',
    price: 490_000,
    totalPrice: 1_490_000,
    remainingPrice: 1_000_000,
    highlighted: true,
    subtitle:
      'Tổng gói trọn đời 1.490.000đ — chỉ thanh toán nốt 1.000.000đ sau khi nghe duyệt 3 mẫu giọng hài lòng. Không hài lòng hoàn cọc 100%.',
    features: [
      'Huấn luyện mô hình LoRA riêng từ 12–15 phút giọng thật',
      'Nghe duyệt 3 mẫu đọc theo đúng kịch bản của bạn trước khi nhận bàn giao',
      'Xuất trọn bộ .WAV + .MP3 + phụ đề .SRT chuẩn -16 LUFS cho CapCut',
      'Chạy trực tiếp trên trình duyệt, không cần PC cấu hình cao, 0đ phí tháng',
    ],
  },
  GOI_TRON_GOI: {
    id: 'GOI_TRON_GOI',
    name: 'Thanh toán trọn gói 1 lần',
    shortLabel: 'Trọn gói 1 lần — 1.490.000đ',
    badge: 'TẶNG SẮC THÁI PHỤ + TỪ ĐIỂN NGÀNH',
    price: 1_490_000,
    totalPrice: 1_490_000,
    remainingPrice: 0,
    highlighted: false,
    subtitle:
      'Thanh toán gọn 1 lần, ưu tiên hàng đợi huấn luyện và tặng kèm bộ tinh chỉnh chuyên sâu. Vẫn cam kết hoàn tiền 100% nếu mẫu duyệt không đạt.',
    features: [
      'Toàn bộ quyền lợi gói LoRA giọng chính chủ trọn đời, không phí tháng',
      'Tặng thêm tinh chỉnh 1 sắc thái giọng phụ (Kể chuyện trầm / Bán hàng năng lượng)',
      'Tặng bộ từ điển phát âm chuẩn cho thuật ngữ & tên thương hiệu ngành riêng',
      'Ưu tiên bàn giao trong ngày và hỗ trợ tối ưu kịch bản 1-1 qua Zalo',
    ],
  },
};

export const PACKAGE_LIST: ServicePackage[] = [PACKAGES.GOI_CO_BAN, PACKAGES.GOI_TRON_GOI];

export const BANK_INFO = {
  bankCode: 'MB',
  bankName: 'MB Bank (Ngân hàng Quân Đội)',
  accountNumber: '0399888686',
  accountName: 'NGUYEN NIEN VOICE LAB',
  sepayQrBaseUrl: 'https://qr.sepay.vn/img',
};

export const DEMO_AUDIOS: DemoAudioSample[] = [
  {
    id: 'nu_podcast',
    label: 'Giọng Nữ Podcast',
    role: 'Chủ kênh Chia sẻ & Coaching',
    originalUrl: '/audio/nu-podcast-original.mp3',
    aiUrl: '/audio/nu-podcast-ai.mp3',
    durationSec: 18,
    transcript:
      '“Phần lớn những thay đổi bền vững nhất lại bắt đầu từ những quyết định rất nhỏ, được lặp đi lặp lại đều đặn mỗi buổi sáng...”',
    synthProfile: {
      baseFreqOriginal: 224,
      baseFreqAi: 226,
      cadenceHz: 3.1,
    },
  },
  {
    id: 'nam_chuyen_gia',
    label: 'Giọng Nam Chuyên Gia',
    role: 'Founder & Giảng viên Kinh doanh',
    originalUrl: '/audio/nam-chuyen-gia-original.mp3',
    aiUrl: '/audio/nam-chuyen-gia-ai.mp3',
    durationSec: 18,
    transcript:
      '“Điều quyết định chất lượng nội dung không phải bạn bận rộn đến mức nào, mà là bạn tập trung đúng đòn bẩy quan trọng nhất...”',
    synthProfile: {
      baseFreqOriginal: 128,
      baseFreqAi: 130,
      cadenceHz: 2.7,
    },
  },
];

export const SUPPORT_ZALO_URL = 'https://zalo.me/0909000000';
export const SUPPORT_EMAIL = 'nien.marketing@gmail.com';
export const PAYMENT_TIMEOUT_SECONDS = 15 * 60;
export const POLL_INTERVAL_MS = 5000;

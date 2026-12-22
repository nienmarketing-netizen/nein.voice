import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  BRAND_NAME,
  PACKAGE_LIST,
  PackageId,
  PACKAGES,
  SUPPORT_EMAIL,
  SUPPORT_ZALO_URL,
} from '../config';
import { VoiceComparator } from '../components/VoiceComparator';
import { SepayQrModal } from '../components/SepayQrModal';
import { FaqAccordion } from '../components/FaqAccordion';
import { createLead } from '../utils/api';
import {
  getAttributionData,
  initAttributionTracking,
  trackEvent,
} from '../utils/tracking';
import {
  formatVnd,
  isScrolledPastHero,
  validateEmail,
  validateVietnamesePhone,
} from '../utils/voiceLabLogic';

interface FormErrors {
  fullName?: string;
  phone?: string;
  email?: string;
  consent?: string;
  submit?: string;
}

const TRUST_METRICS = [
  { value: '88–95%', label: 'Độ tương đồng giọng thật' },
  { value: '24 GIỜ', label: 'Hoàn thiện & gửi mẫu duyệt' },
  { value: '0Đ / THÁNG', label: 'Không phí thuê bao duy trì' },
  { value: '100%', label: 'Hoàn tiền nếu mẫu chưa ưng' },
];

const PAIN_POINTS = [
  {
    num: '01',
    title: 'Mất 2 tiếng chỉ để thu 1 video 3 phút',
    body: 'Đọc vấp một chữ lại phải bấm dừng thu lại từ đầu, chờ đêm khuya cho phòng yên tĩnh, nói liên tục bị khàn giọng và mất nhịp cảm xúc khi quay nhiều nội dung.',
  },
  {
    num: '02',
    title: 'Công cụ miễn phí nghe như máy, ElevenLabs tốn ~6,7 triệu/năm',
    body: 'Các công cụ nhân bản nhanh đọc dấu hỏi/ngã tiếng Việt bị lơ lớ, ngắt nhịp cứng. Trong khi đó, gói có nhân bản giọng chuyên nghiệp của ElevenLabs (Creator) tốn 22$/tháng (~561.000đ/tháng, ~6,7 triệu/năm — chỉ gồm ~121 phút/tháng, ngưng đóng tiền là mất quyền dùng). Với NEIN // VOICE (1.490.000đ thanh toán 1 lần), chỉ chưa tới 3 tháng phí ElevenLabs là bạn đã sở hữu mô hình giọng chính chủ trọn đời, 0đ phí thuê bao hàng tháng.',
  },
  {
    num: '03',
    title: 'Muốn giao nhân sự làm 30 video/tháng nhưng phải là giọng của mình',
    body: 'Thương hiệu cá nhân gắn liền với chất giọng riêng. Bạn muốn nhân sự hoặc đội content chủ động dựng video đều đặn mà bạn không cần tự ngồi trước micro mỗi ngày.',
  },
];

const COMPARISON_ROWS = [
  {
    criterion: 'Nguồn dữ liệu học giọng',
    freeTool: '10–30 giây mẫu ngắn, không đủ 6 thanh điệu',
    elevenLabs: 'Mẫu 1–5 phút, thiên âm vị tiếng Anh',
    voiceLab: 'Huấn luyện mô hình giọng riêng biệt trên 12–15 phút giọng thật chuẩn 6 thanh',
  },
  {
    criterion: 'Nhịp thở & khẩu ngữ tiếng Việt',
    freeTool: 'Đọc đều đều, dễ vấp dấu hỏi/ngã/nặng',
    elevenLabs: 'Tự nhiên mức khá, đôi lúc lơ lớ khẩu ngữ Việt',
    voiceLab: 'Học trọn nhịp thở, khẩu ngữ (nha, nè, nhé) & từ ngữ chuyên ngành',
  },
  {
    criterion: 'Kiểm soát ngắt nghỉ & bắt lỗi',
    freeTool: 'Không có, phải tự cắt sửa thủ công',
    elevenLabs: 'Chỉnh tay từng đoạn, tốn ký tự khi thử lại',
    voiceLab: 'Tự động ngắt nhịp theo dấu câu tiếng Việt & cho phép bấm đọc lại riêng từng câu trong vài giây',
  },
  {
    criterion: 'Định dạng xuất & Dựng CapCut',
    freeTool: 'Chỉ xuất .MP3 chất lượng thấp',
    elevenLabs: 'Chỉ xuất audio, phải tạo phụ đề riêng',
    voiceLab: 'Xuất trọn bộ .WAV + .MP3 + .SRT chuẩn -16 LUFS kéo thẳng vào CapCut',
  },
  {
    criterion: 'Chi phí sở hữu & Yêu cầu máy',
    freeTool: 'Miễn phí giới hạn, bản quyền không rõ ràng',
    elevenLabs:
      'Gói Creator: 22$/tháng (~561.000đ/tháng, ~6,7 triệu/năm) — chỉ ~121 phút/tháng, ngưng đóng tiền là mất quyền dùng',
    voiceLab:
      '1.490.000đ thanh toán 1 lần (chưa tới 3 tháng phí ElevenLabs) — sở hữu mô hình giọng chính chủ trọn đời, 0đ phí thuê bao hàng tháng',
  },
];

const CUSTOM_VOICE_ADVANTAGES = [
  {
    code: '01',
    title: 'Học trọn nhịp thở & khẩu ngữ Việt trên 12–15 phút giọng thật',
    desc: 'Không trích xuất hời hợt vài giây — mô hình giọng huấn luyện riêng ghi nhớ cách bạn lấy hơi, nhấn câu và đặc trưng phát âm vùng miền.',
  },
  {
    code: '02',
    title: 'Ngắt nhịp chuẩn dấu câu & tinh chỉnh lại riêng từng câu trong vài giây',
    desc: 'Hệ thống tự động chia đoạn và ngắt nghỉ tự nhiên theo dấu chấm phẩy. Nếu chưa ưng sắc thái một câu bất kỳ, bạn chỉ cần bấm đọc lại đúng câu đó mà không phải xuất lại cả bài.',
  },
  {
    code: '03',
    title: 'Xuất trọn bộ .WAV + .MP3 + .SRT chuẩn -16 LUFS',
    desc: 'Âm lượng đồng đều chuẩn nền tảng TikTok, Reels, YouTube kèm tệp phụ đề khớp từng mili-giây kéo thẳng vào CapCut.',
  },
  {
    code: '04',
    title: 'Thanh toán 1 lần dùng trọn đời trên trình duyệt',
    desc: 'Không cần đầu tư PC cấu hình cao, không khóa theo gói thuê bao hàng tháng — chỉ cần gõ kịch bản và tải file về.',
  },
];

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Đăng ký & Nhận kịch bản thu âm',
    body: 'Thanh toán cọc hoặc trọn gói qua QR chuyển khoản tự động 24/7 → nhận ngay Email kèm liên kết vào phòng hướng dẫn thu âm độc quyền. Bạn chỉ cần điện thoại đọc 12–15 phút, hoặc tải lên 3–5 video cũ đã quay.',
  },
  {
    step: '02',
    title: 'Làm sạch & Huấn luyện mô hình giọng riêng',
    body: 'Đội ngũ kỹ thuật và hệ thống xử lý âm thanh của NEIN // VOICE lọc nhiễu tạp âm, tách biên chuẩn phòng thu, huấn luyện mô hình giọng riêng biệt cho chất giọng của bạn và kiểm định độ tương đồng.',
  },
  {
    step: '03',
    title: 'Duyệt mẫu & Nhận Phòng Thu trọn đời',
    body: 'Bạn nghe duyệt 3 mẫu giọng đọc theo đúng kịch bản của mình. Hài lòng mới thanh toán phần còn lại (nếu đặt cọc) và nhận trọn bộ phòng thu kèm video hướng dẫn 5 phút.',
  },
];

export function LandingPage() {
  const [selectedPackageId, setSelectedPackageId] = useState<PackageId>('GOI_CO_BAN');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [sourceType, setSourceType] = useState<'SELF_RECORD' | 'EXISTING_MEDIA'>(
    'SELF_RECORD'
  );
  const [consentChecked, setConsentChecked] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    orderCode: string;
    amount: number;
    packageName: string;
  }>({
    open: false,
    orderCode: '',
    amount: 0,
    packageName: '',
  });

  const headerRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const [isPastHero, setIsPastHero] = useState(false);

  useEffect(() => {
    initAttributionTracking();
    trackEvent('PageView', { page: '/' });
  }, []);

  useEffect(() => {
    const updateHeroScrollState = () => {
      const heroEl = heroRef.current;
      if (!heroEl) return;
      const headerHeight = headerRef.current?.offsetHeight ?? 0;
      const nextPastHero = isScrolledPastHero(
        heroEl.getBoundingClientRect().bottom,
        headerHeight
      );
      setIsPastHero((prev) => (prev === nextPastHero ? prev : nextPastHero));
    };

    updateHeroScrollState();
    window.addEventListener('scroll', updateHeroScrollState, { passive: true });
    window.addEventListener('resize', updateHeroScrollState, { passive: true });

    return () => {
      window.removeEventListener('scroll', updateHeroScrollState);
      window.removeEventListener('resize', updateHeroScrollState);
    };
  }, []);

  const activePackage = PACKAGES[selectedPackageId];

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors: FormErrors = {};

    if (fullName.trim().length < 2) {
      nextErrors.fullName = 'Vui lòng nhập họ và tên đầy đủ.';
    }
    if (!validateVietnamesePhone(phone)) {
      nextErrors.phone =
        'Số điện thoại Việt Nam chưa hợp lệ (10 số, đầu 03 / 05 / 07 / 08 / 09).';
    }
    if (!validateEmail(email)) {
      nextErrors.email =
        'Email chưa đúng định dạng. Vui lòng nhập chính xác để nhận liên kết thu âm.';
    }
    if (!consentChecked) {
      nextErrors.consent =
        'Bạn cần xác nhận cam kết sử dụng giọng nói chính chủ trước khi tiếp tục.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const attribution = getAttributionData();
      const res = await createLead({
        fullName,
        phone,
        email,
        packageId: selectedPackageId,
        sourceType,
        attribution,
      });

      if (!res.ok || !res.orderCode) {
        setErrors({
          submit: res.error || 'Không thể khởi tạo đơn hàng lúc này. Vui lòng thử lại.',
        });
        return;
      }

      trackEvent('Lead', {
        package_id: selectedPackageId,
        package_name: res.packageName,
        value: res.amount,
        currency: 'VND',
        orderCode: res.orderCode,
        eventID: `${res.orderCode}_lead`,
      });

      trackEvent('InitiateCheckout', {
        package_id: selectedPackageId,
        package_name: res.packageName,
        value: res.amount,
        currency: 'VND',
        orderCode: res.orderCode,
        eventID: `${res.orderCode}_ic`,
      });

      setPaymentModal({
        open: true,
        orderCode: res.orderCode,
        amount: res.amount,
        packageName: res.packageName,
      });
    } catch (err) {
      setErrors({
        submit:
          err instanceof Error
            ? err.message
            : 'Có lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] pb-16 md:pb-0">
      {/* Sticky Minimal 3-Zone Header (un-sticks on mobile once scrolled past hero so it never appears together with the bottom sticky bar) */}
      <header
        ref={headerRef}
        className={`${
          isPastHero ? 'relative md:sticky md:top-0' : 'sticky top-0'
        } z-40 bg-white/95 backdrop-blur-xs border-b border-[#E5E5E5]`}
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display-editorial text-2xl sm:text-3xl text-[#111111] whitespace-nowrap shrink-0"
          >
            {BRAND_NAME}
          </a>

          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-[#111111]"
          >
            <a
              href="#nghe-thu"
              className="hover:text-[#C81E1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Nghe thử
            </a>
            <a
              href="#quy-trinh"
              className="hover:text-[#C81E1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Quy trình
            </a>
            <a
              href="#bang-gia"
              className="hover:text-[#C81E1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Bảng giá
            </a>
          </nav>

          <button
            type="button"
            onClick={() => scrollToSection('bang-gia')}
            className="inline-flex items-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs sm:text-sm font-semibold uppercase tracking-wide px-4 py-2.5 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Sở hữu ngay</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </header>

      <main id="top">
        {/* HERO SECTION — Editorial 7/5 Split */}
        <section ref={heroRef} className="border-b border-[#E5E5E5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-12 lg:pt-16 lg:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left 7 Cols */}
              <div className="lg:col-span-7 flex flex-col justify-between">
                <div>
                  <div className="inline-block bg-[#C81E1E] text-white text-[10.5px] sm:text-xs font-semibold uppercase tracking-wide sm:tracking-wider px-2.5 sm:px-3 py-1 rounded-[4px]">
                    HUẤN LUYỆN GIỌNG RIÊNG TIẾNG VIỆT · KHÔNG PHÍ THUÊ BAO THÁNG
                  </div>

                  <h1 className="font-display-editorial text-[42px] sm:text-[56px] lg:text-[66px] text-[#111111] mt-5">
                    SỞ HỮU BẢN SAO GIỌNG NÓI CHÍNH CHỦ — GÕ CHỮ RA VOICE TRONG 2 PHÚT
                  </h1>

                  <p className="mt-5 text-base sm:text-lg text-[#737373] max-w-2xl leading-[1.7]">
                    Huấn luyện mô hình AI riêng biệt từ chính giọng thật của bạn với công nghệ xử lý
                    thanh điệu tiếng Việt chuyên sâu của{' '}
                    <strong className="text-[#111111] font-semibold">NEIN // VOICE</strong>. Đọc có
                    nhịp thở, nhấn nhá cảm xúc tự nhiên, xuất kèm phụ đề{' '}
                    <span className="font-mono-tech text-sm text-[#111111] bg-[#F5F5F5] px-1.5 py-0.5 border border-[#E5E5E5]">
                      .SRT
                    </span>{' '}
                    kéo thẳng vào CapCut — không cần thu âm lại, không đóng phí đô-la hàng tháng.
                  </p>
                </div>

                <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => scrollToSection('bang-gia')}
                    className="inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white font-semibold uppercase tracking-wide text-sm px-7 py-4 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>SỞ HỮU GIỌNG CỦA BẠN</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('nghe-thu')}
                    className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F5F5F5] text-[#111111] border border-[#111111] font-semibold uppercase tracking-wide text-sm px-6 py-4 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>NGHE SO SÁNH THỰC TẾ</span>
                  </button>
                </div>
              </div>

              {/* Right 5 Cols: Interactive A/B Voice Comparator */}
              <div className="lg:col-span-5">
                <VoiceComparator />
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Trust Strip below Hero */}
          <div className="border-t border-[#111111] bg-[#F5F5F5]">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5]">
                {TRUST_METRICS.map((metric) => (
                  <div key={metric.label} className="py-5 px-2 sm:px-5">
                    <div className="font-display-editorial text-4xl sm:text-5xl text-[#111111] tabular-nums">
                      {metric.value}
                    </div>
                    <div className="text-xs sm:text-sm text-[#737373] mt-1">
                      {metric.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 01: PAIN POINTS */}
        <section className="border-b border-[#E5E5E5] py-16 sm:py-20">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#111111]">
              <div>
                <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                  01 / VẤN ĐỀ THỰC TẾ CỦA FOUNDER, KOC &amp; GIẢNG VIÊN
                </div>
                <h2 className="font-display-editorial text-3xl sm:text-5xl text-[#111111] mt-2">
                  VÌ SAO BẠN CẦN BẢN SAO GIỌNG NÓI RIÊNG?
                </h2>
              </div>
              <p className="text-sm text-[#737373] max-w-sm">
                Giữ nguyên dấu ấn cá nhân trong từng video mà không còn bị kẹt hàng giờ trước micro.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {PAIN_POINTS.map((card) => (
                <article
                  key={card.num}
                  className="bg-[#F5F5F5] border border-[#E5E5E5] p-6 sm:p-7 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-display-editorial text-4xl text-[#111111] pb-4 border-b border-[#E5E5E5]">
                      {card.num}
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#111111] leading-snug">
                      {card.title}
                    </h3>
                    <p className="mt-3 text-sm sm:text-base text-[#737373] leading-relaxed">
                      {card.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 02: CUSTOM VOICE MODEL COMPARISON */}
        <section className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-8 border-b border-[#111111]">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                02 / ĐỐI CHIẾU CÔNG NGHỆ
              </div>
              <h2 className="font-display-editorial text-3xl sm:text-5xl text-[#111111] mt-2">
                KHÁC BIỆT CỦA MÔ HÌNH GIỌNG HUẤN LUYỆN RIÊNG
              </h2>
            </div>

            {/* 3-Column Comparison Table */}
            <div className="mt-8 overflow-x-auto border border-[#111111]">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#111111] bg-[#F5F5F5]">
                    <th className="py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[#737373] w-[22%]">
                      Tiêu chí đánh giá
                    </th>
                    <th className="py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[#737373] w-[24%] border-l border-[#E5E5E5]">
                      Tool miễn phí / Clone 10 giây
                    </th>
                    <th className="py-4 px-5 text-xs font-semibold uppercase tracking-wider text-[#737373] w-[24%] border-l border-[#E5E5E5]">
                      Thuê bao ngoại (ElevenLabs)
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider bg-[#111111] text-white w-[30%] border-l border-[#111111]">
                      {BRAND_NAME} (Huấn luyện giọng riêng)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] text-sm">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.criterion}>
                      <td className="py-4 px-5 font-semibold text-[#111111] align-top">
                        {row.criterion}
                      </td>
                      <td className="py-4 px-5 text-[#737373] align-top border-l border-[#E5E5E5]">
                        {row.freeTool}
                      </td>
                      <td className="py-4 px-5 text-[#737373] align-top border-l border-[#E5E5E5]">
                        {row.elevenLabs}
                      </td>
                      <td className="py-4 px-5 font-medium text-[#111111] bg-[#F5F5F5] align-top border-l border-[#111111]">
                        <div className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#C81E1E] shrink-0 mt-0.5" />
                          <span>{row.voiceLab}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 4 Practical Advantages */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              {CUSTOM_VOICE_ADVANTAGES.map((adv) => (
                <div
                  key={adv.code}
                  className="border border-[#E5E5E5] p-6 bg-white flex items-start gap-4"
                >
                  <span className="font-display-editorial text-3xl text-[#C81E1E] shrink-0 leading-none">
                    {adv.code}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-[#111111] leading-snug">
                      {adv.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#737373] leading-relaxed">
                      {adv.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 03: 3-STEP 24H PROCESS */}
        <section id="quy-trinh" className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-[#F5F5F5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-8 border-b border-[#111111]">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                03 / QUY TRÌNH KHÉP KÍN
              </div>
              <h2 className="font-display-editorial text-3xl sm:text-5xl text-[#111111] mt-2">
                QUY TRÌNH 3 BƯỚC SỞ HỮU TRONG 24 GIỜ
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {PROCESS_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-white border border-[#111111] p-6 sm:p-8 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-display-editorial text-6xl text-[#111111] leading-none">
                      {item.step}
                    </div>
                    <h3 className="mt-6 text-xl font-bold text-[#111111] leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-3 text-sm sm:text-base text-[#737373] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 04: PRICING & LEAD / CHECKOUT FORM */}
        <section id="bang-gia" className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-8 border-b border-[#111111]">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                04 / ĐẦU TƯ 1 LẦN · DÙNG TRỌN ĐỜI
              </div>
              <h2 className="font-display-editorial text-3xl sm:text-5xl text-[#111111] mt-2">
                BẢNG GIÁ &amp; ĐĂNG KÝ NGAY
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left 6 Cols: Selectable Packages + Risk Reversal Box */}
              <div className="lg:col-span-6 space-y-5">
                {PACKAGE_LIST.map((pkg) => {
                  const isSelected = selectedPackageId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      aria-pressed={isSelected}
                      className={`w-full text-left p-6 border transition-colors duration-150 cursor-pointer block ${
                        isSelected
                          ? 'border-[#111111] bg-[#F5F5F5]'
                          : 'border-[#E5E5E5] bg-white hover:border-[#111111]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-[4px] ${
                            pkg.highlighted
                              ? 'bg-[#C81E1E] text-white'
                              : 'bg-[#111111] text-white'
                          }`}
                        >
                          {pkg.badge}
                        </span>
                        <span className="font-mono-tech text-xs font-semibold uppercase text-[#111111]">
                          {isSelected ? '● ĐANG CHỌN' : '○ BẤM ĐỂ CHỌN'}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-xl font-bold text-[#111111]">{pkg.name}</h3>
                        <div className="font-display-editorial text-4xl sm:text-5xl text-[#C81E1E] tabular-nums">
                          {formatVnd(pkg.price)}
                        </div>
                      </div>

                      <p className="mt-2.5 text-sm text-[#737373] leading-relaxed">
                        {pkg.subtitle}
                      </p>

                      <ul className="mt-4 pt-4 border-t border-[#E5E5E5] space-y-2 text-sm text-[#111111]">
                        {pkg.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-[#C81E1E] shrink-0 mt-1" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}

                {/* Risk Reversal Guarantee Box — Full Brick-Red Hairline Border */}
                <div className="border border-[#C81E1E] bg-white p-6">
                  <div className="flex items-start gap-3.5">
                    <ShieldCheck className="w-6 h-6 text-[#C81E1E] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-display-editorial text-2xl text-[#C81E1E]">
                        CAM KẾT ĐẢO NGƯỢC RỦI RO 100%
                      </div>
                      <p className="mt-1.5 text-sm sm:text-base text-[#111111] leading-relaxed">
                        Nghe duyệt 3 mẫu đọc bằng chính giọng của bạn. Không hài lòng — hoàn 100%
                        tiền trong 24 giờ, không hỏi lý do.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 6 Cols: Registration Form */}
              <div
                id="dang-ky"
                className="lg:col-span-6 border border-[#111111] bg-white p-6 sm:p-8"
              >
                <div className="pb-5 border-b border-[#E5E5E5]">
                  <div className="font-mono-tech text-xs text-[#737373] uppercase">
                    THÔNG TIN KHỞI TẠO HỒ SƠ GIỌNG NÓI
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-4">
                    <h3 className="font-display-editorial text-3xl text-[#111111]">
                      {activePackage.name}
                    </h3>
                    <span className="font-mono-tech text-lg font-bold text-[#C81E1E] whitespace-nowrap">
                      {formatVnd(activePackage.price)}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="fullName"
                      className="block text-sm font-semibold text-[#111111] mb-1.5"
                    >
                      Họ và tên <span className="text-[#C81E1E]">*</span>
                    </label>
                    <input
                      id="fullName"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="VD: Nguyễn Minh Khôi"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                      }}
                      className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 text-base text-[#111111] outline-none transition-colors"
                    />
                    {errors.fullName && (
                      <p className="mt-1.5 text-xs font-medium text-[#C81E1E]" role="alert">
                        {errors.fullName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="phone"
                      className="block text-sm font-semibold text-[#111111] mb-1.5"
                    >
                      Số điện thoại / Zalo <span className="text-[#C81E1E]">*</span>
                    </label>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      placeholder="VD: 0912345678"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                      }}
                      className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 text-base text-[#111111] font-mono-tech outline-none transition-colors"
                    />
                    {errors.phone && (
                      <p className="mt-1.5 text-xs font-medium text-[#C81E1E]" role="alert">
                        {errors.phone}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-semibold text-[#111111] mb-1.5"
                    >
                      Email nhận link phòng thu âm &amp; bàn giao{' '}
                      <span className="text-[#C81E1E]">*</span>
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="VD: tenban@gmail.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 text-base text-[#111111] outline-none transition-colors"
                    />
                    <p className="mt-1 text-xs text-[#737373]">
                      Hệ thống tự động gửi liên kết phòng thu âm &amp; tải file về email này ngay sau khi thanh toán.
                    </p>
                    {errors.email && (
                      <p className="mt-1.5 text-xs font-medium text-[#C81E1E]" role="alert">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  <fieldset>
                    <legend className="text-sm font-semibold text-[#111111] mb-2">
                      Nguồn dữ liệu giọng nói dự kiến
                    </legend>
                    <div className="space-y-2.5">
                      <label
                        className={`flex items-start gap-3 p-3.5 border cursor-pointer transition-colors ${
                          sourceType === 'SELF_RECORD'
                            ? 'border-[#111111] bg-[#F5F5F5]'
                            : 'border-[#E5E5E5] bg-white hover:border-[#111111]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="sourceType"
                          value="SELF_RECORD"
                          checked={sourceType === 'SELF_RECORD'}
                          onChange={() => setSourceType('SELF_RECORD')}
                          className="mt-1 accent-[#111111]"
                        />
                        <span className="text-sm text-[#111111]">
                          <strong>Tự thu âm mới 12–15 phút theo kịch bản</strong>{' '}
                          <span className="text-[#737373]">(Chất lượng 9/10 — Khuyên dùng)</span>
                        </span>
                      </label>

                      <label
                        className={`flex items-start gap-3 p-3.5 border cursor-pointer transition-colors ${
                          sourceType === 'EXISTING_MEDIA'
                            ? 'border-[#111111] bg-[#F5F5F5]'
                            : 'border-[#E5E5E5] bg-white hover:border-[#111111]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="sourceType"
                          value="EXISTING_MEDIA"
                          checked={sourceType === 'EXISTING_MEDIA'}
                          onChange={() => setSourceType('EXISTING_MEDIA')}
                          className="mt-1 accent-[#111111]"
                        />
                        <span className="text-sm text-[#111111]">
                          <strong>Gửi video / audio cũ đã có sẵn</strong>{' '}
                          <span className="text-[#737373]">(3–6 video rõ giọng, ít nhạc nền)</span>
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  {/* Mandatory Compliance Checkbox */}
                  <div className="pt-1">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        id="consent"
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => {
                          setConsentChecked(e.target.checked);
                          if (errors.consent) setErrors((prev) => ({ ...prev, consent: undefined }));
                        }}
                        className="mt-1 w-4 h-4 accent-[#C81E1E] shrink-0"
                      />
                      <span className="text-xs sm:text-sm text-[#111111] leading-relaxed">
                        Tôi xác nhận đây là <strong>giọng nói chính chủ của tôi</strong> (hoặc có
                        văn bản ủy quyền hợp pháp từ chủ giọng) và không sử dụng cho mục đích giả
                        mạo, vi phạm pháp luật.
                      </span>
                    </label>
                    {errors.consent && (
                      <p className="mt-1.5 text-xs font-medium text-[#C81E1E]" role="alert">
                        {errors.consent}
                      </p>
                    )}
                  </div>

                  {errors.submit && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 border border-[#C81E1E] bg-[#F5F5F5] p-3.5 text-xs text-[#C81E1E]"
                    >
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errors.submit}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] disabled:opacity-60 text-white font-semibold uppercase tracking-wide text-sm sm:text-base px-6 py-4 rounded-[6px] transition-colors cursor-pointer"
                  >
                    <span>
                      {isSubmitting
                        ? 'ĐANG KHỞI TẠO MÃ THANH TOÁN...'
                        : 'TIẾP TỤC THANH TOÁN QR'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 05: FAQ */}
        <section id="faq" className="py-16 sm:py-20 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-4">
                <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                  05 / GIẢI ĐÁP THỰC CHIẾN
                </div>
                <h2 className="font-display-editorial text-3xl sm:text-5xl text-[#111111] mt-2">
                  CÂU HỎI THƯỜNG GẶP
                </h2>
                <p className="mt-4 text-sm text-[#737373] leading-relaxed">
                  Cần trao đổi thêm về đặc thù giọng nói hoặc quy trình triển khai cho đội ngũ của bạn?
                </p>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#C81E1E] hover:underline underline-offset-4"
                >
                  <span>Nhắn trực tiếp qua Zalo Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>

              <div className="lg:col-span-8">
                <FaqAccordion />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#111111] bg-[#F5F5F5] py-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="font-display-editorial text-2xl text-[#111111]">
              {BRAND_NAME}
            </div>
            <p className="text-xs text-[#737373] mt-1">
              Dịch vụ huấn luyện bản sao giọng nói AI chính chủ tiếng Việt — chuẩn phòng thu.
            </p>
            <p className="text-[11px] font-mono-tech text-[#737373] mt-1">
              Một sản phẩm thuộc hệ sinh thái nein.vn
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#737373]">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="hover:text-[#111111] font-mono-tech transition-colors"
            >
              {SUPPORT_EMAIL}
            </a>
            <a
              href={SUPPORT_ZALO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#C81E1E] font-semibold text-[#111111] transition-colors"
            >
              Zalo Hỗ trợ →
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom CTA Bar — appears only after scrolling past Hero */}
      {isPastHero && (
        <div
          data-testid="mobile-sticky-cta"
          className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white border-t border-[#111111] px-4 py-2 flex items-center justify-between gap-3 h-[56px]"
        >
          <div className="min-w-0">
            <div className="text-[11px] text-[#737373] truncate">{activePackage.name}</div>
            <div className="font-mono-tech text-sm font-bold text-[#111111]">
              {formatVnd(activePackage.price)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => scrollToSection('dang-ky')}
            className="inline-flex items-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs font-semibold uppercase tracking-wide px-4 py-2.5 rounded-[6px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Sở hữu ngay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Real-time SePay QR Modal */}
      <SepayQrModal
        open={paymentModal.open}
        orderCode={paymentModal.orderCode}
        amount={paymentModal.amount}
        packageName={paymentModal.packageName}
        customerEmail={email.trim()}
        customerName={fullName.trim()}
        onClose={() => setPaymentModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

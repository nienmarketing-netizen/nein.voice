import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  BRAND_NAME,
  LEGAL_ENTITY,
  PACKAGE_LIST,
  PackageId,
  PACKAGES,
  SECTION_01_VOICE_TRACKS,
  SECTION_02_VOICE_TRACKS,
  SECTION_03_VOICE_TRACKS,
  SECTION_LEGAL_VOICE_TRACKS,
  SUPPORT_EMAIL,
  SUPPORT_ZALO_URL,
} from '../config';
import { HeroDemoVideo } from '../components/HeroDemoVideo';
import { ComparisonCarousel } from '../components/ComparisonCarousel';
import { ProcessStepsCarousel } from '../components/ProcessStepsCarousel';
import { SectionVoicePlayerBar } from '../components/SectionVoicePlayerBar';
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
    body: 'Các công cụ nhân bản nhanh đọc thanh điệu tiếng Việt bị lơ lớ, ngắt nhịp cứng. Trong khi đó, gói có nhân bản giọng chuyên nghiệp của ElevenLabs (Creator) tốn 22$/tháng (~561.000đ/tháng, ~6,7 triệu/năm — chỉ gồm ~121 phút/tháng, ngưng đóng tiền là mất quyền dùng).',
  },
  {
    num: '03',
    title: 'Muốn giao nhân sự làm 30 video/tháng nhưng phải là giọng của mình',
    body: 'Thương hiệu cá nhân gắn liền với chất giọng riêng. Bạn muốn nhân sự hoặc đội content chủ động dựng video đều đặn mà bạn không cần tự ngồi trước micro mỗi ngày.',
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

const LEGAL_COMMITMENTS_2026 = [
  {
    num: '01',
    title: '100% Xác thực chính chủ',
    body: 'Chỉ nhận huấn luyện giọng của chính bạn hoặc có văn bản ủy quyền hợp pháp; từ chối mọi yêu cầu mạo danh người khác.',
  },
  {
    num: '02',
    title: 'Xóa file thu gốc theo yêu cầu',
    body: 'Bản ghi âm được lưu trữ tách biệt và xóa vĩnh viễn ngay sau nghiệm thu khi bạn yêu cầu (tuân thủ nguyên tắc bảo vệ dữ liệu cá nhân Luật 91/2025/QH15).',
  },
  {
    num: '03',
    title: 'Toàn quyền dùng thương mại',
    body: 'An toàn xuất bản trên Facebook Ads, TikTok, YouTube, khóa học và podcast mà không lo tranh chấp bản quyền giọng đọc.',
  },
  {
    num: '04',
    title: 'Hướng dẫn tuân thủ Luật AI',
    body: 'Tặng kèm tài liệu 1 trang hướng dẫn gắn nhãn nội dung AI đúng quy định Nghị định 142/2026/NĐ-CP để xây kênh bền vững.',
  },
];

export function LandingPage() {
  const currentYear = new Date().getFullYear();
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
  const formSectionRef = useRef<HTMLDivElement | null>(null);
  const [isPastHero, setIsPastHero] = useState(false);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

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

  // Auto-hide mobile sticky CTA when #dang-ky form is visible in viewport
  useEffect(() => {
    const formEl = formSectionRef.current;
    if (!formEl || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsFormVisible(entry.isIntersecting);
      },
      { threshold: 0.08 }
    );

    observer.observe(formEl);
    return () => observer.disconnect();
  }, []);

  // Auto-hide mobile sticky CTA while a form text/select input is focused (virtual keyboard open).
  // Strictly ignores BUTTON elements so tapping package cards never causes layout flicker.
  useEffect(() => {
    const isFormFieldElement = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (isFormFieldElement(e.target)) {
        setIsInputFocused(true);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        setIsInputFocused(isFormFieldElement(document.activeElement));
      }, 0);
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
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

  const showMobileStickyCta =
    isPastHero && !isFormVisible && !isInputFocused && !paymentModal.open;

  return (
    <div className="min-h-screen bg-white text-[#111111]">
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
            className="type-subdisplay text-[#111111] whitespace-nowrap shrink-0"
          >
            {BRAND_NAME}
          </a>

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
        {/* HERO SECTION — Centered Editorial VSL Showcase */}
        <section ref={heroRef} className="border-b border-[#E5E5E5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-4 pb-6 sm:pt-8 sm:pb-10 lg:pt-11 lg:pb-14">
            <div className="flex flex-col items-center text-center">
              <div className="inline-block bg-[#C81E1E] text-white text-xs font-semibold uppercase tracking-wider px-2.5 sm:px-3 py-1 rounded-[4px]">
                HUẤN LUYỆN GIỌNG RIÊNG TIẾNG VIỆT
              </div>

              <h1 className="font-display-editorial text-[clamp(28px,8vw,42px)] sm:text-5xl lg:text-6xl leading-[1.12] text-[#111111] mt-2 sm:mt-3.5 w-full lg:px-0 [text-wrap:normal]">
                <span className="block lg:whitespace-nowrap">
                  <span className="block lg:inline">SỞ HỮU BẢN SAO</span>{' '}
                  <span className="block lg:inline">GIỌNG NÓI CHÍNH CHỦ</span>
                </span>
                <span className="block whitespace-nowrap">
                  <span className="hidden lg:inline">— </span>
                  <span className="text-[#C81E1E]">
                    0{' '}
                    <span className="relative inline-block">
                      PHÍ THUÊ BAO
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                      >
                        <line
                          x1="0"
                          y1="86"
                          x2="100"
                          y2="18"
                          stroke="currentColor"
                          vectorEffect="non-scaling-stroke"
                          className="[stroke-width:2.5px] sm:[stroke-width:3px] lg:[stroke-width:3.5px]"
                        />
                      </svg>
                    </span>
                  </span>{' '}
                  HÀNG THÁNG
                </span>
              </h1>

              <p className="mt-2 sm:mt-3.5 type-body text-[#737373] max-w-2xl">
                Huấn luyện bản sao giọng nói từ chính giọng thật của bạn với công nghệ xử lý thanh
                điệu tiếng Việt chuyên sâu của{' '}
                <strong className="text-[#111111] font-semibold">NEIN // VOICE</strong>. Đọc có
                nhịp thở, nhấn nhá cảm xúc tự nhiên, xuất kèm phụ đề{' '}
                <span className="font-mono-tech text-xs sm:text-sm text-[#111111] bg-[#F5F5F5] px-1.5 py-0.5 border border-[#E5E5E5]">
                  .SRT
                </span>{' '}
                kéo thẳng vào CapCut — không cần thu âm lại, không đóng phí thuê bao hàng tháng.
              </p>

              {/* 16:9 Trained-Voice Demo Video directly above the Primary CTA */}
              <HeroDemoVideo className="w-full max-w-[760px] mt-3.5 sm:mt-6 text-left" />

              <div className="mt-3.5 sm:mt-6 flex flex-col items-center w-full">
                <button
                  type="button"
                  onClick={() => scrollToSection('bang-gia')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white font-semibold uppercase tracking-wide text-sm px-9 py-3.5 sm:py-4 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap [-webkit-tap-highlight-color:transparent]"
                >
                  <span>SỞ HỮU GIỌNG CỦA BẠN</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Trust Strip below Hero */}
          <div className="bg-[#F5F5F5]">
            <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5]">
                {TRUST_METRICS.map((metric) => (
                  <div key={metric.label} className="py-5 px-2 sm:px-5">
                    <div className="type-stat text-[#111111]">
                      {metric.value}
                    </div>
                    <div className="text-xs sm:text-sm text-[#737373] mt-1.5">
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
            <div className="pb-6 sm:pb-8 border-b border-[#111111]">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <div className="type-kicker text-[#C81E1E]">
                    <span className="block">01 / VẤN ĐỀ THỰC TẾ CỦA</span>
                    <span className="block sm:whitespace-nowrap">
                      CEO, GIẢNG VIÊN, CONTENT CREATOR...
                    </span>
                  </div>
                  <h2 className="type-section-title text-[#111111] mt-2 [text-wrap:normal]">
                    <span className="block whitespace-nowrap">VÌ SAO BẠN CẦN</span>
                    <span className="block whitespace-nowrap">BẢN SAO GIỌNG NÓI RIÊNG?</span>
                  </h2>
                </div>
                <p className="type-body text-[#737373] max-w-sm">
                  Giữ nguyên dấu ấn cá nhân trong từng video mà không còn bị kẹt hàng giờ trước micro.
                </p>
              </div>

              <div className="mt-5 sm:mt-6">
                <SectionVoicePlayerBar
                  sectionId="section_01"
                  sectionLabel="mục 01"
                  tracks={SECTION_01_VOICE_TRACKS}
                  theme="light"
                />
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {PAIN_POINTS.map((card) => (
                <article
                  key={card.num}
                  className="bg-[#F5F5F5] border border-[#E5E5E5] p-6 sm:p-7 flex flex-col justify-between"
                >
                  <div>
                    <div className="type-stat text-[#111111] pb-4 border-b border-[#E5E5E5]">
                      {card.num}
                    </div>
                    <h3 className="mt-5 type-card-title text-[#C81E1E]">
                      {card.title}
                    </h3>
                    <p className="mt-3 type-body text-[#737373]">
                      {card.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 02: CUSTOM VOICE MODEL COMPARISON */}
        <section id="so-sanh" className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-6 sm:pb-8 border-b border-[#111111]">
              <div className="type-kicker text-[#C81E1E]">
                02 / ĐỐI CHIẾU CÔNG NGHỆ
              </div>
              <h2 className="type-section-title text-[#111111] mt-2">
                KHÁC BIỆT CỦA MÔ HÌNH GIỌNG HUẤN LUYỆN RIÊNG
              </h2>
              <div className="mt-5 sm:mt-6">
                <SectionVoicePlayerBar
                  sectionId="section_02"
                  sectionLabel="mục 02"
                  tracks={SECTION_02_VOICE_TRACKS}
                  theme="light"
                />
              </div>
            </div>

            <ComparisonCarousel onScrollToPricing={() => scrollToSection('bang-gia')} />
          </div>
        </section>

        {/* SECTION 03: 3-STEP 24H PROCESS */}
        <section id="quy-trinh" className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-[#F5F5F5]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-6 sm:pb-8 border-b border-[#111111]">
              <div className="type-kicker text-[#C81E1E]">
                03 / QUY TRÌNH GỌN GÀNG
              </div>
              <h2 className="type-section-title text-[#111111] mt-2 [text-wrap:normal]">
                <span className="block">QUY TRÌNH 3 BƯỚC</span>
                <span className="block">SỞ HỮU TRONG 24 GIỜ</span>
              </h2>
              <div className="mt-5 sm:mt-6">
                <SectionVoicePlayerBar
                  sectionId="section_03"
                  sectionLabel="mục 03"
                  tracks={SECTION_03_VOICE_TRACKS}
                  theme="muted"
                />
              </div>
            </div>

            <ProcessStepsCarousel steps={PROCESS_STEPS} />
          </div>
        </section>

        {/* TRUST BAND: OWNERSHIP & LEGAL COMPLIANCE */}
        <section
          aria-label={`Cam kết chính chủ và bảo mật dữ liệu giọng nói ${currentYear}`}
          className="bg-[#111111] text-white border-b border-[#111111] py-16 sm:py-20"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-6 sm:pb-8 border-b border-white/15">
              <div className="type-kicker text-[#F87171]">
                CHÍNH CHỦ &amp; PHÁP LÝ {currentYear}
              </div>
              <h2 className="type-section-title text-white mt-2 [text-wrap:normal]">
                <span className="block">CAM KẾT CHÍNH CHỦ &amp; BẢO MẬT</span>
                <span className="block">DỮ LIỆU GIỌNG NÓI {currentYear}</span>
              </h2>
              <div className="mt-5 sm:mt-6">
                <SectionVoicePlayerBar
                  sectionId="section_legal"
                  sectionLabel={`mục Cam kết chính chủ & Pháp lý ${currentYear}`}
                  tracks={SECTION_LEGAL_VOICE_TRACKS}
                  theme="dark"
                />
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {LEGAL_COMMITMENTS_2026.map((item) => (
                <article
                  key={item.num}
                  className="border border-white/15 bg-white/[0.04] p-6 flex flex-col"
                >
                  <h3 className="type-card-title text-white">
                    <span className="font-mono-tech text-[#F87171] mr-1.5">
                      {item.num} ·
                    </span>
                    {item.title}
                  </h3>
                  <p className="mt-3 type-body text-[#D4D4D4]">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 04: PRICING & LEAD / CHECKOUT FORM */}
        <section id="bang-gia" className="border-b border-[#E5E5E5] py-16 sm:py-20 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="pb-8 border-b border-[#111111]">
              <div className="type-kicker text-[#C81E1E]">
                04 / ĐẦU TƯ 1 LẦN · DÙNG TRỌN ĐỜI
              </div>
              <h2 className="type-section-title text-[#111111] mt-2">
                BẢNG GIÁ &amp; ĐĂNG KÝ NGAY
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left 6 Cols: Selectable Packages + Risk Reversal Box */}
              <div className="lg:col-span-6 space-y-5">
                <div role="radiogroup" aria-label="Chọn gói dịch vụ" className="space-y-5">
                  {PACKAGE_LIST.map((pkg) => {
                    const isSelected = selectedPackageId === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setSelectedPackageId(pkg.id)}
                        className={`w-full text-left p-6 border transition-colors duration-150 cursor-pointer block [-webkit-tap-highlight-color:transparent] ${
                          isSelected
                            ? 'border-[#111111] bg-[#F5F5F5]'
                            : 'border-[#E5E5E5] bg-white hover:border-[#111111]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-[4px] ${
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
                          <h3 className="type-card-title text-[#111111]">{pkg.name}</h3>
                          <div className="type-stat text-[#C81E1E]">
                            {formatVnd(pkg.price)}
                          </div>
                        </div>

                        {pkg.remainingPrice > 0 && (
                          <div className="mt-1.5 font-mono-tech text-xs text-[#737373]">
                            Tổng gói: {formatVnd(pkg.totalPrice)} · Còn{' '}
                            {formatVnd(pkg.remainingPrice)} trả sau khi duyệt mẫu
                          </div>
                        )}

                        <p className="mt-2.5 type-body text-[#737373]">
                          {pkg.subtitle}
                        </p>

                        <ul className="mt-4 pt-4 border-t border-[#E5E5E5] space-y-2 type-body text-[#111111]">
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
                </div>

                {/* Risk Reversal Guarantee Box — Full Brick-Red Hairline Border */}
                <div className="border border-[#C81E1E] bg-white p-6">
                  <div className="flex items-start gap-3.5">
                    <ShieldCheck className="w-6 h-6 text-[#C81E1E] shrink-0 mt-0.5" />
                    <div>
                      <div className="type-subdisplay text-[#C81E1E]">
                        CAM KẾT HOÀN TIỀN 100%
                      </div>
                      <p className="mt-1.5 type-body text-[#111111]">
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
                ref={formSectionRef}
                className="lg:col-span-6 border border-[#111111] bg-white p-6 sm:p-8"
              >
                <div className="pb-5 border-b border-[#E5E5E5]">
                  <div className="type-kicker text-[#737373]">
                    THÔNG TIN KHỞI TẠO HỒ SƠ GIỌNG NÓI
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-4">
                    <h3 className="type-subdisplay text-[#111111]">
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
                      inputMode="tel"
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
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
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
                    className="w-full inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] disabled:opacity-60 text-white font-semibold uppercase tracking-wide text-sm px-6 py-4 rounded-[6px] transition-colors cursor-pointer"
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
                <div className="type-kicker text-[#C81E1E]">
                  05 / GIẢI ĐÁP
                </div>
                <h2 className="type-section-title text-[#111111] mt-2">
                  CÂU HỎI THƯỜNG GẶP
                </h2>
                <p className="mt-4 type-body text-[#737373]">
                  Cần trao đổi thêm về đặc thù giọng nói hoặc quy trình triển khai cho đội ngũ của bạn?
                </p>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('click_zalo_consult', { location: 'faq' })}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#C81E1E] hover:underline underline-offset-4"
                >
                  <span>Nhắn trực tiếp qua Zalo Studio</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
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
      <footer className="border-t border-[#111111] bg-[#F5F5F5] pt-10 pb-24 md:py-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="type-subdisplay text-[#111111]">
              {BRAND_NAME}
            </div>
            <p className="text-xs text-[#737373] mt-1">
              <span className="sm:hidden">
                Dịch vụ huấn luyện bản sao giọng nói AI chính chủ chuẩn thanh điệu tiếng Việt
              </span>
              <span className="hidden sm:inline">
                Dịch vụ huấn luyện bản sao giọng nói AI chính chủ tiếng Việt — chuẩn phòng thu.
              </span>
            </p>
            <div className="mt-2 pt-2 border-t border-[#E5E5E5] space-y-0.5 text-xs text-[#737373]">
              <p className="font-mono-tech">
                Đơn vị vận hành: <span className="text-[#111111] font-medium">{LEGAL_ENTITY.operatorName}</span>
              </p>
              {LEGAL_ENTITY.taxId.trim() && (
                <p className="font-mono-tech">
                  Mã số thuế: <span className="text-[#111111]">{LEGAL_ENTITY.taxId.trim()}</span>
                </p>
              )}
              {LEGAL_ENTITY.address.trim() && (
                <p>
                  Địa chỉ: <span className="text-[#111111]">{LEGAL_ENTITY.address.trim()}</span>
                </p>
              )}
            </div>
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
              onClick={() => trackEvent('click_zalo_consult', { location: 'footer' })}
              className="hover:text-[#C81E1E] font-semibold text-[#111111] transition-colors"
            >
              Zalo Hỗ trợ →
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom CTA Bar — appears after Hero, auto-hides when form is visible or keyboard is active */}
      {showMobileStickyCta && (
        <div
          data-testid="mobile-sticky-cta"
          className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white border-t border-[#111111] px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3 min-h-[56px] h-auto"
        >
          <div className="min-w-0">
            <div className="text-xs text-[#737373] truncate">{activePackage.name}</div>
            <div className="font-mono-tech text-sm font-bold text-[#111111]">
              {formatVnd(activePackage.price)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => scrollToSection('dang-ky')}
            className="inline-flex items-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs sm:text-sm font-semibold uppercase tracking-wide px-4 py-2.5 rounded-[6px] whitespace-nowrap shrink-0 cursor-pointer [-webkit-tap-highlight-color:transparent]"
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

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Lock,
  Mic,
  Smartphone,
  Video,
} from 'lucide-react';
import { SUPPORT_EMAIL, SUPPORT_ZALO_URL } from '../config';
import { BrandWordmark } from '../components/BrandWordmark';
import { ProtectedScriptViewer } from '../components/ProtectedScriptViewer';
import { VoiceUploader } from '../components/VoiceUploader';
import { verifyUploadToken, VerifyTokenResponse } from '../utils/api';
import {
  PREVIEW_STUDIO_ORDER,
  PREVIEW_STUDIO_TOKEN,
  shouldUseUnlockedStudioPreview,
} from '../utils/previewHost';
import { trackEvent } from '../utils/tracking';

const SELF_RECORD_RULES = [
  {
    num: '01',
    title: 'Phòng kín, tắt quạt & máy lạnh ồn',
    desc: 'Chọn phòng nhỏ có rèm/chăn gối hoặc tủ quần áo để triệt tiêu tiếng vang (echo). Tắt quạt máy, điều hòa ồn và đóng kín cửa sổ.',
  },
  {
    num: '02',
    title: 'Đặt điện thoại / mic cách miệng 15–20cm, chếch góc 30°',
    desc: 'Không để miệng dí sát mic hoặc thổi thẳng hơi vào mic để tránh tiếng phụt gió ở các âm P, B, Ph.',
  },
  {
    num: '03',
    title: 'Chọn chất lượng thu âm cao nhất (Lossless / WAV / M4A)',
    desc: 'Trên iPhone mở Voice Memos (Ghi âm) → Cài đặt → Chất lượng âm thanh → Lossless. Trên Android chọn Ghi âm định dạng WAV hoặc M4A bitrate cao.',
  },
  {
    num: '04',
    title: 'Ngắt nghỉ rõ 0,5–1 giây giữa các câu — vấp không cần dừng',
    desc: 'Đọc vấp chữ nào bạn chỉ cần im lặng 1 giây rồi đọc lại trọn câu đó. KHÔNG cần bấm dừng ghi âm, hệ thống làm sạch sẽ tự cắt bỏ đoạn vấp.',
  },
  {
    num: '05',
    title: 'Có thể chia thành 6 file nhỏ theo 6 phân đoạn',
    desc: 'Chia từng phần (2–2,5 phút/file) giúp bạn giữ hơi tốt hơn, dễ kiểm soát tiến độ và tải lên cực nhanh từ điện thoại.',
  },
];

interface UploadPageProps {
  previewUnlocked?: boolean;
}

export function UploadPage({ previewUnlocked = false }: UploadPageProps) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPreviewUnlocked = shouldUseUnlockedStudioPreview(
    hostname,
    location.search,
    previewUnlocked
  );

  const orderParam = (searchParams.get('order') || '').trim().toUpperCase();
  const tokenParam = (searchParams.get('token') || '').trim();

  const [loading, setLoading] = useState(!isPreviewUnlocked);
  const [authData, setAuthData] = useState<VerifyTokenResponse | null>(
    isPreviewUnlocked ? { ok: true, valid: true, order: PREVIEW_STUDIO_ORDER } : null
  );
  const [guideTab, setGuideTab] = useState<'SELF_RECORD' | 'EXISTING_MEDIA'>('SELF_RECORD');
  const [guideOpen, setGuideOpen] = useState(true);
  const [copiedDeviceLink, setCopiedDeviceLink] = useState(false);
  const [protectionToast, setProtectionToast] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);

  // Lookup form state for locked screen
  const [manualOrder, setManualOrder] = useState(orderParam);
  const [manualToken, setManualToken] = useState(tokenParam);

  useEffect(() => {
    const existingMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (existingMeta) {
      const prevContent = existingMeta.getAttribute('content');
      existingMeta.setAttribute('content', 'noindex, nofollow');
      return () => {
        if (prevContent === null) {
          existingMeta.removeAttribute('content');
        } else {
          existingMeta.setAttribute('content', prevContent);
        }
      };
    }

    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      if (meta.parentNode) {
        meta.parentNode.removeChild(meta);
      }
    };
  }, []);

  useEffect(() => {
    trackEvent('PageView', { page: '/upload', orderCode: orderParam || undefined });
  }, [orderParam]);

  useEffect(() => {
    if (isPreviewUnlocked) {
      setAuthData({ ok: true, valid: true, order: PREVIEW_STUDIO_ORDER });
      setLoading(false);
      return;
    }

    let cancelled = false;
    const verify = async () => {
      setLoading(true);
      try {
        const res = await verifyUploadToken(orderParam, tokenParam);
        if (!cancelled) {
          setAuthData(res);
          if (res.valid && res.order) {
            setUploadedFiles(res.order.uploadedFiles || []);
          }
        }
      } catch {
        if (!cancelled) {
          setAuthData({
            ok: false,
            valid: false,
            error: 'Không thể kết nối máy chủ xác thực lúc này. Vui lòng thử lại.',
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void verify();
    return () => {
      cancelled = true;
    };
  }, [isPreviewUnlocked, orderParam, tokenParam]);

  const showProtectionNotice = useCallback(() => {
    setProtectionToast(true);
    window.setTimeout(() => setProtectionToast(false), 2600);
  }, []);

  // Global keyboard shortcut protection on /upload (Ctrl/Cmd + C, A, S, P, U)
  useEffect(() => {
    if (!authData?.valid) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 's' || key === 'p' || key === 'u') {
          e.preventDefault();
          showProtectionNotice();
          return;
        }
        if ((key === 'c' || key === 'a') && !isEditable) {
          e.preventDefault();
          showProtectionNotice();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authData?.valid, showProtectionNotice]);

  const handleCopyCrossDeviceLink = async () => {
    const fullUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(fullUrl);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = fullUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedDeviceLink(true);
    window.setTimeout(() => setCopiedDeviceLink(false), 2400);
  };

  const handleManualUnlock = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedOrder = manualOrder.trim().toUpperCase();
    const cleanedToken = manualToken.trim();
    if (!cleanedOrder || !cleanedToken) return;
    navigate(
      `/upload?order=${encodeURIComponent(cleanedOrder)}&token=${encodeURIComponent(cleanedToken)}`
    );
  };

  return (
    <div className="min-h-screen bg-white text-[#111111]">
      {/* Minimal 3-Zone Studio Portal Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E5E5E5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-6">
          <Link
            to={isPreviewUnlocked ? '/?view=landing' : '/'}
            className="inline-flex items-center shrink-0"
          >
            <BrandWordmark className="text-[22px] sm:text-[26px] text-[#111111]" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#737373]">
            {authData?.valid ? (
              <>
                <a
                  href="#huong-dan-thu"
                  className="hover:text-[#111111] transition-colors whitespace-nowrap"
                >
                  Hướng dẫn thu âm
                </a>
                <a
                  href="#kich-ban-doc"
                  className="hover:text-[#111111] transition-colors whitespace-nowrap"
                >
                  Kịch bản 6 phần
                </a>
                <a
                  href="#tai-file-len"
                  className="hover:text-[#111111] transition-colors whitespace-nowrap"
                >
                  Tải file lên
                </a>
              </>
            ) : (
              <Link
                to="/ldp"
                className="inline-flex items-center gap-1.5 hover:text-[#111111] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Về trang giới thiệu</span>
              </Link>
            )}
          </nav>

          <a
            href={SUPPORT_ZALO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] text-xs sm:text-sm font-semibold px-4 py-2 rounded-[6px] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Hỗ trợ Zalo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {loading ? (
          <div className="border border-[#E5E5E5] bg-[#F5F5F5] p-12 text-center">
            <div className="font-mono-tech text-xs uppercase tracking-widest text-[#737373]">
              ĐANG XÁC THỰC QUYỀN TRUY CẬP PHÒNG THU...
            </div>
            <div className="font-display-editorial text-3xl text-[#111111] mt-2">
              {orderParam || 'KIỂM TRA ĐƠN HÀNG'}
            </div>
          </div>
        ) : !authData?.valid || !authData.order ? (
          /* Locked Access Screen */
          <div className="max-w-xl mx-auto border border-[#111111] bg-white p-6 sm:p-10">
            <div className="w-12 h-12 border border-[#111111] bg-[#F5F5F5] flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#C81E1E]" />
            </div>

            <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E] mt-5">
              TRANG NỘI BỘ DÀNH RIÊNG CHO KHÁCH ĐÃ THANH TOÁN
            </div>
            <h1 className="font-display-editorial text-3xl sm:text-4xl text-[#111111] mt-2">
              LIÊN KẾT KHÔNG HỢP LỆ HOẶC ĐƠN HÀNG CHƯA ĐƯỢC XÁC NHẬN THANH TOÁN
            </h1>
            <p className="mt-3 text-sm text-[#737373] leading-relaxed">
              Vui lòng mở đúng liên kết trong Email xác nhận thanh toán từ{' '}
              <span className="font-mono-tech text-[#111111]">{SUPPORT_EMAIL}</span>, hoặc nhập lại
              Mã đơn hàng &amp; Mã xác thực bên dưới.
            </p>

            <form onSubmit={handleManualUnlock} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="manualOrder"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#111111] mb-1.5"
                >
                  Mã đơn hàng (VD: VC849201)
                </label>
                <input
                  id="manualOrder"
                  type="text"
                  required
                  value={manualOrder}
                  onChange={(e) => setManualOrder(e.target.value)}
                  placeholder="VC849201"
                  className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 font-mono-tech text-sm outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="manualToken"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#111111] mb-1.5"
                >
                  Mã xác thực (Token trong Email)
                </label>
                <input
                  id="manualToken"
                  type="text"
                  required
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Dán chuỗi token từ email xác nhận..."
                  className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 font-mono-tech text-sm outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white font-semibold uppercase tracking-wide text-sm px-5 py-3.5 rounded-[6px] transition-colors cursor-pointer"
                >
                  <span>Mở phòng thu âm</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] font-semibold text-sm px-5 py-3.5 rounded-[6px] transition-colors whitespace-nowrap"
                >
                  Liên hệ Zalo hỗ trợ
                </a>
              </div>
            </form>

            <div className="mt-6 pt-5 border-t border-[#E5E5E5]">
              <Link
                to="/ldp"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C81E1E] hover:underline"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại trang đăng ký dịch vụ</span>
              </Link>
            </div>
          </div>
        ) : (
          /* Authenticated Studio Upload Portal */
          <div className="space-y-8">
            {/* Order Status Strip + Cross-Device Handoff Button */}
            <section
              aria-label="Thông tin đơn hàng đã xác thực"
              className="border border-[#111111] bg-[#F5F5F5] p-5 sm:p-6"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 flex-1">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#737373]">
                      Mã đơn hàng
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base font-bold text-[#111111] mt-0.5">
                      {authData.order.orderCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#737373]">
                      Chủ giọng nói
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base font-semibold text-[#111111] mt-0.5 truncate">
                      {authData.order.fullName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#737373]">
                      Email nhận bàn giao
                    </div>
                    <div className="font-mono-tech text-xs sm:text-sm font-medium text-[#111111] mt-1 truncate">
                      {authData.order.email}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#737373]">
                      Trạng thái
                    </div>
                    <div className="font-mono-tech text-xs sm:text-sm font-bold text-[#C81E1E] mt-1">
                      {uploadedFiles.length > 0 || authData.order.status === 'UPLOADED'
                        ? 'ĐÃ NHẬN FILE · CHỜ HUẤN LUYỆN'
                        : 'ĐÃ THANH TOÁN'}
                    </div>
                  </div>
                </div>

                {/* Mandatory Cross-Device Copy Link Button */}
                <div className="pt-3 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#E5E5E5] lg:pl-6 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyCrossDeviceLink}
                    className="w-full lg:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-[#111111] hover:text-white text-[#111111] border border-[#111111] text-xs font-semibold px-4 py-2.5 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedDeviceLink ? (
                      <>
                        <Check className="w-4 h-4 text-[#C81E1E]" />
                        <span>Đã sao chép link phòng thu</span>
                      </>
                    ) : (
                      <>
                        <Smartphone className="w-4 h-4" />
                        <span>Sao chép link để mở trên thiết bị khác</span>
                        <Copy className="w-3.5 h-3.5 opacity-70" />
                      </>
                    )}
                  </button>
                  <p className="text-[11px] text-[#737373] mt-1.5 lg:text-right">
                    Mở kịch bản trên máy tính, tải file từ điện thoại dễ dàng.
                  </p>
                </div>
              </div>
            </section>

            {/* BLOCK 1: Recording Guide (Collapsible 2-Tab Guide) */}
            <section
              id="huong-dan-thu"
              aria-label="Hướng dẫn thu âm chuẩn 9/10"
              className="border border-[#111111] bg-white"
            >
              <button
                type="button"
                onClick={() => setGuideOpen((o) => !o)}
                aria-expanded={guideOpen}
                className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 bg-white hover:bg-[#F5F5F5] transition-colors cursor-pointer text-left"
              >
                <div>
                  <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
                    BƯỚC 01 · HƯỚNG DẪN CHUẨN PHÒNG THU
                  </div>
                  <h1 className="font-display-editorial text-2xl sm:text-3xl text-[#111111] mt-0.5">
                    CHUẨN BỊ FILE GIỌNG ĐẠT CHẤT LƯỢNG 9/10
                  </h1>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#111111] shrink-0 transition-transform duration-200 ${
                    guideOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {guideOpen && (
                <div className="border-t border-[#E5E5E5] p-5 sm:p-6">
                  {/* 2-Tab Selector */}
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                    role="tablist"
                    aria-label="Chọn phương án chuẩn bị giọng nói"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={guideTab === 'SELF_RECORD'}
                      onClick={() => setGuideTab('SELF_RECORD')}
                      className={`flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                        guideTab === 'SELF_RECORD'
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#F5F5F5] text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                      }`}
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Tự thu mới bằng điện thoại / mic (Khuyên dùng · 9/10)</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={guideTab === 'EXISTING_MEDIA'}
                      onClick={() => setGuideTab('EXISTING_MEDIA')}
                      className={`flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                        guideTab === 'EXISTING_MEDIA'
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-[#F5F5F5] text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                      }`}
                    >
                      <Video className="w-4 h-4 shrink-0" />
                      <span>Gửi video / audio cũ đã có sẵn (Đạt 8–8,5/10)</span>
                    </button>
                  </div>

                  {guideTab === 'SELF_RECORD' ? (
                    <div className="mt-5 grid grid-cols-1 md:grid-cols-5 gap-4">
                      {SELF_RECORD_RULES.map((rule) => (
                        <div
                          key={rule.num}
                          className="bg-[#F5F5F5] border border-[#E5E5E5] p-4"
                        >
                          <div className="font-display-editorial text-2xl text-[#C81E1E]">
                            {rule.num}
                          </div>
                          <h3 className="mt-2 text-sm font-bold text-[#111111] leading-snug">
                            {rule.title}
                          </h3>
                          <p className="mt-1.5 text-xs text-[#737373] leading-relaxed">
                            {rule.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-5 bg-[#F5F5F5] border border-[#E5E5E5] p-5 sm:p-6">
                      <h3 className="text-base font-bold text-[#111111]">
                        Tiêu chuẩn gom video / audio cũ để tách giọng hiệu quả
                      </h3>
                      <ul className="mt-3 space-y-2 text-sm text-[#111111]">
                        <li>
                          • Gom từ <strong>3–6 video hoặc bản ghi âm</strong> (tổng thời lượng nói
                          khoảng <strong>20–30 phút</strong>).
                        </li>
                        <li>
                          • Ưu tiên video quay trong phòng kín, giọng nói rõ ràng, ít hoặc không có
                          nhạc nền lớn.
                        </li>
                        <li>
                          • Tránh clip phỏng vấn nhiều người nói đè lên nhau hoặc quay ngoài đường
                          nhiều tiếng còi xe.
                        </li>
                        <li>
                          • Nếu tổng dung lượng video lớn hơn 500MB, bạn có thể dán trực tiếp link
                          Google Drive / YouTube vào ô dự phòng ở bước Tải file bên dưới.
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* BLOCK 2: View-Only Protected Script Viewer */}
            <div id="kich-ban-doc">
              <ProtectedScriptViewer
                orderCode={authData.order.orderCode}
                customerEmail={authData.order.email}
                onTriggerProtectionNotice={showProtectionNotice}
              />
            </div>

            {/* BLOCK 3: Multi-File Voice / Video Uploader */}
            <VoiceUploader
              orderCode={authData.order.orderCode}
              token={isPreviewUnlocked ? PREVIEW_STUDIO_TOKEN : tokenParam}
              customerName={authData.order.fullName}
              previouslyUploadedFiles={uploadedFiles}
              onUploadCompleted={(newFiles) => {
                setUploadedFiles((prev) => Array.from(new Set([...prev, ...newFiles])));
              }}
            />
          </div>
        )}
      </main>

      {/* Subtle Protection Toast */}
      {protectionToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#111111] text-white border border-white/20 px-4 py-3 text-xs sm:text-sm font-medium max-w-sm"
        >
          Tài liệu thu âm chỉ hỗ trợ xem trực tiếp trên trình duyệt.
        </div>
      )}
    </div>
  );
}

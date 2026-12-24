import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Globe,
  Monitor,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  evaluateSeoChecklist,
  extractDomainDisplay,
  parseJsonLdSummary,
  readDocumentSeoSnapshot,
  SeoHeadSnapshot,
} from '../utils/seoMeta';

const ICON_ASSETS = [
  {
    name: 'favicon.svg',
    path: '/favicon.svg',
    spec: 'Vector SVG · Tab trình duyệt hiện đại',
    displaySize: 'w-12 h-12',
    rounded: false,
  },
  {
    name: 'favicon-32x32.png',
    path: '/favicon-32x32.png',
    spec: '32 × 32 px · PNG chuẩn trình duyệt',
    displaySize: 'w-8 h-8',
    rounded: false,
  },
  {
    name: 'favicon.ico',
    path: '/favicon.ico',
    spec: '16 + 32 px · Dự phòng trình duyệt cũ',
    displaySize: 'w-8 h-8',
    rounded: false,
  },
  {
    name: 'apple-touch-icon.png',
    path: '/apple-touch-icon.png',
    spec: '180 × 180 px · Màn hình chính iOS',
    displaySize: 'w-14 h-14',
    rounded: true,
  },
  {
    name: 'favicon-192x192.png',
    path: '/favicon-192x192.png',
    spec: '192 × 192 px · Android / Manifest',
    displaySize: 'w-14 h-14',
    rounded: true,
  },
  {
    name: 'favicon-512x512.png',
    path: '/favicon-512x512.png',
    spec: '512 × 512 px · Schema Logo / PWA',
    displaySize: 'w-14 h-14',
    rounded: true,
  },
];

export function SocialMetaPreviewPage() {
  const [snapshot, setSnapshot] = useState<SeoHeadSnapshot | null>(null);
  const [showSafeGrid, setShowSafeGrid] = useState(false);
  const [serpViewport, setSerpViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [showJsonLd, setShowJsonLd] = useState(false);
  const [ogMetrics, setOgMetrics] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setSnapshot(readDocumentSeoSnapshot(document));
  }, []);

  const checklist = useMemo(
    () => (snapshot ? evaluateSeoChecklist(snapshot) : []),
    [snapshot]
  );

  const jsonLdSummary = useMemo(
    () => (snapshot ? parseJsonLdSummary(snapshot.jsonLdRaw) : null),
    [snapshot]
  );

  const passedCount = checklist.filter((item) => item.ok).length;
  const domain = extractDomainDisplay(snapshot?.ogUrl || snapshot?.canonical || 'https://voice.nein.vn/');
  const ogTitle =
    snapshot?.ogTitle ||
    snapshot?.title ||
    'NEIN // VOICE — Nhân Bản Giọng Nói AI Chính Chủ Chuẩn Phòng Thu';
  const ogDescription =
    snapshot?.ogDescription ||
    snapshot?.description ||
    'Sở hữu bản sao giọng nói AI chính chủ huấn luyện riêng từ giọng thật của bạn. Thanh toán 1 lần, 0đ phí thuê bao hàng tháng, bàn giao trong 24 giờ.';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111]">
      {/* Sticky Top Bar with Preview Mode Switcher */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E5E5E5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt="NEIN // VOICE favicon"
              referrerPolicy="no-referrer"
              className="w-8 h-8 shrink-0"
            />
            <div className="flex flex-col">
              <span className="font-display-editorial text-xl leading-none tracking-wide text-[#111111]">
                NEIN // VOICE
              </span>
              <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#737373] mt-0.5">
                SEO · Social Share · Favicon Preview
              </span>
            </div>
          </div>

          <nav aria-label="Chuyển chế độ xem trước" className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-[#111111] text-white text-xs font-semibold px-3 py-2 rounded-[6px]">
              <Eye className="w-3.5 h-3.5" />
              <span>Social &amp; SEO</span>
            </span>
            <Link
              to="/?view=landing"
              className="inline-flex items-center gap-1.5 bg-white hover:bg-[#F5F5F5] text-[#111111] border border-[#D4D4D4] text-xs font-semibold px-3 py-2 rounded-[6px] transition-colors"
            >
              <span>Xem Landing Page</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#737373]" />
            </Link>
            <Link
              to="/?view=upload"
              className="inline-flex items-center gap-1.5 bg-white hover:bg-[#F5F5F5] text-[#111111] border border-[#D4D4D4] text-xs font-semibold px-3 py-2 rounded-[6px] transition-colors"
            >
              <span>Xem Phòng Thu</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {/* Summary Header */}
        <section className="bg-white border border-[#E5E5E5] rounded-[10px] p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-[#C81E1E] text-white font-mono-tech text-[11px] font-semibold uppercase tracking-widest px-2.5 py-1 rounded-[4px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>SẴN SÀNG CHẠY ADS &amp; SHARE SOCIAL</span>
              </div>
              <h1 className="type-section-title text-[#111111] mt-3">
                BẢN XEM TRƯỚC SOCIAL CARD, GOOGLE &amp; FAVICON
              </h1>
              <p className="type-body text-[#525252] mt-2 max-w-2xl">
                Toàn bộ dữ liệu dưới đây được đọc trực tiếp từ thẻ{' '}
                <code className="font-mono-tech text-xs bg-[#F5F5F5] px-1.5 py-0.5 rounded border border-[#E5E5E5]">
                  &lt;head&gt;
                </code>{' '}
                và file ảnh thực tế trong thư mục{' '}
                <code className="font-mono-tech text-xs bg-[#F5F5F5] px-1.5 py-0.5 rounded border border-[#E5E5E5]">
                  public/
                </code>{' '}
                của landing page.
              </p>
            </div>

            <div className="flex items-center gap-4 bg-[#F5F5F5] border border-[#E5E5E5] rounded-[8px] px-4 py-3 shrink-0">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0" />
              <div>
                <div className="font-mono-tech text-xs uppercase tracking-wider text-[#525252]">
                  Kiểm định tự động
                </div>
                <div className="text-lg font-bold text-[#111111]">
                  {passedCount}/{checklist.length || 7} tiêu chí đạt chuẩn
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 01: Full OG Cover Showcase */}
        <section aria-labelledby="og-cover-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="type-kicker text-[#C81E1E]">01 · ẢNH BÌA CHIA SẺ (OG:IMAGE)</div>
              <h2 id="og-cover-heading" className="type-subdisplay text-[#111111] mt-1">
                PUBLIC/OG-COVER.PNG · CHUẨN 1200 × 630 PX
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {ogMetrics && (
                <span className="font-mono-tech text-xs bg-white border border-[#E5E5E5] text-[#111111] px-3 py-1.5 rounded-[6px]">
                  Thực tế: {ogMetrics.width} × {ogMetrics.height} px (
                  {(ogMetrics.width / ogMetrics.height).toFixed(2)}:1)
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowSafeGrid((prev) => !prev)}
                aria-pressed={showSafeGrid}
                className={`text-xs font-semibold px-3 py-1.5 rounded-[6px] border transition-colors cursor-pointer ${
                  showSafeGrid
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-[#D4D4D4] hover:bg-[#F5F5F5]'
                }`}
              >
                {showSafeGrid ? 'Ẩn khung an toàn' : 'Hiện khung an toàn'}
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-[10px] p-3 sm:p-5">
            <div className="relative w-full aspect-[1200/630] rounded-[6px] overflow-hidden border border-[#E5E5E5] bg-[#0D0D0D]">
              <img
                src="/og-cover.png"
                alt={snapshot?.ogImageAlt || 'NEIN // VOICE Social Cover 1200x630'}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  setOgMetrics({ width: img.naturalWidth, height: img.naturalHeight });
                }}
                className="w-full h-full object-cover block"
              />
              {showSafeGrid && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                >
                  <div className="absolute inset-[7%] border-2 border-dashed border-[#22C55E]/90 rounded-[4px]" />
                  <span className="absolute top-[7.5%] right-[7.5%] bg-[#111111]/85 text-[#4ADE80] font-mono-tech text-[11px] px-2 py-0.5 rounded">
                    Vùng an toàn không bị crop (Facebook / Zalo / X)
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 02: Realistic Platform Share Previews */}
        <section aria-labelledby="platform-preview-heading" className="space-y-4">
          <div>
            <div className="type-kicker text-[#C81E1E]">02 · MÔ PHỎNG HIỂN THỊ THỰC TẾ</div>
            <h2 id="platform-preview-heading" className="type-subdisplay text-[#111111] mt-1">
              FACEBOOK · ZALO · X (TWITTER) · GOOGLE SEARCH
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Facebook / Meta Ads Preview */}
            <article className="bg-white border border-[#E5E5E5] rounded-[10px] p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Facebook / Meta Ads Feed
                </span>
                <span className="font-mono-tech text-[11px] text-[#737373]">1.91:1 Large Card</span>
              </div>

              <div className="border border-[#DADDE1] rounded-[8px] overflow-hidden bg-[#F2F3F5] my-auto">
                <div className="aspect-[1200/630] bg-[#0D0D0D] overflow-hidden">
                  <img
                    src="/og-cover.png"
                    alt="Facebook OpenGraph preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <div className="px-3.5 py-3 bg-[#F2F3F5] border-t border-[#DADDE1]">
                  <div className="text-[11px] uppercase tracking-wide text-[#606770] font-medium">
                    {domain}
                  </div>
                  <div className="text-[15px] font-bold text-[#1D2129] leading-snug mt-0.5 line-clamp-2">
                    {ogTitle}
                  </div>
                  <div className="text-[13px] text-[#606770] leading-snug mt-1 line-clamp-2">
                    {ogDescription}
                  </div>
                </div>
              </div>
            </article>

            {/* Zalo / Messenger Share Bubble Preview */}
            <article className="bg-white border border-[#E5E5E5] rounded-[10px] p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Zalo / Messenger Chat Bubble
                </span>
                <span className="font-mono-tech text-[11px] text-[#737373]">Link Share Card</span>
              </div>

              <div className="bg-[#E8EEF5] rounded-[8px] p-4 sm:p-5 flex justify-end my-auto">
                <div className="w-full max-w-[360px] bg-white rounded-[12px] overflow-hidden shadow-xs border border-[#D3DCE6]">
                  <div className="px-3.5 py-2.5 text-[13px] text-[#0068FF] underline break-all bg-[#E5F1FF]/60 border-b border-[#E5E7EB]">
                    https://{domain}/
                  </div>
                  <div className="aspect-[1200/630] bg-[#0D0D0D] overflow-hidden">
                    <img
                      src="/og-cover.png"
                      alt="Zalo link share preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="p-3.5">
                    <div className="text-[14px] font-bold text-[#111111] leading-snug line-clamp-2">
                      {ogTitle}
                    </div>
                    <div className="text-[12px] text-[#525252] leading-relaxed mt-1 line-clamp-2">
                      {ogDescription}
                    </div>
                    <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-[#F0F0F0]">
                      <img
                        src="/favicon-32x32.png"
                        alt="Favicon"
                        referrerPolicy="no-referrer"
                        className="w-3.5 h-3.5 rounded-[2px]"
                      />
                      <span className="text-[11px] text-[#737373] font-medium">{domain}</span>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            {/* X / Twitter Summary Large Image Preview */}
            <article className="bg-white border border-[#E5E5E5] rounded-[10px] p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  X (Twitter) Card
                </span>
                <span className="font-mono-tech text-[11px] text-[#737373]">
                  summary_large_image
                </span>
              </div>

              <div className="my-auto">
                <div className="relative rounded-[14px] overflow-hidden border border-[#CFD9DE] bg-[#0D0D0D]">
                  <div className="aspect-[1200/630]">
                    <img
                      src="/og-cover.png"
                      alt="X Twitter summary large image preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="absolute bottom-2.5 left-2.5 max-w-[88%] bg-black/80 text-white text-xs font-medium px-2.5 py-1 rounded-[4px] truncate">
                    {ogTitle}
                  </div>
                </div>
                <div className="text-xs text-[#536471] mt-1.5 px-1">Từ {domain}</div>
              </div>
            </article>

            {/* Google Search Result (SERP) Preview */}
            <article className="bg-white border border-[#E5E5E5] rounded-[10px] p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Google Search (SERP)
                </span>
                <div className="inline-flex items-center bg-[#F5F5F5] border border-[#E5E5E5] rounded-[6px] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSerpViewport('desktop')}
                    aria-pressed={serpViewport === 'desktop'}
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-[4px] cursor-pointer transition-colors ${
                      serpViewport === 'desktop'
                        ? 'bg-white text-[#111111] shadow-2xs'
                        : 'text-[#737373] hover:text-[#111111]'
                    }`}
                  >
                    <Monitor className="w-3 h-3" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSerpViewport('mobile')}
                    aria-pressed={serpViewport === 'mobile'}
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-[4px] cursor-pointer transition-colors ${
                      serpViewport === 'mobile'
                        ? 'bg-white text-[#111111] shadow-2xs'
                        : 'text-[#737373] hover:text-[#111111]'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>Mobile</span>
                  </button>
                </div>
              </div>

              <div
                className={`border border-[#E5E5E5] rounded-[8px] p-4 sm:p-5 bg-white my-auto transition-all ${
                  serpViewport === 'mobile' ? 'max-w-[360px] mx-auto w-full' : 'w-full'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src="/favicon-32x32.png"
                      alt="Google SERP Favicon"
                      referrerPolicy="no-referrer"
                      className="w-4 h-4"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#202124] leading-tight truncate">
                      {snapshot?.ogSiteName || 'NEIN // VOICE'}
                    </div>
                    <div className="text-[12px] text-[#4D5156] leading-tight truncate">
                      https://{domain}
                    </div>
                  </div>
                </div>

                <h3 className="text-[18px] sm:text-[20px] font-normal text-[#1A0DAB] leading-snug mt-2">
                  {snapshot?.title || ogTitle}
                </h3>

                <p className="text-[13px] sm:text-[14px] text-[#4D5156] leading-relaxed mt-1">
                  {snapshot?.description || ogDescription}
                </p>

                {jsonLdSummary?.offerPrice && (
                  <div className="mt-2.5 pt-2 border-t border-[#F1F3F4] flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#70757A]">
                    <span>
                      Giá:{' '}
                      <strong className="font-medium text-[#202124]">
                        {Number(jsonLdSummary.offerPrice).toLocaleString('vi-VN')} ₫
                      </strong>
                    </span>
                    <span>·</span>
                    <span className="text-[#188038] font-medium">Sẵn sàng nhận đơn</span>
                    <span>·</span>
                    <span>Schema.org Service</span>
                  </div>
                )}
              </div>
            </article>
          </div>
        </section>

        {/* SECTION 03: Browser Tab, iOS Home Screen & All Generated Icons */}
        <section aria-labelledby="icons-preview-heading" className="space-y-4">
          <div>
            <div className="type-kicker text-[#C81E1E]">03 · FAVICON &amp; BIỂU TƯỢNG ỨNG DỤNG</div>
            <h2 id="icons-preview-heading" className="type-subdisplay text-[#111111] mt-1">
              TAB TRÌNH DUYỆT · MÀN HÌNH CHÍNH IOS · TRỌN BỘ 6 FILE ICON
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Browser Tab Mockups (Light + Dark) */}
            <div className="lg:col-span-7 bg-white border border-[#E5E5E5] rounded-[10px] p-5 space-y-4">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                Hiển thị trên Tab trình duyệt (Sáng &amp; Tối)
              </div>

              {/* Light Chrome Tab */}
              <div className="rounded-[8px] overflow-hidden border border-[#DADCE0]">
                <div className="bg-[#DEE1E6] px-3 pt-2 flex items-end gap-2">
                  <div className="flex items-center gap-1.5 pb-2.5 pr-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
                  </div>
                  <div className="bg-white rounded-t-[8px] px-3 py-2 flex items-center gap-2 max-w-[300px] shadow-2xs">
                    <img
                      src="/favicon.svg"
                      alt="Browser tab favicon"
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="text-xs font-medium text-[#202124] truncate">
                      {snapshot?.title || ogTitle}
                    </span>
                  </div>
                </div>
                <div className="bg-white px-3 py-2 border-t border-[#E8EAED] flex items-center gap-2 text-xs text-[#5F6368]">
                  <Globe className="w-3.5 h-3.5 text-[#5F6368]" />
                  <span className="font-mono-tech">https://{domain}/</span>
                </div>
              </div>

              {/* Dark Safari / Chrome Tab */}
              <div className="rounded-[8px] overflow-hidden border border-[#262626]">
                <div className="bg-[#1F2023] px-3 pt-2 flex items-end gap-2">
                  <div className="flex items-center gap-1.5 pb-2.5 pr-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#525252]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#525252]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#525252]" />
                  </div>
                  <div className="bg-[#323639] rounded-t-[8px] px-3 py-2 flex items-center gap-2 max-w-[300px]">
                    <img
                      src="/favicon.svg"
                      alt="Dark tab favicon"
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="text-xs font-medium text-[#E8EAED] truncate">
                      {snapshot?.title || ogTitle}
                    </span>
                  </div>
                </div>
                <div className="bg-[#323639] px-3 py-2 border-t border-[#3C4043] flex items-center gap-2 text-xs text-[#BDC1C6]">
                  <Globe className="w-3.5 h-3.5 text-[#9AA0A6]" />
                  <span className="font-mono-tech">https://{domain}/</span>
                </div>
              </div>
            </div>

            {/* iOS Home Screen Mockup */}
            <div className="lg:col-span-5 bg-white border border-[#E5E5E5] rounded-[10px] p-5 flex flex-col">
              <div className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111] mb-4">
                Màn hình chính iOS (Apple Touch Icon)
              </div>

              <div className="flex-1 rounded-[10px] bg-gradient-to-br from-[#1C1C1E] via-[#2C2C2E] to-[#111111] p-6 flex items-center justify-center">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-[72px] h-[72px] rounded-[17px] overflow-hidden shadow-lg ring-1 ring-white/15">
                    <img
                      src="/apple-touch-icon.png"
                      alt="Apple Touch Icon 180x180"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <span className="text-[12px] font-medium text-white tracking-tight">
                    NEIN VOICE
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* All 6 Icon Files Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {ICON_ASSETS.map((asset) => (
              <div
                key={asset.name}
                className="bg-white border border-[#E5E5E5] rounded-[8px] p-4 flex flex-col items-center text-center"
              >
                <div className="w-20 h-20 rounded-[8px] bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center mb-3">
                  <img
                    src={asset.path}
                    alt={asset.name}
                    referrerPolicy="no-referrer"
                    className={`${asset.displaySize} ${asset.rounded ? 'rounded-[10px]' : ''} block`}
                  />
                </div>
                <div className="font-mono-tech text-xs font-semibold text-[#111111] break-all">
                  {asset.name}
                </div>
                <div className="text-[11px] text-[#737373] mt-1 leading-snug">{asset.spec}</div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 04: Live Head Audit & JSON-LD Inspector */}
        <section aria-labelledby="audit-heading" className="bg-white border border-[#E5E5E5] rounded-[10px] p-5 sm:p-6 space-y-5">
          <div>
            <div className="type-kicker text-[#C81E1E]">04 · KIỂM ĐỊNH THẺ &lt;HEAD&gt; &amp; SCHEMA.ORG</div>
            <h2 id="audit-heading" className="type-subdisplay text-[#111111] mt-1">
              TRẠNG THÁI CẤU HÌNH THỰC TẾ TRONG INDEX.HTML
            </h2>
          </div>

          <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5] rounded-[8px] overflow-hidden">
            {checklist.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
              >
                <div className="flex items-start sm:items-center gap-2.5">
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 sm:mt-0 shrink-0 ${
                      item.ok ? 'text-[#15803D]' : 'text-[#C81E1E]'
                    }`}
                  />
                  <span className="text-sm font-semibold text-[#111111]">{item.label}</span>
                </div>
                <span className="font-mono-tech text-xs text-[#525252] sm:text-right break-all">
                  {item.detail}
                </span>
              </div>
            ))}
          </div>

          {jsonLdSummary?.formattedJson && (
            <div className="border border-[#E5E5E5] rounded-[8px] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowJsonLd((prev) => !prev)}
                aria-expanded={showJsonLd}
                className="w-full px-4 py-3 bg-[#F5F5F5] hover:bg-[#EFEFEF] flex items-center justify-between text-left cursor-pointer transition-colors"
              >
                <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Dữ liệu cấu trúc JSON-LD ({jsonLdSummary.types.join(' · ')})
                </span>
                {showJsonLd ? (
                  <ChevronUp className="w-4 h-4 text-[#525252]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#525252]" />
                )}
              </button>
              {showJsonLd && (
                <pre className="p-4 bg-[#111111] text-[#E5E5E5] font-mono-tech text-xs overflow-x-auto leading-relaxed">
                  {jsonLdSummary.formattedJson}
                </pre>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

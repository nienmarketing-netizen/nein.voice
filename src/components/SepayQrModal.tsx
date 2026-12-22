import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BANK_INFO,
  DEMO_MODE,
  PAYMENT_TIMEOUT_SECONDS,
  POLL_INTERVAL_MS,
  SUPPORT_ZALO_URL,
} from '../config';
import { checkPaymentStatus, simulateDemoPayment } from '../utils/api';
import { trackEvent } from '../utils/tracking';
import { buildSepayQrUrl, formatDuration, formatVnd } from '../utils/voiceLabLogic';

interface SepayQrModalProps {
  open: boolean;
  orderCode: string;
  amount: number;
  packageName: string;
  customerEmail: string;
  customerName: string;
  onClose: () => void;
}

export function SepayQrModal({
  open,
  orderCode,
  amount,
  packageName,
  customerEmail,
  customerName,
  onClose,
}: SepayQrModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(PAYMENT_TIMEOUT_SECONDS);
  const [isPaid, setIsPaid] = useState(false);
  const [uploadToken, setUploadToken] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isCheckingNow, setIsCheckingNow] = useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);
  const [qrSaveNotice, setQrSaveNotice] = useState<string | null>(null);
  const purchaseTrackedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(PAYMENT_TIMEOUT_SECONDS);
    setIsPaid(false);
    setUploadToken('');
    setQrError(false);
    setQrSaveNotice(null);
    purchaseTrackedRef.current = false;
  }, [open, orderCode]);

  const handlePaymentConfirmed = (token: string) => {
    setIsPaid(true);
    setUploadToken(token);
    if (!purchaseTrackedRef.current) {
      purchaseTrackedRef.current = true;
      trackEvent('Purchase', {
        value: amount,
        currency: 'VND',
        transaction_id: orderCode,
        orderCode,
        eventID: orderCode,
        package_name: packageName,
      });
    }
  };

  // Countdown timer (15 minutes)
  useEffect(() => {
    if (!open || isPaid) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, isPaid]);

  // Live polling every 5s
  useEffect(() => {
    if (!open || isPaid || !orderCode) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await checkPaymentStatus(orderCode);
        if (
          !cancelled &&
          res.ok &&
          (res.status === 'PAID' || res.status === 'UPLOADED') &&
          res.uploadToken
        ) {
          handlePaymentConfirmed(res.uploadToken);
        }
      } catch {
        // Keep polling gracefully on transient network issues
      }
    };

    const interval = window.setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [open, isPaid, orderCode, amount, packageName]);

  if (!open) return null;

  const qrUrl = buildSepayQrUrl({
    sepayQrBaseUrl: BANK_INFO.sepayQrBaseUrl,
    accountNumber: BANK_INFO.accountNumber,
    bankCode: BANK_INFO.bankCode,
    amount,
    orderCode,
  });

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback copy
      const el = document.createElement('textarea');
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    }
  };

  const handleManualCheck = async () => {
    setIsCheckingNow(true);
    try {
      const res = await checkPaymentStatus(orderCode);
      if (res.ok && (res.status === 'PAID' || res.status === 'UPLOADED') && res.uploadToken) {
        handlePaymentConfirmed(res.uploadToken);
      }
    } finally {
      window.setTimeout(() => setIsCheckingNow(false), 350);
    }
  };

  const handleRenewSession = () => {
    setSecondsLeft(PAYMENT_TIMEOUT_SECONDS);
    void handleManualCheck();
  };

  const handleSaveQrImage = async () => {
    if (isDownloadingQr) return;
    setIsDownloadingQr(true);
    setQrSaveNotice(null);
    const filename = `NEIN-VOICE-QR-${orderCode}.png`;

    try {
      const response = await fetch(qrUrl, { mode: 'cors' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      setQrSaveNotice('Đã tải ảnh QR về thiết bị.');
    } catch {
      const fallbackLink = document.createElement('a');
      fallbackLink.href = qrUrl;
      fallbackLink.target = '_blank';
      fallbackLink.rel = 'noopener noreferrer';
      document.body.appendChild(fallbackLink);
      fallbackLink.click();
      document.body.removeChild(fallbackLink);
      setQrSaveNotice('Đã mở ảnh QR ở tab mới — nhấn giữ ảnh để lưu vào máy.');
    } finally {
      setIsDownloadingQr(false);
    }
  };

  const handleSimulatePaid = async () => {
    setIsSimulating(true);
    try {
      const res = await simulateDemoPayment(orderCode);
      if (res.ok && res.uploadToken) {
        handlePaymentConfirmed(res.uploadToken);
      }
    } finally {
      setIsSimulating(false);
    }
  };

  const isExpired = secondsLeft === 0 && !isPaid;
  const uploadPath = `/upload?order=${encodeURIComponent(orderCode)}&token=${encodeURIComponent(uploadToken)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sepay-modal-title"
    >
      <div className="bg-white border border-[#111111] w-full max-w-2xl my-auto">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E5E5E5]">
          <div className="min-w-0">
            <div className="font-mono-tech text-xs text-[#737373] uppercase">
              MÃ ĐƠN HÀNG: <strong className="text-[#111111]">{orderCode}</strong>
            </div>
            <h2
              id="sepay-modal-title"
              className="font-display-editorial text-2xl sm:text-3xl text-[#111111] mt-0.5"
            >
              {isPaid ? 'THANH TOÁN THÀNH CÔNG' : 'THANH TOÁN QR CHUYỂN KHOẢN TỰ ĐỘNG'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thanh toán"
            className="w-10 h-10 shrink-0 flex items-center justify-center border border-[#E5E5E5] hover:border-[#111111] text-[#111111] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isPaid ? (
          <div className="p-6 sm:p-8">
            <div className="border border-[#111111] bg-[#F5F5F5] p-6">
              <div className="flex items-start gap-4">
                <CheckCircle2 className="w-7 h-7 text-[#C81E1E] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-bold text-[#111111]">
                    Hệ thống đã xác nhận thanh toán tự động cho {customerName}
                  </h3>
                  <p className="text-sm text-[#737373] mt-1.5 leading-relaxed">
                    Không gian lưu trữ riêng và liên kết vào phòng thu âm độc quyền đã được gửi tự động tới email{' '}
                    <strong className="text-[#111111] font-mono-tech">{customerEmail}</strong>.
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#E5E5E5] flex items-start gap-2.5 text-sm text-[#111111]">
                <Mail className="w-4 h-4 shrink-0 mt-1 text-[#C81E1E]" />
                <span>
                  Vui lòng kiểm tra cả <strong>Hộp thư đến</strong> và mục <strong>Quảng cáo / Spam</strong> để lưu lại liên kết truy cập bất cứ lúc nào.
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link
                to={uploadPath}
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white font-semibold uppercase tracking-wide text-sm px-6 py-4 rounded-[6px] transition-colors"
              >
                <span>VÀO PHÒNG THU ÂM &amp; TẢI FILE NGAY</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <a
                href={SUPPORT_ZALO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] font-semibold text-sm px-5 py-4 rounded-[6px] transition-colors whitespace-nowrap"
              >
                Hỗ trợ Zalo
              </a>
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Left QR Code */}
              <div className="md:col-span-5 flex flex-col items-center border border-[#E5E5E5] bg-[#F5F5F5] p-4">
                <div className="w-full aspect-square bg-white border border-[#E5E5E5] flex items-center justify-center overflow-hidden p-2">
                  {!qrError ? (
                    <img
                      src={qrUrl}
                      alt={`Mã QR chuyển khoản tự động cho đơn hàng ${orderCode}`}
                      referrerPolicy="no-referrer"
                      onError={() => setQrError(true)}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center p-4">
                      <div className="font-mono-tech text-xs text-[#737373] uppercase">
                        MÃ QR TẠM GIÁN ĐOẠN
                      </div>
                      <div className="font-display-editorial text-2xl text-[#111111] mt-2">
                        {orderCode}
                      </div>
                      <p className="text-xs text-[#737373] mt-1">
                        Vui lòng chuyển khoản thủ công theo thông tin bên cạnh.
                      </p>
                    </div>
                  )}
                </div>

                {!qrError && (
                  <button
                    type="button"
                    onClick={() => void handleSaveQrImage()}
                    disabled={isDownloadingQr}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 border border-[#111111] bg-white hover:bg-[#111111] hover:text-white disabled:opacity-60 text-[#111111] text-xs font-semibold px-3 py-2.5 rounded-[6px] transition-colors cursor-pointer [-webkit-tap-highlight-color:transparent]"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{isDownloadingQr ? 'Đang lưu ảnh QR...' : 'Lưu ảnh QR'}</span>
                  </button>
                )}

                {qrSaveNotice && (
                  <p className="mt-2 text-[11px] text-[#111111] text-center leading-snug">
                    {qrSaveNotice}
                  </p>
                )}

                <p className="mt-2.5 md:hidden text-[11px] text-[#737373] text-center leading-relaxed">
                  Dùng 1 điện thoại? Bấm <strong>Lưu ảnh QR</strong> để quét trong app ngân hàng,
                  hoặc sao chép số TK &amp; nội dung bên cạnh.
                </p>

                <div className="mt-3 text-center">
                  <div className="text-xs text-[#737373]">Hiệu lực phiên thanh toán</div>
                  <div className="font-display-editorial text-4xl text-[#C81E1E] mt-0.5 tabular-nums">
                    {formatDuration(secondsLeft)}
                  </div>
                </div>
              </div>

              {/* Right Transfer Info */}
              <div className="md:col-span-7 flex flex-col gap-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#737373]">
                  Quét mã QR bằng ứng dụng ngân hàng hoặc chuyển khoản chính xác nội dung sau:
                </div>

                <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5]">
                  <TransferRow
                    label="Ngân hàng"
                    value={BANK_INFO.bankName}
                    copyable={false}
                    copied={false}
                    onCopy={() => undefined}
                  />
                  <TransferRow
                    label="Chủ tài khoản"
                    value={BANK_INFO.accountName}
                    copyable={false}
                    copied={false}
                    onCopy={() => undefined}
                  />
                  <TransferRow
                    label="Số tài khoản"
                    value={BANK_INFO.accountNumber}
                    copyable
                    copied={copiedField === 'acc'}
                    onCopy={() => handleCopy('acc', BANK_INFO.accountNumber)}
                  />
                  <TransferRow
                    label="Số tiền"
                    value={formatVnd(amount)}
                    highlight
                    copyable
                    copied={copiedField === 'amount'}
                    onCopy={() => handleCopy('amount', String(amount))}
                  />
                  <TransferRow
                    label="Nội dung CK (bắt buộc)"
                    value={orderCode}
                    highlight
                    copyable
                    copied={copiedField === 'des'}
                    onCopy={() => handleCopy('des', orderCode)}
                  />
                </div>

                {isExpired && (
                  <div
                    role="status"
                    data-testid="sepay-expired-banner"
                    className="border border-[#C81E1E] bg-[#FFF5F5] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5 text-xs text-[#111111] leading-relaxed">
                      <AlertTriangle
                        className="w-4 h-4 text-[#C81E1E] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Phiên đếm ngược đã hết hạn — bạn vẫn có thể chuyển khoản đúng mã đơn hoặc
                        bấm <strong>Tạo phiên mới</strong> / <strong>Nhắn Zalo hỗ trợ</strong>.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRenewSession}
                        className="inline-flex items-center justify-center gap-1.5 bg-[#C81E1E] hover:bg-[#A51616] text-white text-xs font-semibold px-3.5 py-2 rounded-[6px] transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Tạo phiên mới</span>
                      </button>
                      <a
                        href={SUPPORT_ZALO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] text-xs font-semibold px-3.5 py-2 rounded-[6px] transition-colors"
                      >
                        Nhắn Zalo hỗ trợ
                      </a>
                    </div>
                  </div>
                )}

                <div className="bg-[#F5F5F5] border border-[#E5E5E5] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RefreshCw
                      className={`w-4 h-4 text-[#C81E1E] shrink-0 ${
                        isCheckingNow ? 'animate-spin' : ''
                      }`}
                    />
                    <span className="text-xs text-[#111111] leading-snug">
                      Đang chờ hệ thống tự động xác nhận chuyển khoản (kiểm tra mỗi 5 giây)...
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleManualCheck}
                    className="text-xs font-semibold text-[#C81E1E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Kiểm tra ngay
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-[#737373]">
                  <ShieldCheck className="w-4 h-4 text-[#111111] shrink-0" />
                  <span>
                    Gói đăng ký: <strong className="text-[#111111]">{packageName}</strong> · Cam kết hoàn 100% nếu mẫu duyệt không đạt.
                  </span>
                </div>
              </div>
            </div>

            {DEMO_MODE && (
              <div className="mt-6 pt-4 border-t border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="font-mono-tech text-xs text-[#737373]">
                  Chế độ xem trước (chưa cấu hình VITE_APPS_SCRIPT_URL)
                </span>
                <button
                  type="button"
                  onClick={handleSimulatePaid}
                  disabled={isSimulating}
                  className="font-mono-tech text-xs font-semibold border border-[#111111] bg-[#F5F5F5] hover:bg-[#111111] hover:text-white text-[#111111] px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSimulating
                    ? 'Đang giả lập...'
                    : '[DEV: Giả lập đã thanh toán]'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface TransferRowProps {
  label: string;
  value: string;
  highlight?: boolean;
  copyable: boolean;
  copied: boolean;
  onCopy: () => void;
}

function TransferRow({
  label,
  value,
  highlight = false,
  copyable,
  copied,
  onCopy,
}: TransferRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white">
      <div className="min-w-0">
        <div className="text-[11px] text-[#737373] uppercase tracking-wide">{label}</div>
        <div
          className={`font-mono-tech text-sm sm:text-base font-semibold truncate ${
            highlight ? 'text-[#C81E1E]' : 'text-[#111111]'
          }`}
        >
          {value}
        </div>
      </div>
      {copyable && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Sao chép ${label}`}
          className="inline-flex items-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-[#F5F5F5] text-[#111111] text-xs font-medium px-2.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#C81E1E]" />
              <span>Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

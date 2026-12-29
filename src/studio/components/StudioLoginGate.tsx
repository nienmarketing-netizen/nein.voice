import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserX,
} from 'lucide-react';
import { SUPPORT_ZALO_URL } from '../../config';
import { BrandWordmark } from '../../components/BrandWordmark';
import { StudioSession } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
              locale?: string;
            }
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

interface StudioLoginGateProps {
  canEnterPreview?: boolean;
  onEnterPreview?: () => void;
  onAuthenticated: (session: StudioSession) => void;
}

interface UnauthorizedAccountState {
  reason: 'no_order' | 'unpaid';
  email: string;
  fullName: string;
  avatarUrl: string;
}

interface SyncPendingState {
  email: string;
  fullName: string;
  avatarUrl: string;
  message: string;
}

interface AuthGooglePostResponse {
  ok?: boolean;
  authorized?: boolean;
  syncPending?: boolean;
  reason?: 'no_order' | 'unpaid';
  email?: string;
  fullName?: string;
  avatarUrl?: string;
  error?: string;
  session?: StudioSession;
}

const GSI_SCRIPT_ID = 'nein-voice-gsi-client';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function getSafeGoogleClientId(): string {
  const raw = import.meta.env?.VITE_GOOGLE_CLIENT_ID;
  return typeof raw === 'string' ? raw.trim() : '';
}

function getSafeHttpsAvatar(url?: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function getInitials(name: string, email: string): string {
  const clean = (name || email || 'N').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function StudioLoginGate({
  canEnterPreview = false,
  onEnterPreview,
  onAuthenticated,
}: StudioLoginGateProps) {
  const googleClientId = getSafeGoogleClientId();
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const [gsiReady, setGsiReady] = useState(false);
  const [gsiLoadError, setGsiLoadError] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [unauthorized, setUnauthorized] = useState<UnauthorizedAccountState | null>(null);
  const [syncPending, setSyncPending] = useState<SyncPendingState | null>(null);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      if (!credential) {
        setErrorMessage('Không nhận được mã xác thực từ Google. Vui lòng thử lại.');
        return;
      }

      setVerifying(true);
      setErrorMessage('');
      setUnauthorized(null);
      setSyncPending(null);

      try {
        const response = await fetch('/api/auth-google', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'fetch',
          },
          body: JSON.stringify({ credential }),
        });

        const data = (await response.json().catch(() => ({}))) as AuthGooglePostResponse;

        if (!response.ok) {
          setErrorMessage(
            data.error || `Máy chủ xác thực phản hồi lỗi (${response.status}). Vui lòng thử lại.`
          );
          return;
        }

        if (data.syncPending) {
          setSyncPending({
            email: data.email || '',
            fullName: data.fullName || 'Khách hàng nein. Voice',
            avatarUrl: getSafeHttpsAvatar(data.avatarUrl),
            message:
              data.error ||
              'Hệ thống tra cứu tài khoản đang được đồng bộ. Vui lòng thử lại sau ít phút hoặc nhắn Zalo hỗ trợ.',
          });
          return;
        }

        if (data.authorized && data.session) {
          onAuthenticated(data.session);
          return;
        }

        setUnauthorized({
          reason: data.reason === 'unpaid' ? 'unpaid' : 'no_order',
          email: data.email || '',
          fullName: data.fullName || 'Khách hàng',
          avatarUrl: getSafeHttpsAvatar(data.avatarUrl),
        });
      } catch {
        setErrorMessage(
          'Không thể kết nối máy chủ xác thực lúc này. Vui lòng kiểm tra mạng hoặc nhắn Zalo hỗ trợ.'
        );
      } finally {
        setVerifying(false);
      }
    },
    [onAuthenticated]
  );

  // Load Google Identity Services script only when VITE_GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!googleClientId) return;

    if (window.google?.accounts?.id) {
      setGsiReady(true);
      return;
    }

    let script = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    const onLoad = () => {
      setGsiReady(true);
      setGsiLoadError(false);
    };
    const onError = () => {
      setGsiLoadError(true);
    };

    if (!script) {
      script = document.createElement('script');
      script.id = GSI_SCRIPT_ID;
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    return () => {
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
    };
  }, [googleClientId]);

  // Initialize and render official Google Sign-In button when visible
  useEffect(() => {
    if (verifying) return;
    if (!googleClientId || !gsiReady || unauthorized || syncPending) return;
    const container = googleBtnRef.current;
    const gsi = window.google?.accounts?.id;
    if (!container || !gsi) return;

    container.innerHTML = '';
    gsi.initialize({
      client_id: googleClientId,
      callback: (response) => {
        if (response?.credential) {
          void handleGoogleCredential(response.credential);
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    const targetWidth = Math.min(360, Math.max(260, container.clientWidth || 320));
    gsi.renderButton(container, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: targetWidth,
      locale: 'vi',
    });
  }, [googleClientId, gsiReady, verifying, unauthorized, syncPending, handleGoogleCredential]);

  const handleSwitchGoogleAccount = () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Safe no-op
    }
    setUnauthorized(null);
    setSyncPending(null);
    setErrorMessage('');
  };

  const handleSimulateUnauthorizedPreview = () => {
    setErrorMessage('');
    setSyncPending(null);
    setUnauthorized({
      reason: 'no_order',
      email: 'khach.moi@gmail.com',
      fullName: 'Trần Minh Khôi',
      avatarUrl: '',
    });
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col">
      {/* Minimal Single-Row Header */}
      <header className="border-b border-[#E5E5E5] bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <a href="/" className="inline-flex items-center shrink-0">
              <BrandWordmark className="text-[20px] sm:text-[22px] text-[#111111]" />
            </a>
            <span className="h-4 w-px bg-[#E5E5E5] shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-[#737373] tracking-wide shrink-0">
              Studio
            </span>
          </div>

          <a
            href="/ldp"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#111111] hover:text-[#C81E1E] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Về trang giới thiệu</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
        <div className="w-full max-w-[460px] text-center">
          {unauthorized ? (
            /* State: Signed in with Google but no active order */
            <div className="border border-[#E5E5E5] rounded-md bg-white p-6 sm:p-8 text-center">
              <div className="flex flex-col items-center gap-2.5 pb-5 border-b border-[#E5E5E5]">
                {unauthorized.avatarUrl ? (
                  <img
                    src={unauthorized.avatarUrl}
                    alt={unauthorized.fullName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full border border-[#E5E5E5] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center text-xs font-semibold text-[#111111] shrink-0">
                    {getInitials(unauthorized.fullName, unauthorized.email)}
                  </div>
                )}
                <div className="min-w-0 max-w-full">
                  <div className="text-sm font-semibold text-[#111111] truncate">
                    {unauthorized.fullName}
                  </div>
                  <div className="font-mono-tech text-xs text-[#737373] truncate">
                    {unauthorized.email}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-col items-center">
                <UserX className="w-5 h-5 text-[#C81E1E] shrink-0" />
                <h1 className="mt-2.5 text-base font-semibold text-[#111111] leading-snug">
                  {unauthorized.reason === 'unpaid'
                    ? 'Đơn hàng gắn với Gmail này chưa hoàn tất kích hoạt'
                    : 'Gmail này chưa có gói giọng nói đang hoạt động'}
                </h1>
                <p className="mt-1.5 text-sm text-[#737373] leading-relaxed">
                  {unauthorized.reason === 'unpaid'
                    ? 'Nếu bạn vừa chuyển khoản đặt cọc hoặc đã đăng ký bằng email khác, hãy đổi tài khoản Google hoặc nhắn Zalo để được kiểm tra ngay.'
                    : 'Hãy đăng nhập đúng địa chỉ Gmail bạn đã điền khi đăng ký dịch vụ nein. Voice, hoặc khám phá bảng giá để sở hữu bản sao giọng nói chính chủ.'}
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                <a
                  href="/ldp"
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white text-sm font-semibold px-4 py-3 rounded-md transition-colors whitespace-nowrap"
                >
                  <span>Khám phá &amp; Đăng ký nein. Voice</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={handleSwitchGoogleAccount}
                  className="w-full inline-flex items-center justify-center gap-2 border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-sm font-medium px-4 py-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>Đổi tài khoản Google khác</span>
                </button>
              </div>

              <div className="mt-5 pt-4 border-t border-[#E5E5E5] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#737373]">
                <span>Cần kiểm tra đơn hàng?</span>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#111111] hover:text-[#C81E1E] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Zalo hỗ trợ</span>
                </a>
              </div>
            </div>
          ) : syncPending ? (
            /* State: Apps Script lookup_by_email temporarily syncing */
            <div className="border border-[#E5E5E5] rounded-md bg-white p-6 sm:p-8 text-center">
              <div className="flex flex-col items-center">
                <ShieldAlert className="w-5 h-5 text-[#111111] shrink-0" />
                <h1 className="mt-2.5 text-base font-semibold text-[#111111]">
                  Hệ thống đang đồng bộ dữ liệu tài khoản
                </h1>
                <p className="mt-1.5 text-sm text-[#737373] leading-relaxed">
                  {syncPending.message}
                </p>
                {syncPending.email && (
                  <p className="mt-2 font-mono-tech text-xs text-[#737373]">
                    Email: {syncPending.email}
                  </p>
                )}
              </div>

              <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleSwitchGoogleAccount}
                  className="flex-1 inline-flex items-center justify-center gap-2 border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] text-sm font-medium px-4 py-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Thử lại</span>
                </button>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white text-sm font-semibold px-4 py-2.5 rounded-md transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Zalo hỗ trợ</span>
                </a>
              </div>
            </div>
          ) : (
            /* Default State: Google Sign-In Gate */
            <div className="border border-[#E5E5E5] rounded-md bg-white p-6 sm:p-8 text-center">
              <div className="flex items-center justify-center gap-2">
                <BrandWordmark className="text-[20px] text-[#111111]" />
                <span className="text-xs font-medium text-[#737373]">· Studio</span>
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#111111] leading-snug">
                Đăng nhập phòng thu giọng nói chính chủ
              </h1>

              <p className="mt-2 text-sm text-[#737373] leading-relaxed">
                Chọn đúng tài khoản Gmail bạn đã dùng khi đăng ký dịch vụ nein. Voice để mở khóa
                không gian tạo giọng nói ngay lập tức.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 border border-[#C81E1E]/40 bg-[#F5F5F5] rounded-md p-3.5 text-xs sm:text-sm text-[#111111] text-center"
                >
                  <div className="font-semibold text-[#C81E1E]">Không thể xác thực tài khoản</div>
                  <p className="mt-1 text-[#737373] leading-relaxed">{errorMessage}</p>
                </div>
              )}

              <div className="mt-6">
                {verifying ? (
                  <div className="w-full h-11 border border-[#E5E5E5] bg-[#FAFAFA] rounded-md flex items-center justify-center gap-2 text-sm text-[#737373]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#111111]" />
                    <span>Đang xác thực tài khoản Google...</span>
                  </div>
                ) : googleClientId ? (
                  <div className="space-y-2">
                    <div
                      ref={googleBtnRef}
                      className="w-full min-h-[44px] flex items-center justify-center"
                    />
                    {!gsiReady && !gsiLoadError && (
                      <div className="text-center text-xs text-[#737373]">
                        Đang tải nút đăng nhập Google...
                      </div>
                    )}
                    {gsiLoadError && (
                      <div className="text-center text-xs text-[#C81E1E]">
                        Không tải được dịch vụ đăng nhập Google. Vui lòng tải lại trang hoặc tắt
                        trình chặn script.
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full h-11 inline-flex items-center justify-center gap-2.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[#737373] text-sm font-medium rounded-md cursor-not-allowed px-4"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>Tiếp tục với Google (Chưa gắn Client ID)</span>
                  </button>
                )}
              </div>

              {/* Preview-only testing controls */}
              {canEnterPreview && (
                <div className="mt-6 pt-5 border-t border-[#E5E5E5] space-y-2.5 text-center">
                  <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#737373]">
                    Chế độ xem trước nội bộ
                  </div>
                  <div className="flex flex-col sm:flex-row justify-center gap-2">
                    {onEnterPreview && (
                      <button
                        type="button"
                        onClick={onEnterPreview}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold px-3.5 py-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Mở Studio mẫu</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSimulateUnauthorizedPreview}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-white text-[#111111] text-xs font-medium px-3.5 py-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Thử email chưa có đơn</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-[#E5E5E5] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#737373]">
                <span>Cần hỗ trợ đăng nhập?</span>
                <a
                  href={SUPPORT_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#111111] hover:text-[#C81E1E] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Zalo hỗ trợ</span>
                </a>
              </div>
            </div>
          )}

          {/* New Visitor Acquisition Banner (Hard Navigation to /ldp) */}
          <a
            href="/ldp"
            className="mt-4 block border border-[#E5E5E5] hover:border-[#111111] bg-[#FAFAFA] hover:bg-[#F5F5F5] rounded-md p-5 text-center transition-colors group"
          >
            <div className="text-xs font-medium text-[#C81E1E]">Chưa có giọng nói riêng?</div>
            <p className="mt-1 text-sm font-semibold text-[#111111] leading-snug">
              <span className="block">Nghe mẫu thực tế &amp; nhân bản giọng chính chủ</span>
              <span className="block">cùng nein. Voice ngay →</span>
              <span className="block mt-1 text-[0.8em] font-normal italic text-[#737373]">
                (0 <span className="line-through">phí thuê bao</span> hàng tháng)
              </span>
            </p>
          </a>
        </div>
      </main>
    </div>
  );
}

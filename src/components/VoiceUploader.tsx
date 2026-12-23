import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileAudio,
  Link2,
  Trash2,
  Upload,
} from 'lucide-react';
import { SUPPORT_ZALO_URL } from '../config';
import {
  completeUpload,
  initDriveUpload,
  uploadBinaryToDrive,
  uploadFileBase64Fallback,
} from '../utils/api';
import { trackEvent } from '../utils/tracking';
import {
  ALLOWED_MEDIA_EXTENSIONS,
  formatDuration,
  formatFileSize,
  validateUploadFile,
} from '../utils/voiceLabLogic';

interface QueuedFile {
  id: string;
  file: File;
  normalizedMimeType: string;
  durationSec: number | null;
  progress: number;
  status: 'READY' | 'UPLOADING' | 'DONE' | 'ERROR';
  error?: string;
}

interface VoiceUploaderProps {
  orderCode: string;
  token: string;
  customerName: string;
  previouslyUploadedFiles: string[];
  onUploadCompleted: (newFileNames: string[]) => void;
}

const MAX_BASE64_FALLBACK_BYTES = 2.5 * 1024 * 1024;

function readMediaDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      const objectUrl = URL.createObjectURL(file);
      const isVideo = /\.(mp4|mov|webm)$/i.test(file.name);
      const media = document.createElement(isVideo ? 'video' : 'audio');
      media.preload = 'metadata';

      const timer = window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }, 2500);

      media.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number.isFinite(media.duration) ? media.duration : null;
        URL.revokeObjectURL(objectUrl);
        resolve(dur);
      };

      media.onerror = () => {
        window.clearTimeout(timer);
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };

      media.src = objectUrl;
    } catch {
      resolve(null);
    }
  });
}

export function VoiceUploader({
  orderCode,
  token,
  customerName,
  previouslyUploadedFiles,
  onUploadCompleted,
}: VoiceUploaderProps) {
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [externalLink, setExternalLink] = useState('');
  const [note, setNote] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<{
    fileNames: string[];
    externalLink: string;
    totalDurationMin: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = async (incomingList: FileList | File[]) => {
    setValidationNotice(null);
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    const accepted: QueuedFile[] = [];
    const rejectedMessages: string[] = [];

    for (const file of incoming) {
      const check = validateUploadFile(file.name, file.type);
      if (!check.valid) {
        rejectedMessages.push(`${file.name}: ${check.error}`);
        continue;
      }

      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        normalizedMimeType: check.normalizedMimeType,
        durationSec: null,
        progress: 0,
        status: 'READY',
      });
    }

    if (rejectedMessages.length > 0) {
      setValidationNotice(rejectedMessages.join(' '));
    }

    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
      // Read local audio/video duration asynchronously
      for (const item of accepted) {
        const dur = await readMediaDuration(item.file);
        if (dur !== null) {
          setQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, durationSec: dur } : q))
          );
        }
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void addFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files) {
      void addFiles(e.dataTransfer.files);
    }
  };

  const removeQueuedFile = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItem = (id: string, patch: Partial<QueuedFile>) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const totalBytes = queue.reduce((sum, item) => sum + item.file.size, 0);
  const totalSeconds = queue.reduce((sum, item) => sum + (item.durationSec || 0), 0);
  const totalDurationMin = Number((totalSeconds / 60).toFixed(1));

  const handleStartUpload = async () => {
    const trimmedLink = externalLink.trim();
    if (queue.length === 0 && !trimmedLink) {
      setValidationNotice(
        'Vui lòng chọn ít nhất 1 file ghi âm/video hoặc dán liên kết Google Drive / YouTube.'
      );
      return;
    }

    setValidationNotice(null);
    setIsUploading(true);

    const succeededFileNames: string[] = [];
    let hasFailure = false;

    for (const item of queue) {
      if (item.status === 'DONE') {
        succeededFileNames.push(item.file.name);
        continue;
      }

      updateItem(item.id, { status: 'UPLOADING', progress: 5, error: undefined });

      try {
        const initRes = await initDriveUpload({
          orderCode,
          token,
          fileName: item.file.name,
          mimeType: item.normalizedMimeType,
          fileSize: item.file.size,
        });

        let uploaded = false;

        if (initRes.ok && initRes.uploadUrl) {
          try {
            await uploadBinaryToDrive(
              initRes.uploadUrl,
              item.file,
              item.normalizedMimeType,
              (pct) => updateItem(item.id, { progress: pct })
            );
            uploaded = true;
          } catch (putErr) {
            if (item.file.size <= MAX_BASE64_FALLBACK_BYTES) {
              const fbRes = await uploadFileBase64Fallback({
                orderCode,
                token,
                file: item.file,
                mimeType: item.normalizedMimeType,
                onProgress: (pct) => updateItem(item.id, { progress: pct }),
              });
              if (fbRes.ok) {
                uploaded = true;
              } else {
                throw new Error(fbRes.error || 'Tải lên dự phòng thất bại.');
              }
            } else {
              throw putErr;
            }
          }
        } else if (item.file.size <= MAX_BASE64_FALLBACK_BYTES) {
          const fbRes = await uploadFileBase64Fallback({
            orderCode,
            token,
            file: item.file,
            mimeType: item.normalizedMimeType,
            onProgress: (pct) => updateItem(item.id, { progress: pct }),
          });
          if (fbRes.ok) {
            uploaded = true;
          } else {
            throw new Error(fbRes.error || initRes.error || 'Không thể khởi tạo phiên tải lên.');
          }
        } else {
          throw new Error(
            initRes.error ||
              'Không thể khởi tạo phiên tải lên tốc độ cao cho file lớn. Vui lòng thử lại hoặc gửi link dự phòng bên dưới.'
          );
        }

        if (uploaded) {
          updateItem(item.id, { status: 'DONE', progress: 100 });
          succeededFileNames.push(item.file.name);
        }
      } catch (err) {
        hasFailure = true;
        updateItem(item.id, {
          status: 'ERROR',
          error:
            err instanceof Error
              ? err.message
              : 'Lỗi tải file lên hệ thống Studio. Vui lòng thử lại.',
        });
      }
    }

    if (!hasFailure && (succeededFileNames.length > 0 || trimmedLink)) {
      try {
        const doneRes = await completeUpload({
          orderCode,
          token,
          fileCount: succeededFileNames.length,
          fileNames: succeededFileNames,
          totalDurationMin,
          note: note.trim(),
          externalLink: trimmedLink,
        });

        if (!doneRes.ok) {
          setValidationNotice(
            doneRes.error || 'Đã tải file lên nhưng chưa cập nhật được trạng thái đơn hàng.'
          );
        } else {
          trackEvent('voice_upload_complete', {
            orderCode,
            file_count: succeededFileNames.length,
            total_duration_min: totalDurationMin,
          });
          onUploadCompleted(succeededFileNames);
          setCompletedSummary({
            fileNames: succeededFileNames,
            externalLink: trimmedLink,
            totalDurationMin,
          });
        }
      } catch (err) {
        setValidationNotice(
          err instanceof Error
            ? err.message
            : 'Lỗi xác nhận hoàn tất với hệ thống. Vui lòng bấm gửi lại.'
        );
      }
    } else if (hasFailure) {
      setValidationNotice(
        'Một số file chưa tải lên được. Bạn có thể bấm nút Gửi lại để tải tiếp các file bị lỗi.'
      );
    }

    setIsUploading(false);
  };

  if (completedSummary) {
    return (
      <section
        aria-label="Hoàn tất gửi dữ liệu giọng nói"
        className="border-2 border-[#111111] bg-white p-6 sm:p-8"
      >
        <div className="inline-flex items-center gap-2 bg-[#C81E1E] text-white text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-[4px]">
          <CheckCircle2 className="w-4 h-4" />
          <span>HOÀN TẤT BÀN GIAO DỮ LIỆU</span>
        </div>

        <h2 className="font-display-editorial text-4xl sm:text-5xl text-[#111111] mt-4">
          ĐÃ NHẬN ĐỦ DỮ LIỆU GIỌNG NÓI
        </h2>

        <p className="mt-3 text-sm sm:text-base text-[#737373] leading-relaxed max-w-2xl">
          Cảm ơn <strong className="text-[#111111]">{customerName}</strong>. Toàn bộ file thu âm của
          đơn <span className="font-mono-tech font-bold text-[#111111]">{orderCode}</span> đã được
          lưu an toàn vào thư mục riêng của bạn trên hệ thống Studio.
        </p>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#F5F5F5] border border-[#E5E5E5] p-5">
            <div className="font-mono-tech text-xs text-[#737373] uppercase">
              DANH SÁCH FILE ĐÃ GỬI ({completedSummary.fileNames.length})
            </div>
            {completedSummary.fileNames.length > 0 ? (
              <ul className="mt-3 space-y-1.5 text-sm font-mono-tech text-[#111111]">
                {completedSummary.fileNames.map((name) => (
                  <li key={name} className="truncate">
                    ✓ {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[#111111]">
                Gửi qua liên kết dự phòng: {completedSummary.externalLink}
              </p>
            )}
          </div>

          <div className="border border-[#111111] p-5 flex flex-col justify-between">
            <div>
              <div className="font-mono-tech text-xs text-[#C81E1E] font-semibold uppercase">
                MỐC HẸN BÀN GIAO TIẾP THEO
              </div>
              <div className="font-display-editorial text-3xl text-[#111111] mt-1">
                TRONG VÒNG 24 GIỜ
              </div>
              <p className="mt-2 text-sm text-[#737373] leading-relaxed">
                Đội ngũ kỹ thuật sẽ lọc nhiễu, huấn luyện mô hình giọng riêng và gửi{' '}
                <strong className="text-[#111111]">3 mẫu giọng duyệt</strong> qua Zalo &amp; Email
                để bạn kiểm tra trước khi bàn giao phòng thu trọn đời.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={SUPPORT_ZALO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] text-white font-semibold uppercase tracking-wide text-sm px-6 py-3.5 rounded-[6px] transition-colors"
          >
            <span>NHẮN ZALO HỖ TRỢ NHANH</span>
            <ArrowRight className="w-4 h-4" />
          </a>

          <button
            type="button"
            onClick={() => {
              setCompletedSummary(null);
              setQueue([]);
              setExternalLink('');
              setNote('');
            }}
            className="inline-flex items-center gap-2 border border-[#111111] bg-white hover:bg-[#F5F5F5] text-[#111111] font-semibold text-sm px-5 py-3.5 rounded-[6px] transition-colors cursor-pointer"
          >
            Tải bổ sung thêm file
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      id="tai-file-len"
      aria-label="Trình tải lên nhiều file giọng nói và video"
      className="border border-[#111111] bg-white p-6 sm:p-8"
    >
      <div className="pb-5 border-b border-[#E5E5E5] flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono-tech text-xs font-semibold uppercase tracking-widest text-[#C81E1E]">
            BƯỚC CUỐI · TẢI THẲNG VÀO THƯ MỤC STUDIO RIÊNG
          </div>
          <h2 className="font-display-editorial text-3xl sm:text-4xl text-[#111111] mt-1">
            TẢI LÊN FILE GHI ÂM HOẶC VIDEO CỦA BẠN
          </h2>
        </div>
        <span className="font-mono-tech text-xs text-[#737373]">
          Hỗ trợ nhiều file cùng lúc · Tương thích iPhone / Safari
        </span>
      </div>

      {previouslyUploadedFiles.length > 0 && (
        <div className="mt-5 bg-[#F5F5F5] border border-[#E5E5E5] p-4">
          <div className="font-mono-tech text-xs font-semibold text-[#111111] uppercase">
            FILE ĐÃ TẢI LÊN TRƯỚC ĐÓ ({previouslyUploadedFiles.length})
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono-tech text-xs text-[#737373]">
            {previouslyUploadedFiles.map((f) => (
              <span key={f}>✓ {f}</span>
            ))}
          </div>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`mt-6 border-2 border-dashed p-8 text-center transition-colors ${
          isDragOver
            ? 'border-[#C81E1E] bg-[#F5F5F5]'
            : 'border-[#111111] bg-[#F5F5F5]/60 hover:bg-[#F5F5F5]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={`${ALLOWED_MEDIA_EXTENSIONS.join(',')},audio/*,video/*`}
          onChange={handleFileInputChange}
          className="sr-only"
          id="voice-file-input"
        />

        <Upload className="w-8 h-8 mx-auto text-[#111111]" />
        <h3 className="mt-3 text-base sm:text-lg font-bold text-[#111111]">
          Kéo thả file ghi âm / video vào đây hoặc bấm để chọn nhiều file
        </h3>
        <p className="mt-1.5 text-xs sm:text-sm text-[#737373]">
          Chấp nhận:{' '}
          <span className="font-mono-tech text-[#111111]">
            {ALLOWED_MEDIA_EXTENSIONS.join(' · ')}
          </span>
        </p>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="mt-5 inline-flex items-center gap-2 bg-white hover:bg-[#111111] hover:text-white text-[#111111] border border-[#111111] font-semibold text-sm px-5 py-2.5 rounded-[6px] transition-colors cursor-pointer"
        >
          <span>Chọn file từ điện thoại / máy tính</span>
        </button>
      </div>

      {/* Selected File Queue */}
      {queue.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#111111] font-mono-tech text-xs">
            <span className="font-semibold text-[#111111]">
              ĐÃ CHỌN: {queue.length} FILE ({formatFileSize(totalBytes)})
            </span>
            <span className="text-[#737373]">
              TỔNG THỜI LƯỢNG ƯỚC TÍNH:{' '}
              <strong className="text-[#111111]">
                {totalSeconds > 0 ? formatDuration(totalSeconds) : 'Đang nhận dạng...'}
              </strong>
            </span>
          </div>

          <ul className="divide-y divide-[#E5E5E5] border-b border-[#E5E5E5]">
            {queue.map((item) => (
              <li key={item.id} className="py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileAudio className="w-5 h-5 text-[#111111] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#111111] truncate">
                        {item.file.name}
                      </div>
                      <div className="font-mono-tech text-xs text-[#737373] flex flex-wrap items-center gap-x-2">
                        <span>{formatFileSize(item.file.size)}</span>
                        <span>·</span>
                        <span>{item.normalizedMimeType}</span>
                        {item.durationSec !== null && (
                          <>
                            <span>·</span>
                            <span>{formatDuration(item.durationSec)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono-tech text-xs font-semibold ${
                        item.status === 'DONE'
                          ? 'text-[#111111]'
                          : item.status === 'ERROR'
                            ? 'text-[#C81E1E]'
                            : item.status === 'UPLOADING'
                              ? 'text-[#C81E1E]'
                              : 'text-[#737373]'
                      }`}
                    >
                      {item.status === 'DONE'
                        ? '100% · XONG'
                        : item.status === 'UPLOADING'
                          ? `${item.progress}%`
                          : item.status === 'ERROR'
                            ? 'LỖI'
                            : 'SẴN SÀNG'}
                    </span>

                    {!isUploading && item.status !== 'DONE' && (
                      <button
                        type="button"
                        onClick={() => removeQueuedFile(item.id)}
                        aria-label={`Xóa file ${item.file.name}`}
                        className="p-1.5 text-[#737373] hover:text-[#C81E1E] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {(item.status === 'UPLOADING' || item.status === 'DONE') && (
                  <div className="mt-2.5 h-1.5 w-full bg-[#E5E5E5] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        item.status === 'DONE' ? 'bg-[#111111]' : 'bg-[#C81E1E]'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {item.error && (
                  <p className="mt-1.5 text-xs text-[#C81E1E]" role="alert">
                    {item.error}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Optional External Link (>500MB video fallback) & Voice Notes */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label
            htmlFor="externalLink"
            className="flex items-center gap-1.5 text-sm font-semibold text-[#111111] mb-1.5"
          >
            <Link2 className="w-4 h-4" />
            <span>Link Google Drive / YouTube dự phòng (tùy chọn)</span>
          </label>
          <input
            id="externalLink"
            type="url"
            placeholder="Dùng khi video cũ nặng trên 500MB..."
            value={externalLink}
            onChange={(e) => setExternalLink(e.target.value)}
            disabled={isUploading}
            className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 text-sm text-[#111111] outline-none transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="voiceNote"
            className="block text-sm font-semibold text-[#111111] mb-1.5"
          >
            Ghi chú yêu cầu riêng về giọng đọc (tùy chọn)
          </label>
          <input
            id="voiceNote"
            type="text"
            placeholder="VD: Giữ đúng chất giọng miền Nam, tốc độ hơi nhanh..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isUploading}
            className="w-full bg-[#F5F5F5] border border-[#E5E5E5] focus:border-[1.5px] focus:border-[#111111] focus:bg-white px-4 py-3 text-sm text-[#111111] outline-none transition-colors"
          />
        </div>
      </div>

      {validationNotice && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 border border-[#C81E1E] bg-[#F5F5F5] p-4 text-xs sm:text-sm text-[#C81E1E]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{validationNotice}</span>
        </div>
      )}

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-xs text-[#737373]">
          Dữ liệu được mã hóa đường truyền và lưu trực tiếp vào kho dữ liệu bảo mật riêng cho đơn{' '}
          <span className="font-mono-tech font-semibold text-[#111111]">{orderCode}</span>.
        </p>

        <button
          type="button"
          onClick={handleStartUpload}
          disabled={isUploading}
          className="inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] disabled:opacity-60 text-white font-semibold uppercase tracking-wide text-sm px-7 py-4 rounded-[6px] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>
            {isUploading ? 'ĐANG TẢI FILE LÊN STUDIO...' : 'GỬI TOÀN BỘ FILE CHO STUDIO'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </section>
  );
}

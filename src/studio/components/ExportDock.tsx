import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Download, FileAudio, FileText, Loader2, PackageCheck } from 'lucide-react';
import { formatDurationBadge } from '../studioLogic';

interface ExportDockProps {
  readyCount: number;
  totalCount: number;
  totalReadyDurationSec: number;
  isExporting: boolean;
  isSimulatedMode: boolean;
  onExportWav: () => void;
  onExportMp3: () => void;
  onExportSrt: () => void;
  onExportBundle: () => void;
}

export function ExportDock({
  readyCount,
  totalCount,
  totalReadyDurationSec,
  isExporting,
  isSimulatedMode,
  onExportWav,
  onExportMp3,
  onExportSrt,
  onExportBundle,
}: ExportDockProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const canExport = readyCount > 0 && !isExporting;

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <footer className="sticky bottom-0 z-30 border-t border-[#E5E5E5] bg-white">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-auto sm:h-15 py-2.5 sm:py-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Left: Spec & subtle MVP indicator */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#737373] min-w-0">
          <span className="font-mono-tech font-medium text-[#111111] whitespace-nowrap">
            48kHz · -16 LUFS
          </span>
          <span className="text-[#E5E5E5]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-tech whitespace-nowrap">
            {readyCount}/{totalCount} câu · {formatDurationBadge(totalReadyDurationSec)}
          </span>
          {isSimulatedMode && (
            <>
              <span className="text-[#E5E5E5]" aria-hidden="true">
                ·
              </span>
              <span
                title="Đang dùng âm thanh mô phỏng để kiểm thử trước khi gắn máy chủ GPU Modal"
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#737373]" aria-hidden="true" />
                <span>Chế độ MVP</span>
              </span>
            </>
          )}
        </div>

        {/* Right: Hairline .SRT + Red Split Button "Xuất Audio" (defaults to Bundle) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canExport}
            onClick={onExportSrt}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 border border-[#E5E5E5] hover:border-[#111111] bg-white disabled:opacity-45 disabled:hover:border-[#E5E5E5] disabled:cursor-not-allowed text-[#111111] text-xs font-medium px-3.5 py-2 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Tải phụ đề .SRT</span>
          </button>

          <div ref={menuContainerRef} className="relative flex-1 sm:flex-initial flex">
            <button
              type="button"
              disabled={!canExport}
              onClick={onExportBundle}
              title="Tải ngay trọn bộ .WAV + .MP3 + .SRT"
              className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C81E1E] hover:bg-[#A51616] disabled:bg-[#E5E5E5] disabled:text-[#737373] disabled:cursor-not-allowed text-white text-xs font-semibold px-4 py-2 rounded-l-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Xuất Audio</span>
            </button>

            <button
              type="button"
              disabled={!canExport}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Chọn định dạng xuất Audio"
              className="inline-flex items-center justify-center bg-[#C81E1E] hover:bg-[#A51616] disabled:bg-[#E5E5E5] disabled:text-[#737373] disabled:cursor-not-allowed text-white border-l border-white/25 px-2.5 py-2 rounded-r-md transition-colors cursor-pointer shrink-0"
            >
              <ChevronUp
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && canExport && (
              <div
                role="menu"
                aria-label="Tùy chọn định dạng xuất"
                className="absolute right-0 bottom-full mb-2 w-60 bg-white border border-[#E5E5E5] rounded-md py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportBundle();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#111111] hover:bg-[#F5F5F5] flex items-center gap-2.5 cursor-pointer"
                >
                  <PackageCheck className="w-4 h-4 text-[#C81E1E] shrink-0" />
                  <div>
                    <div className="font-semibold">Trọn bộ (.WAV + .MP3 + .SRT)</div>
                    <div className="text-[11px] text-[#737373]">Mặc định · Đủ bộ cho CapCut</div>
                  </div>
                </button>

                <div className="my-1 border-t border-[#E5E5E5]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportWav();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#111111] hover:bg-[#F5F5F5] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileAudio className="w-4 h-4 text-[#737373] shrink-0" />
                  <div>
                    <div className="font-medium">Tải riêng .WAV</div>
                    <div className="text-[11px] text-[#737373]">48kHz PCM chuẩn phòng thu</div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportMp3();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#111111] hover:bg-[#F5F5F5] flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#737373] shrink-0" />
                  <div>
                    <div className="font-medium">Tải riêng .MP3</div>
                    <div className="text-[11px] text-[#737373]">
                      {isSimulatedMode ? 'Bản mẫu MVP chờ GPU Modal' : 'Nhẹ, gửi nhanh qua Zalo'}
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

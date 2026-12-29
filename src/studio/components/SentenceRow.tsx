import { Loader2, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { formatDurationBadge } from '../studioLogic';
import { ScriptSentence } from '../types';

interface SentenceRowProps {
  index: number;
  sentence: ScriptSentence;
  isPlaying: boolean;
  isQuotaExceeded: boolean;
  disableDelete: boolean;
  onChangeText: (id: string, nextText: string) => void;
  onSynthesizeOne: (id: string) => void;
  onTogglePlay: (id: string) => void;
  onInsertBelow: (id: string) => void;
  onDelete: (id: string) => void;
}

function getStatusMeta(status: ScriptSentence['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'generating':
      return { label: 'Đang tạo...', className: 'text-[#C81E1E] font-medium' };
    case 'ready':
      return { label: 'Sẵn sàng', className: 'text-[#111111] font-medium' };
    case 'stale':
      return { label: 'Cần tạo lại', className: 'text-[#C81E1E] font-medium' };
    case 'error':
      return { label: 'Lỗi tạo giọng', className: 'text-[#C81E1E] font-medium' };
    default:
      return { label: 'Chưa tạo', className: 'text-[#737373]' };
  }
}

export function SentenceRow({
  index,
  sentence,
  isPlaying,
  isQuotaExceeded,
  disableDelete,
  onChangeText,
  onSynthesizeOne,
  onTogglePlay,
  onInsertBelow,
  onDelete,
}: SentenceRowProps) {
  const indexLabel = String(index + 1).padStart(2, '0');
  const statusMeta = getStatusMeta(sentence.status);
  const canPlay = Boolean(sentence.audioUrl) && sentence.status !== 'generating';
  const canSynthesize =
    sentence.text.trim().length > 0 && sentence.status !== 'generating' && !isQuotaExceeded;

  return (
    <article
      className={`group rounded border transition-colors duration-150 ${
        isPlaying
          ? 'border-[#111111] bg-[#FAFAFA]'
          : sentence.status === 'stale' || sentence.status === 'error'
            ? 'border-[#C81E1E]/45 bg-white'
            : 'border-[#E5E5E5] bg-white hover:border-[#111111]/35'
      }`}
    >
      <div className="p-4 sm:p-5 flex items-start gap-3.5">
        {/* Clean Numeric Index */}
        <div className="pt-1 shrink-0 w-6">
          <span
            className={`font-mono-tech text-xs font-medium block ${
              isPlaying ? 'text-[#C81E1E]' : 'text-[#737373]'
            }`}
          >
            {indexLabel}
          </span>
        </div>

        {/* Editable Sentence Body & Quiet Footer */}
        <div className="flex-1 min-w-0">
          <textarea
            rows={Math.min(6, Math.max(2, Math.ceil(sentence.text.length / 64)))}
            value={sentence.text}
            onChange={(e) => onChangeText(sentence.id, e.target.value)}
            aria-label={`Nội dung câu ${indexLabel}`}
            placeholder="Nhập nội dung câu cần đọc..."
            className="w-full resize-y bg-transparent text-[15px] sm:text-base text-[#111111] leading-relaxed outline-none placeholder:text-[#737373] rounded border border-transparent focus:border-[#E5E5E5] focus:bg-[#FAFAFA] px-2 py-1 -mx-2 -my-1 transition-colors"
          />

          {sentence.error && (
            <p className="mt-2 text-xs text-[#C81E1E]">{sentence.error}</p>
          )}

          <div className="mt-3.5 pt-3 border-t border-[#E5E5E5]/80 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Status + Duration */}
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className={statusMeta.className}>{statusMeta.label}</span>
              <span className="text-[#E5E5E5]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tech text-[#737373]">
                {sentence.status === 'ready'
                  ? formatDurationBadge(sentence.durationSec)
                  : `~${formatDurationBadge(sentence.durationSec)}`}
              </span>
              {isPlaying && (
                <>
                  <span className="text-[#E5E5E5]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#C81E1E] font-medium">Đang phát</span>
                </>
              )}
            </div>

            {/* Right: Primary Play/Regen + Low-Profile Hover Add/Delete */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!canPlay}
                onClick={() => onTogglePlay(sentence.id)}
                title={isPlaying ? 'Dừng phát' : 'Phát câu này'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs sm:text-[13px] font-medium border transition-colors whitespace-nowrap ${
                  !canPlay
                    ? 'border-[#E5E5E5] text-[#737373]/45 cursor-not-allowed'
                    : isPlaying
                      ? 'border-[#111111] bg-[#111111] text-white cursor-pointer'
                      : 'border-[#E5E5E5] bg-white hover:border-[#111111] text-[#111111] cursor-pointer'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current shrink-0" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current shrink-0" />
                    <span>Phát</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!canSynthesize}
                onClick={() => onSynthesizeOne(sentence.id)}
                title="Tạo lại riêng câu này"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs sm:text-[13px] font-medium border transition-colors whitespace-nowrap ${
                  !canSynthesize
                    ? 'border-[#E5E5E5] text-[#737373]/45 cursor-not-allowed'
                    : sentence.status === 'stale' || sentence.status === 'error'
                      ? 'border-[#C81E1E] bg-[#C81E1E] hover:bg-[#A51616] text-white cursor-pointer'
                      : 'border-[#E5E5E5] bg-[#F5F5F5] hover:border-[#111111] text-[#111111] cursor-pointer'
                }`}
              >
                {sentence.status === 'generating' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{sentence.status === 'ready' ? 'Tạo lại' : 'Tạo'}</span>
              </button>

              <div className="flex items-center gap-0.5 pl-1 opacity-60 lg:opacity-25 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => onInsertBelow(sentence.id)}
                  aria-label={`Thêm câu dưới câu ${indexLabel}`}
                  title="Thêm câu bên dưới"
                  className="inline-flex items-center justify-center w-7 h-7 rounded text-[#737373] hover:text-[#111111] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={disableDelete}
                  onClick={() => onDelete(sentence.id)}
                  aria-label={`Xóa câu ${indexLabel}`}
                  title="Xóa câu này"
                  className="inline-flex items-center justify-center w-7 h-7 rounded text-[#737373] hover:text-[#C81E1E] hover:bg-[#F5F5F5] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

import { AlertTriangle } from 'lucide-react';
import { formatMinutesVi } from '../studioLogic';
import { FairUseQuota } from '../types';

interface FairUseBarProps {
  quota: FairUseQuota;
  onOpenQuotaModal?: () => void;
}

export function FairUseBar({ quota, onOpenQuotaModal }: FairUseBarProps) {
  const isDanger = quota.level === 'warning' || quota.level === 'exceeded';
  const fillColor = isDanger ? 'bg-[#C81E1E]' : 'bg-[#111111]';
  const textColor = isDanger ? 'text-[#C81E1E]' : 'text-[#737373]';

  const content = (
    <div className="inline-flex items-center gap-2.5">
      <div className={`inline-flex items-center gap-1 font-mono-tech text-xs whitespace-nowrap ${textColor}`}>
        {isDanger && <AlertTriangle className="w-3.5 h-3.5 text-[#C81E1E] shrink-0" />}
        <span className={isDanger ? 'font-semibold text-[#C81E1E]' : 'text-[#111111] font-medium'}>
          {formatMinutesVi(quota.usedMinutes)}
        </span>
        <span>/ {quota.limitMinutes} phút</span>
      </div>

      <div
        className="hidden sm:block w-24 md:w-28 h-1.5 bg-[#E5E5E5] rounded-full overflow-hidden shrink-0"
        role="progressbar"
        aria-label="Hạn mức Fair Use hàng tháng"
        aria-valuenow={quota.usedMinutes}
        aria-valuemin={0}
        aria-valuemax={quota.limitMinutes}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${fillColor}`}
          style={{ width: `${Math.min(100, Math.max(0, quota.percent))}%` }}
        />
      </div>
    </div>
  );

  if (quota.level === 'exceeded' && onOpenQuotaModal) {
    return (
      <button
        type="button"
        onClick={onOpenQuotaModal}
        title="Đã đạt hạn mức 300 phút/tháng — bấm để mở Phòng Thu Đám Mây Độc Lập"
        className="inline-flex items-center px-2 py-1 rounded hover:bg-[#F5F5F5] transition-colors cursor-pointer whitespace-nowrap"
      >
        {content}
      </button>
    );
  }

  return (
    <div
      title={`Còn ${formatMinutesVi(quota.remainingMinutes)} phút trong hạn mức Fair Use tháng này`}
      className="inline-flex items-center"
    >
      {content}
    </div>
  );
}

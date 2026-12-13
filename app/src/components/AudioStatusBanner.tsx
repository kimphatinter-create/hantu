import { Square } from 'lucide-react';
import { stopSpeech } from '../lib/tones';

interface AudioStatusBannerProps {
  message: string;
  onDismiss: () => void;
  className?: string;
}

export function AudioStatusBanner({
  message,
  onDismiss,
  className = 'mt-3',
}: AudioStatusBannerProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      className={`${className} flex items-center justify-between gap-2.5 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-medium leading-relaxed text-[#524A42]`}
    >
      <span className="min-w-0 flex-1">{message}</span>
      <button
        type="button"
        onClick={() => {
          stopSpeech();
          onDismiss();
        }}
        aria-label="Dừng âm thanh"
        className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#DFD2BC] bg-[#FFFDF9] px-2 py-1 text-[11px] font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9] hover:text-[#1C1917]"
      >
        <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
        <span>Dừng</span>
      </button>
    </div>
  );
}

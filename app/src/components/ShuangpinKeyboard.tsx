import { useState } from 'react';
import { ChevronDown, ChevronUp, Keyboard } from 'lucide-react';
import { XIAOHE_KEY_LABELS } from '../lib/pinyinIme';
import type { TypingScheme } from '../types/hanzi';

interface ShuangpinKeyboardProps {
  scheme: TypingScheme;
  highlightKeys: string[];
  onKeyPress?: (key: string) => void;
}

const KEY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

export function ShuangpinKeyboard({
  scheme,
  highlightKeys,
  onKeyPress,
}: ShuangpinKeyboardProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const activeSet = new Set(highlightKeys.map((k) => k.toLowerCase()));

  return (
    <section
      aria-label="Sơ đồ bàn phím Thanh mẫu và Vận mẫu"
      data-testid="shuangpin-keyboard"
      className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-3.5 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#1C1917]">
            {scheme === 'xiaohe'
              ? 'Bàn phím Song bính Tiểu Hạc (小鹤双拼)'
              : 'Bàn phím Toàn bính (全拼 · dùng v thay ü)'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#B91C1C]/30 bg-[#FEF2F2] px-2 py-0.5 text-[#B91C1C]">
            Thanh mẫu
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/30 bg-[#F0FDFA] px-2 py-0.5 text-[#0F766E]">
            Vận mẫu
          </span>
          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#524A42] sm:hidden"
          >
            <span>{mobileExpanded ? 'Ẩn bàn phím' : 'Hiện sơ đồ phím'}</span>
            {mobileExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className={`${mobileExpanded ? 'mt-3 block' : 'mt-3 hidden sm:block'} space-y-1.5`}>
        {KEY_ROWS.map((row, rowIdx) => (
          <div
            key={row.join('')}
            className={`grid gap-1 sm:gap-1.5 ${
              rowIdx === 0
                ? 'grid-cols-10'
                : rowIdx === 1
                  ? 'mx-auto max-w-[92%] grid-cols-9'
                  : 'mx-auto max-w-[74%] grid-cols-7'
            }`}
          >
            {row.map((key) => {
              const meta = XIAOHE_KEY_LABELS[key];
              const isHighlighted = activeSet.has(key);
              const isV = key === 'v';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onKeyPress?.(key)}
                  className={`flex min-h-[46px] flex-col items-center justify-between rounded-xl border px-1 py-1 text-center transition-all sm:min-h-[54px] sm:px-1.5 sm:py-1.5 ${
                    isHighlighted
                      ? 'border-[#B91C1C] bg-[#FFFBEB] ring-2 ring-[#B45309]/60 shadow-xs'
                      : 'border-[#DFD2BC] bg-[#FAF6EE]/90 hover:border-[#C8AE86] hover:bg-[#FFFDF9]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5 text-[10px] leading-none">
                    <span className="font-bold uppercase text-[#1C1917] sm:text-xs">{key}</span>
                    {scheme === 'xiaohe' ? (
                      <span className="font-bold text-[#B91C1C]">
                        {meta?.initial ?? ''}
                      </span>
                    ) : isV ? (
                      <span className="font-bold text-[#B45309]">ü</span>
                    ) : null}
                  </div>
                  {scheme === 'xiaohe' ? (
                    <span className="w-full truncate text-[9px] font-semibold leading-tight text-[#0F766E] sm:text-[10px]">
                      {meta?.finals.join('/') ?? ''}
                    </span>
                  ) : (
                    <span className="text-[9px] font-medium leading-tight text-[#766B60]">
                      {isV ? 'nv, lv' : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

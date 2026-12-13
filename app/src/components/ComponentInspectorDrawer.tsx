import { AlertTriangle, ArrowRight, Layers, Volume2, X } from 'lucide-react';
import {
  buildCompositionRecipes,
  COMPONENT_ROLE_STYLES,
  resolveComposableSymbol,
} from '../lib/composition';
import { speakMandarin, TONE_META } from '../lib/tones';
import type { ComponentEntry, HanziComponentRef, HanziEntry } from '../types/hanzi';

interface ComponentInspectorDrawerProps {
  componentRef: HanziComponentRef;
  componentMeta: ComponentEntry | null;
  allCharacters: HanziEntry[];
  currentChar: string;
  onSelectChar: (char: string) => void;
  onTryComposeComponent?: (symbol: string) => void;
  onAudioFeedback?: (msg: string) => void;
  onClose: () => void;
}

export function ComponentInspectorDrawer({
  componentRef,
  componentMeta,
  allCharacters,
  currentChar,
  onSelectChar,
  onTryComposeComponent,
  onAudioFeedback,
  onClose,
}: ComponentInspectorDrawerProps) {
  const roleStyle = COMPONENT_ROLE_STYLES[componentRef.role];
  const isCorrupted = componentRef.role === 'corrupted';
  const effectiveMeta = isCorrupted ? null : componentMeta;

  const matchingChars = allCharacters.filter((entry) =>
    entry.structure.components.some((c) => {
      if (isCorrupted) {
        return c.role === 'corrupted' && c.symbol === componentRef.symbol;
      }
      if (c.role === 'corrupted') {
        return false;
      }
      return (
        c.symbol === componentRef.symbol ||
        (effectiveMeta?.variants.includes(c.symbol) ?? false) ||
        effectiveMeta?.symbol === c.symbol
      );
    }),
  );

  // Recursive drill-down: only when component is NOT a corrupted Lệ biến homoglyph
  const selfEntry = isCorrupted
    ? undefined
    : (allCharacters.find((c) => c.char === componentRef.symbol) ??
      (effectiveMeta ? allCharacters.find((c) => c.char === effectiveMeta.symbol) : undefined));

  // Optional disambiguation link if a corrupted glyph visually resembles an existing standalone character
  const homoglyphWarningEntry = isCorrupted
    ? allCharacters.find((c) => c.char === componentRef.symbol && c.char !== currentChar)
    : undefined;

  const composableSymbols = new Set(
    buildCompositionRecipes(allCharacters).flatMap((r) => [r.leftSymbol, r.rightSymbol]),
  );
  const composableTarget = isCorrupted
    ? null
    : resolveComposableSymbol(componentRef.symbol, effectiveMeta, composableSymbols);

  return (
    <div
      role="region"
      aria-label={`Chi tiết bộ kiện ${componentRef.symbol}`}
      className="rounded-2xl border-2 border-[#C8AE86] bg-[#FFFDF9] p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE] font-hanzi text-4xl text-[#1C1917]">
            {componentRef.symbol}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${roleStyle.bgClass} ${roleStyle.borderClass} ${roleStyle.textClass}`}
              >
                {roleStyle.iconSymbol} {roleStyle.shortTag}
              </span>
              {effectiveMeta && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    effectiveMeta.is_kangxi_radical
                      ? 'bg-[#EFE5D5] text-[#524A42]'
                      : 'border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {effectiveMeta.is_kangxi_radical
                    ? `Bộ thủ Khang Hy #${effectiveMeta.kangxi_radical_index}`
                    : 'Không phải Bộ thủ Khang Hy'}
                </span>
              )}
            </div>
            <h4 className="mt-1 text-base font-bold text-[#1C1917]">
              {isCorrupted
                ? `Dạng Lệ biến trông giống "${componentRef.symbol}"`
                : effectiveMeta
                  ? effectiveMeta.name_vi
                  : `Bộ kiện ${componentRef.symbol}`}
            </h4>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết bộ kiện"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {isCorrupted && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2.5 text-xs leading-relaxed text-[#92400E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
          <div className="space-y-1.5">
            <p>
              <strong>Lưu ý Lệ biến (biến dạng chữ cổ):</strong> Mảnh này trong chữ {currentChar} chỉ
              trông giống chữ quen thuộc về hình dáng sau khi viết nhanh thời Lệ thư — gốc lịch sử của
              nó khác nghĩa hiện tại ({componentRef.meaning_or_sound_vi}).
            </p>
            {homoglyphWarningEntry && (
              <button
                type="button"
                onClick={() => onSelectChar(homoglyphWarningEntry.char)}
                className="inline-flex items-center gap-1 font-semibold text-[#B45309] underline hover:text-[#92400E]"
              >
                <span>
                  Phân biệt tránh nhầm với chữ {homoglyphWarningEntry.char} ({homoglyphWarningEntry.pronunciation.han_viet} — {homoglyphWarningEntry.meaning_vi_short})
                </span>
                <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2 text-sm text-[#1C1917]">
        <p>
          <strong className="text-[#524A42]">Vai trò trong chữ {currentChar}:</strong>{' '}
          {componentRef.meaning_or_sound_vi}
        </p>
        {effectiveMeta && (
          <>
            <p className="text-xs leading-relaxed text-[#524A42]">
              <strong className="text-[#1C1917]">Hình ảnh gốc:</strong>{' '}
              {effectiveMeta.origin_image_vi}
            </p>
            {effectiveMeta.variants.length > 0 && (
              <p className="text-xs text-[#524A42]">
                <strong className="text-[#1C1917]">Biến thể thường gặp:</strong>{' '}
                <span className="font-hanzi text-base text-[#1C1917]">
                  {effectiveMeta.symbol} ↔ {effectiveMeta.variants.join(' · ')}
                </span>
              </p>
            )}
          </>
        )}
      </div>

      {selfEntry && selfEntry.char !== currentChar && (
        <div className="mt-3.5 rounded-xl border border-[#C2410C]/30 bg-[#FFF1E6]/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#C2410C]">
                Phân rã tầng sâu: {selfEntry.char} ({selfEntry.pronunciation.pinyin} · Hán-Việt:{' '}
                {selfEntry.pronunciation.han_viet})
              </p>
              <p className="mt-0.5 text-xs text-[#524A42]">
                {selfEntry.structure.composition_formula_vi}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectChar(selfEntry.char)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#C2410C] px-3 py-1 text-xs font-semibold text-[#FFFFFF] hover:bg-[#9A3412]"
            >
              <span>Mở thẻ chữ {selfEntry.char}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="mt-3.5 border-t border-[#EFE5D5] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#524A42]">
            Các chữ cùng mang bộ kiện này ({matchingChars.length})
          </p>
          {onTryComposeComponent && composableTarget && (
            <button
              type="button"
              onClick={() => onTryComposeComponent(composableTarget)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#0F766E]/35 bg-[#E6F4F1] px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#D1ECE6]"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {composableTarget !== componentRef.symbol
                  ? `Ghép thử dạng ${composableTarget}`
                  : `Ghép thử mảnh ${composableTarget}`}
              </span>
            </button>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          {matchingChars.map((m) => {
            const tone = TONE_META[m.pronunciation.tone];
            const isCurrent = m.char === currentChar;
            return (
              <div
                key={m.char}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 ${
                  isCurrent
                    ? 'border-[#B91C1C]/45 bg-[#FEF2F2]/75'
                    : 'border-[#DFD2BC] bg-[#FAF6EE] hover:border-[#C8AE86]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => !isCurrent && onSelectChar(m.char)}
                  disabled={isCurrent}
                  className="flex items-center gap-1.5 text-left"
                >
                  <span className="font-hanzi text-xl leading-none text-[#1C1917]">{m.char}</span>
                  <span className={`font-formula text-xs font-bold ${tone.textColorClass}`}>
                    {m.pronunciation.pinyin}
                  </span>
                  <span className="text-[11px] text-[#524A42]">({m.pronunciation.han_viet})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = speakMandarin(m.char, 1, () => onAudioFeedback?.(''));
                    onAudioFeedback?.(res.messageVi);
                  }}
                  aria-label={`Nghe chữ ${m.char}`}
                  className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#766B60] hover:bg-[#FFFDF9] hover:text-[#B91C1C]"
                >
                  <Volume2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

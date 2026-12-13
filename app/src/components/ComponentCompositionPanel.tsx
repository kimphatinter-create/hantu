import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Layers,
  MousePointerClick,
  Volume2,
} from 'lucide-react';
import { COMPONENT_ROLE_STYLES, splitUnicodeChars } from '../lib/composition';
import { speakMandarin, TONE_META } from '../lib/tones';
import type { ComponentEntry, HanziEntry, PhoneticSeriesManifest } from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';
import { ComponentInspectorDrawer } from './ComponentInspectorDrawer';
import { InteractiveHanziSvg } from './InteractiveHanziSvg';
import {
  hasPhoneticFamilyMatch,
  StudioPhoneticFamilyCard,
  usePhoneticSeriesManifest,
} from './PhoneticFamilyWidgets';

interface ComponentCompositionPanelProps {
  entry: HanziEntry;
  availableChars: Set<string>;
  allCharacters?: HanziEntry[];
  components?: ComponentEntry[];
  phoneticManifest?: PhoneticSeriesManifest | null;
  onSelectChar: (char: string) => void;
  onEnsureWaveLoaded?: (wave: 3 | 4) => void;
  onTryComposeComponent?: (symbol: string) => void;
}

export function ComponentCompositionPanel({
  entry,
  availableChars,
  allCharacters = [],
  components = [],
  phoneticManifest = null,
  onSelectChar,
  onEnsureWaveLoaded,
  onTryComposeComponent,
}: ComponentCompositionPanelProps) {
  const { structure } = entry;
  const { manifest: activePhoneticManifest } = usePhoneticSeriesManifest(phoneticManifest);
  const inRichPhoneticNetwork = hasPhoneticFamilyMatch(activePhoneticManifest, entry.char);
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [hoveredCompIndex, setHoveredCompIndex] = useState<number | null>(null);
  const [selectedCompIndex, setSelectedCompIndex] = useState<number | null>(null);
  const [miniCheckSelection, setMiniCheckSelection] = useState<number | null>(null);
  const [hoiYChoice, setHoiYChoice] = useState<'hoi_y' | 'hinh_thanh' | null>(null);

  const charMap = useMemo(() => {
    const map = new Map<string, HanziEntry>();
    for (const c of allCharacters) {
      map.set(c.char, c);
    }
    return map;
  }, [allCharacters]);

  const findComponentMeta = (symbol: string): ComponentEntry | null =>
    components.find((c) => c.symbol === symbol || c.variants.includes(symbol)) ?? null;

  const activeHighlightIndex = hoveredCompIndex ?? selectedCompIndex;
  const inspectedComponent =
    selectedCompIndex !== null ? structure.components[selectedCompIndex] ?? null : null;

  const semanticIndices = structure.components
    .map((c, idx) => (c.role === 'semantic' || c.role === 'iconic' ? idx : -1))
    .filter((idx) => idx >= 0);
  const isAllMeaningComposite =
    structure.components.length >= 2 && semanticIndices.length === structure.components.length;
  const isContrastiveComposite =
    structure.components.length >= 2 &&
    semanticIndices.length > 0 &&
    semanticIndices.length < structure.components.length;
  const primarySemanticIdx = semanticIndices[0] ?? -1;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold leading-snug text-[#1C1917]">
            <Layers className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
            <span>Bóc tách Bộ kiện ({structure.layout_vi})</span>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-formula rounded-md bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#524A42] ring-1 ring-[#DFD2BC]">
              IDS: {structure.ids}
            </span>
          </div>
        </div>

        <AudioStatusBanner
          message={audioNotice}
          onDismiss={() => setAudioNotice('')}
          className="mt-2.5"
        />

        <p className="mt-2.5 text-sm font-semibold leading-relaxed text-[#1C1917]">
          {structure.composition_formula_vi}
        </p>

        {/* Explicit Composition Method & Clickable Prerequisite Chain */}
        {(structure.composition_method_vi || (entry.learning_stage?.prerequisites?.length ?? 0) > 0) && (
          <div
            className="mt-3 rounded-xl border border-[#0F766E]/25 bg-[#FFFDF9] p-3.5"
            data-testid="composition-method-guide"
          >
            {structure.composition_method_vi && (
              <p className="text-xs leading-relaxed text-[#1C1917]">
                <strong className="font-bold text-[#0F766E]">Phương pháp ghép đúng:</strong>{' '}
                {structure.composition_method_vi}
              </p>
            )}
            {(entry.learning_stage?.prerequisites?.length ?? 0) > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#EFE5D5] pt-2.5">
                <span className="text-[11px] font-bold text-[#524A42]">
                  Chữ gốc tiên quyết (bấm để ôn nhanh):
                </span>
                {entry.learning_stage!.prerequisites.map((prereq) => {
                  const pEntry = charMap.get(prereq);
                  const canJump = availableChars.has(prereq);
                  return canJump ? (
                    <button
                      key={`prereq-${prereq}`}
                      type="button"
                      onClick={() => onSelectChar(prereq)}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#0F766E]/35 bg-[#E6F4F1]/75 px-2.5 py-1 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1]"
                    >
                      <span className="font-hanzi text-base leading-none text-[#0F766E]">
                        {prereq}
                      </span>
                      {pEntry && (
                        <span className="text-[11px] text-[#524A42]">
                          {pEntry.pronunciation.pinyin} · {pEntry.pronunciation.han_viet}
                        </span>
                      )}
                    </button>
                  ) : (
                    <span
                      key={`prereq-${prereq}`}
                      className="inline-flex items-center rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 font-hanzi text-base text-[#1C1917]"
                    >
                      {prereq}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Interactive SVG + Clickable Component Cards */}
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-1.5">
            <InteractiveHanziSvg
              char={entry.char}
              components={structure.components}
              activeComponentIndex={activeHighlightIndex}
              onHoverComponent={setHoveredCompIndex}
              onSelectComponent={(idx) =>
                setSelectedCompIndex((prev) => (prev === idx ? null : idx))
              }
              size={148}
            />
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#766B60]">
              <MousePointerClick className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Chạm nét hoặc thẻ để xem sâu</span>
            </span>
          </div>

          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-1 xl:grid-cols-2">
            {structure.components.map((comp, index) => {
              const style = COMPONENT_ROLE_STYLES[comp.role];
              const isHighlighted = activeHighlightIndex === index;
              const isSelected = selectedCompIndex === index;
              return (
                <button
                  key={`${comp.symbol}-${index}`}
                  type="button"
                  onMouseEnter={() => setHoveredCompIndex(index)}
                  onMouseLeave={() => setHoveredCompIndex(null)}
                  onClick={() => setSelectedCompIndex((prev) => (prev === index ? null : index))}
                  aria-expanded={isSelected}
                  className={`min-w-0 rounded-2xl border-[1.5px] p-3.5 text-left transition-all ${style.bgClass} ${style.borderClass} ${
                    isHighlighted
                      ? 'ring-2 ring-[#B91C1C]/45 shadow-sm'
                      : 'hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFFDF9] font-hanzi text-3xl text-[#1C1917] shadow-2xs ring-1 ring-[#DFD2BC]/70">
                      {comp.symbol}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`inline-flex max-w-full flex-wrap items-center gap-1 text-xs font-bold uppercase leading-snug tracking-wide ${style.textClass}`}
                        >
                          <span aria-hidden="true">{style.iconSymbol}</span>
                          <span className="break-words">{style.badgeText}</span>
                        </span>
                        {comp.stroke_indices && comp.stroke_indices.length > 0 && (
                          <span className="font-formula text-[11px] font-semibold text-[#766B60]">
                            {comp.stroke_indices.length} nét
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-[#1C1917]">
                        {comp.meaning_or_sound_vi}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-[#0F766E]">
                        {isSelected ? 'Đang mở chi tiết ▲' : 'Bấm xem chi tiết bộ kiện →'}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* In-place Component Inspector Drawer */}
        {inspectedComponent && (
          <div className="mt-4">
            <ComponentInspectorDrawer
              componentRef={inspectedComponent}
              componentMeta={
                inspectedComponent.role === 'corrupted'
                  ? null
                  : findComponentMeta(inspectedComponent.symbol)
              }
              allCharacters={allCharacters}
              currentChar={entry.char}
              onSelectChar={onSelectChar}
              onTryComposeComponent={onTryComposeComponent}
              onAudioFeedback={setAudioNotice}
              onClose={() => setSelectedCompIndex(null)}
            />
          </div>
        )}

        {/* 5-second Mini-Check: Contrastive (Hình thanh / Lệ biến) vs All-Meaning (Hội ý) */}
        {isContrastiveComposite && (
          <div
            className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5"
            data-testid="composition-mini-check"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>Thử nhanh 5 giây: Mảnh nào gợi Ý NGHĨA cho chữ {entry.char}?</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {structure.components.map((comp, idx) => {
                  const chosen = miniCheckSelection === idx;
                  const isRight = semanticIndices.includes(idx);
                  return (
                    <button
                      key={`mini-${comp.symbol}-${idx}`}
                      type="button"
                      onClick={() => setMiniCheckSelection(idx)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                        chosen
                          ? isRight
                            ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                            : 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                          : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#1C1917] hover:bg-[#F3EAD9]'
                      }`}
                    >
                      <span className="font-hanzi text-base">{comp.symbol}</span>
                      <span>(Mảnh {idx + 1})</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {miniCheckSelection !== null && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#524A42]">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    semanticIndices.includes(miniCheckSelection) ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {semanticIndices.includes(miniCheckSelection)
                    ? `Chính xác! "${structure.components[miniCheckSelection].symbol}" gợi nghĩa (${structure.components[miniCheckSelection].meaning_or_sound_vi}).`
                    : `Chưa đúng — hãy nhìn vào "${structure.components[primarySemanticIdx].symbol}" (${structure.components[primarySemanticIdx].meaning_or_sound_vi}) nhé!`}
                </span>
              </p>
            )}
          </div>
        )}

        {isAllMeaningComposite && (
          <div
            className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5"
            data-testid="composition-mini-check"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>
                  Thử nhanh 5 giây: Chữ {entry.char} ({structure.components.map((c) => c.symbol).join(' + ')}) ghép theo phép nào?
                </span>
              </p>
              <div className="grid w-full grid-cols-1 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => setHoiYChoice('hoi_y')}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold leading-snug transition-colors sm:min-h-[34px] sm:py-1 ${
                    hoiYChoice === 'hoi_y'
                      ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                      : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#1C1917] hover:bg-[#F3EAD9]'
                  }`}
                >
                  <span>Hội ý · Cả 2 mảnh cùng gợi nghĩa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHoiYChoice('hinh_thanh')}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold leading-snug transition-colors sm:min-h-[34px] sm:py-1 ${
                    hoiYChoice === 'hinh_thanh'
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#1C1917] hover:bg-[#F3EAD9]'
                  }`}
                >
                  <span>Hình thanh · 1 mảnh nghĩa + 1 mảnh âm</span>
                </button>
              </div>
            </div>
            {hoiYChoice !== null && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#524A42]">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    hoiYChoice === 'hoi_y' ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {hoiYChoice === 'hoi_y'
                    ? `Chính xác! Cả "${structure.components[0].symbol}" (${structure.components[0].meaning_or_sound_vi}) và "${structure.components[1].symbol}" (${structure.components[1].meaning_or_sound_vi}) đều đóng góp Ý NGHĨA — không có mảnh gợi âm.`
                    : `Chưa đúng — ở chữ ${entry.char}, cả "${structure.components[0].symbol}" và "${structure.components[1].symbol}" đều gợi Ý NGHĨA (phép Hội ý / Tượng hình ghép), không mảnh nào gợi âm đọc ${entry.pronunciation.pinyin}!`}
                </span>
              </p>
            )}
          </div>
        )}

        <p className="mt-3 text-xs leading-relaxed text-[#766B60]">
          Phân biệt: Bộ thủ Khang Hy số {structure.radical_kangxi.index} ({structure.radical_kangxi.symbol} —{' '}
          {structure.radical_kangxi.name_vi}) chỉ dùng để tra từ điển giấy; khi học nhớ chữ hãy bám vào{' '}
          <strong className="text-[#1C1917]">Bộ kiện Nghĩa phù &amp; Thanh phù</strong> ở trên.
        </p>
      </div>

      {/* Rich Phonetic Family Hub (2-color position diagram, sound similarity, 3 traps) */}
      <StudioPhoneticFamilyCard
        char={entry.char}
        phoneticManifest={activePhoneticManifest}
        onSelectChar={onSelectChar}
        onEnsureWaveLoaded={onEnsureWaveLoaded}
      />

      {!inRichPhoneticNetwork && structure.phonetic_family_examples.length > 0 && (
        <div className="rounded-xl border border-[#C2410C]/30 bg-[#FFF1E6]/65 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#C2410C]">
              Họ chữ cùng mảnh gợi âm (Học 1 nhớ 5)
            </h4>
            {structure.phonetic_series_id && (
              <span className="font-formula text-xs text-[#9A3412]">
                {structure.phonetic_series_id}
              </span>
            )}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {structure.phonetic_family_examples.map((famChar) => {
              const famEntry = charMap.get(famChar);
              const isAvailable = availableChars.has(famChar);
              const tone = famEntry ? TONE_META[famEntry.pronunciation.tone] : null;
              return (
                <button
                  key={famChar}
                  type="button"
                  disabled={!isAvailable}
                  onClick={() => isAvailable && onSelectChar(famChar)}
                  className={`flex min-h-[48px] min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                    isAvailable
                      ? 'border-[#C2410C]/45 bg-[#FFFDF9] text-[#1C1917] hover:border-[#C2410C] hover:bg-[#FFF1E6]'
                      : 'cursor-default border-[#DFD2BC] bg-[#FAF6EE] text-[#766B60]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-hanzi text-2xl leading-none">{famChar}</span>
                    {famEntry ? (
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-formula text-xs font-bold ${
                              tone?.textColorClass ?? 'text-[#C2410C]'
                            }`}
                          >
                            {famEntry.pronunciation.pinyin}
                          </span>
                          <span className="text-[11px] text-[#524A42]">
                            {famEntry.pronunciation.han_viet}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#766B60]">
                          {famEntry.meaning_vi_short}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-[#766B60]">Sắp thêm</span>
                    )}
                  </div>
                  {isAvailable && (
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <h4 className="mb-2.5 text-sm font-bold text-[#1C1917]">
          Từ ghép quen thuộc (Bấm từng chữ có trong kho để liên kết · Bấm loa để nghe)
        </h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {structure.compound_words.map((cw) => {
            const wordChars = splitUnicodeChars(cw.word);
            return (
              <div
                key={cw.word}
                className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <div className="flex items-center gap-0.5 font-hanzi text-2xl font-medium text-[#1C1917]">
                      {wordChars.map((ch, idx) =>
                        availableChars.has(ch) && ch !== entry.char ? (
                          <button
                            key={`${cw.word}-${ch}-${idx}`}
                            type="button"
                            onClick={() => onSelectChar(ch)}
                            title={`Mở thẻ chữ ${ch}`}
                            className="rounded px-0.5 text-[#B91C1C] underline decoration-[#B91C1C]/40 underline-offset-4 hover:bg-[#FEF2F2]"
                          >
                            {ch}
                          </button>
                        ) : (
                          <span key={`${cw.word}-${ch}-${idx}`}>{ch}</span>
                        ),
                      )}
                    </div>
                    <span className="font-formula text-xs font-semibold text-[#524A42]">
                      {cw.pinyin}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = speakMandarin(cw.word, 1, () => setAudioNotice(''));
                      setAudioNotice(res.messageVi);
                    }}
                    aria-label={`Nghe đọc từ ghép ${cw.word}`}
                    title={`Nghe phát âm ${cw.word}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FAF6EE] text-[#B91C1C] transition-colors hover:bg-[#F3EAD9]"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-1.5 text-sm font-semibold leading-snug text-[#1C1917]">
                  {cw.meaning_vi}{' '}
                  <span className="font-normal text-[#766B60]">· Hán-Việt: {cw.han_viet}</span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#524A42]">{cw.breakdown_vi}</p>
                {cw.false_friend_warning_vi && (
                  <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2 text-xs leading-relaxed text-[#B91C1C]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Cẩn thận bẫy nghĩa Hán-Việt: {cw.false_friend_warning_vi}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

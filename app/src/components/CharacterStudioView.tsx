import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  PenTool,
  Square,
  Volume2,
} from 'lucide-react';
import { getDayForChar } from '../lib/curriculum';
import {
  speakMandarin,
  stopSpeech,
  TONE_META,
} from '../lib/tones';
import type {
  BoostVocabEntry,
  ComponentEntry,
  CurriculumDay,
  ExpansionManifest,
  ExpansionVocabEntry,
  HanziEntry,
  PhoneticSeriesManifest,
  PolyphoneReading,
  ReviewRating,
  SrsProgressItem,
  StudioPillarTab,
} from '../types/hanzi';
import { ComponentCompositionPanel } from './ComponentCompositionPanel';
import { EtymologyTimeline } from './EtymologyTimeline';
import { HanziWritingPad } from './HanziWritingPad';
import { HistoricalGlyphSvg } from './HistoricalGlyphSvg';
import { InteractiveHanziSvg } from './InteractiveHanziSvg';
import { StudioPhoneticFamilyCard } from './PhoneticFamilyWidgets';
import { PhoneticsPanel } from './PhoneticsPanel';
import { QuickCharWriterCard } from './QuickCharWriterCard';
import { getCachedStrokeData, loadLocalStrokeData } from '../lib/strokes';

interface CharacterStudioViewProps {
  characters: HanziEntry[];
  boostVocab?: BoostVocabEntry[];
  expansionVocab?: ExpansionVocabEntry[];
  expansionManifest?: ExpansionManifest | null;
  waveLoading?: Record<3 | 4, boolean>;
  waveErrors?: Record<3 | 4, string | null>;
  onEnsureWaveLoaded?: (wave: 3 | 4) => void;
  phoneticManifest?: PhoneticSeriesManifest | null;
  components?: ComponentEntry[];
  curriculumDays?: CurriculumDay[];
  selectedChar: string;
  onSelectChar: (char: string) => void;
  activeTab?: StudioPillarTab;
  onTabChange?: (tab: StudioPillarTab) => void;
  progressItem?: SrsProgressItem;
  onToggleMastered: (char: string) => void;
  onWritingComplete: (char: string) => void;
  onRecordReviewRating?: (char: string, rating: ReviewRating) => void;
  onTryComposeComponent?: (symbol: string) => void;
}

const PILLAR_TABS: { id: StudioPillarTab; label: string; icon: typeof BookOpen }[] = [
  { id: 'etymology', label: '1. Lịch sử & Nghĩa', icon: BookOpen },
  { id: 'composition', label: '2. Ghép chữ', icon: Layers },
  { id: 'phonetics', label: '3. Phát âm', icon: Volume2 },
  { id: 'writing', label: '4. Tập viết', icon: PenTool },
];

const REVIEW_RATING_LABELS_VI: Record<ReviewRating, string> = {
  again: 'Quên',
  hard: 'Khó',
  good: 'Nhớ',
  easy: 'Rất chắc',
};

const SM2_RATING_BUTTONS: { id: ReviewRating; label: string; cls: string }[] = [
  { id: 'again', label: 'Quên (1d)', cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]' },
  { id: 'hard', label: 'Khó', cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]' },
  { id: 'good', label: 'Nhớ', cls: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]' },
  { id: 'easy', label: 'Rất chắc', cls: 'border-[#0F766E]/40 bg-[#E6F4F1] text-[#0F766E]' },
];

function ExpansionStrokeColorBox({
  char,
  semanticPart,
  phoneticPart,
}: {
  char: string;
  semanticPart?: string | null;
  phoneticPart?: string | null;
}) {
  const [strokeCounts, setStrokeCounts] = useState<{ sem: number; phon: number } | null>(() => {
    const cached = getCachedStrokeData(char);
    if (!cached) return null;
    return {
      sem: cached.semanticStrokes?.length ?? 0,
      phon: cached.phoneticStrokes?.length ?? 0,
    };
  });
  const [activeCompIdx, setActiveCompIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const cached = getCachedStrokeData(char);
    if (cached) {
      setStrokeCounts({
        sem: cached.semanticStrokes?.length ?? 0,
        phon: cached.phoneticStrokes?.length ?? 0,
      });
      return;
    }
    setStrokeCounts(null);
    loadLocalStrokeData(char)
      .then((d) => {
        if (active) {
          setStrokeCounts({
            sem: d.semanticStrokes?.length ?? 0,
            phon: d.phoneticStrokes?.length ?? 0,
          });
        }
      })
      .catch(() => {
        if (active) setStrokeCounts({ sem: 0, phon: 0 });
      });
    return () => {
      active = false;
    };
  }, [char]);

  if (!strokeCounts || (strokeCounts.sem === 0 && strokeCounts.phon === 0)) {
    return null;
  }

  return (
    <div
      className="mt-3.5 flex items-center gap-3 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/80 p-3"
      data-testid={`expansion-stroke-color-${char}`}
    >
      <InteractiveHanziSvg
        char={char}
        components={[]}
        activeComponentIndex={activeCompIdx}
        onHoverComponent={setActiveCompIdx}
        onSelectComponent={(idx) => setActiveCompIdx((prev) => (prev === idx ? null : idx))}
        size={88}
      />
      <div className="min-w-0 flex-1 space-y-1.5 text-xs">
        <p className="font-bold text-[#1C1917]">Tô màu nét theo Bộ kiện</p>
        <div className="flex flex-wrap gap-1.5">
          {strokeCounts.sem > 0 && semanticPart && (
            <button
              type="button"
              onMouseEnter={() => setActiveCompIdx(0)}
              onMouseLeave={() => setActiveCompIdx(null)}
              onClick={() => setActiveCompIdx((prev) => (prev === 0 ? null : 0))}
              className={`inline-flex min-h-[36px] items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeCompIdx === 0
                  ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                  : 'border-[#0F766E]/35 bg-[#E6F4F1] text-[#0F766E]'
              }`}
            >
              Nghĩa phù {semanticPart} ({strokeCounts.sem} nét)
            </button>
          )}
          {strokeCounts.phon > 0 && phoneticPart && (
            <button
              type="button"
              onMouseEnter={() => setActiveCompIdx(1)}
              onMouseLeave={() => setActiveCompIdx(null)}
              onClick={() => setActiveCompIdx((prev) => (prev === 1 ? null : 1))}
              className={`inline-flex min-h-[36px] items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeCompIdx === 1
                  ? 'border-[#C2410C] bg-[#C2410C] text-[#FFFFFF]'
                  : 'border-[#C2410C]/35 bg-[#FFF1E6] text-[#C2410C]'
              }`}
            >
              Thanh phù {phoneticPart} ({strokeCounts.phon} nét)
            </button>
          )}
        </div>
        <p className="text-[11px] text-[#766B60]">
          Chạm vào nhãn hoặc nét chữ để làm nổi bật phần gợi nghĩa &amp; gợi âm.
        </p>
      </div>
    </div>
  );
}

function ExpansionAncientStagesStrip({
  char,
  traditional,
  wave,
}: {
  char: string;
  traditional: string;
  wave: 2 | 3;
}) {
  return (
    <div
      className="mt-3 rounded-xl border border-[#DFD2BC]/80 bg-[#FFFDF9]/90 p-2.5"
      data-testid={`expansion-ancient-strip-w${wave}-${char}`}
    >
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#766B60]">
        Tự hình cổ đối chiếu (Wikimedia PD / Tiểu Học Đường)
      </p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5 text-center">
        {(
          [
            { stage: 'giap_cot', label: 'Giáp cốt' },
            { stage: 'kim_van', label: 'Kim văn' },
            { stage: 'tieu_trien', label: 'Tiểu triện' },
            { stage: 'le_thu', label: 'Lệ thư' },
          ] as const
        ).map((s) => (
          <div key={s.stage} className="flex flex-col items-center gap-1">
            <HistoricalGlyphSvg
              char={char}
              traditional={traditional}
              stage={s.stage}
              labelVi={s.label}
              variant="compact"
              includeWave2={wave === 2}
              includeWave3={wave === 3}
            />
            <span className="text-[10px] font-medium text-[#524A42]">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PolyphoneReadingsBox({
  char,
  readings,
  onSpeak,
}: {
  char: string;
  readings: PolyphoneReading[];
  onSpeak: (text: string, pinyinNumbered?: string) => void;
}) {
  if (readings.length <= 1) return null;
  return (
    <div
      data-testid={`polyphone-readings-${char}`}
      className="mt-3.5 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB]/80 p-3"
    >
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#B45309]">
        Chữ đa âm ({readings.length} cách đọc phân biệt theo ngữ cảnh)
      </p>
      <div className="mt-2 space-y-1.5">
        {readings.map((rd, idx) => {
          const rdTone = TONE_META[rd.tone] ?? TONE_META[5];
          return (
            <div
              key={`${char}-rd-${idx}-${rd.pinyin}`}
              className="flex items-start justify-between gap-2 rounded-lg border border-[#FDE68A]/80 bg-[#FFFDF9] px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Nghe âm ${rd.pinyin} của chữ ${char}`}
                    onClick={() => onSpeak(char, rd.pinyin_numbered)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none transition hover:opacity-85 ${rdTone.bgColorClass} ${rdTone.borderColorClass} ${rdTone.textColorClass}`}
                  >
                    <span>{rd.pinyin}</span>
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <span className="text-[11px] font-semibold text-[#524A42]">
                    HV: <strong className="text-[#B91C1C]">{rd.han_viet}</strong>
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold leading-snug text-[#1C1917]">
                  {rd.meaning_vi}
                </p>
                {rd.example_word && (
                  <p className="mt-0.5 text-[11px] leading-snug text-[#524A42]">
                    Ví dụ:{' '}
                    <span className="font-hanzi text-xs font-semibold text-[#1C1917]">
                      {rd.example_word}
                    </span>{' '}
                    <span className="font-formula text-[#0F766E]">({rd.example_pinyin})</span> —{' '}
                    {rd.example_meaning_vi}
                  </p>
                )}
              </div>
              {rd.example_word && (
                <button
                  type="button"
                  aria-label={`Nghe ví dụ ${rd.example_word}`}
                  onClick={() => onSpeak(rd.example_word)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] text-[#B91C1C] hover:bg-[#FEF2F2]"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CharacterStudioView({
  characters,
  boostVocab = [],
  expansionVocab = [],
  expansionManifest = null,
  waveLoading = { 3: false, 4: false },
  waveErrors = { 3: null, 4: null },
  onEnsureWaveLoaded,
  phoneticManifest = null,
  components = [],
  curriculumDays = [],
  selectedChar,
  onSelectChar,
  activeTab: controlledTab,
  onTabChange,
  progressItem,
  onToggleMastered,
  onWritingComplete,
  onRecordReviewRating,
  onTryComposeComponent,
}: CharacterStudioViewProps) {
  const [internalTab, setInternalTab] = useState<StudioPillarTab>('etymology');
  const [speechNotice, setSpeechNotice] = useState<{ char: string; text: string } | null>(null);
  const [ribbonScope, setRibbonScope] = useState<'day' | 'all'>(() =>
    curriculumDays.length > 0 ? 'day' : 'all',
  );
  const stripRef = useRef<HTMLDivElement | null>(null);

  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (next: StudioPillarTab) => {
    stopSpeech();
    setSpeechNotice(null);
    setInternalTab(next);
    onTabChange?.(next);
  };

  const coreMatch = useMemo(
    () => characters.find((c) => c.char === selectedChar) ?? null,
    [characters, selectedChar],
  );
  const boostMatch = useMemo(
    () => (coreMatch ? null : boostVocab.find((b) => b.char === selectedChar) ?? null),
    [coreMatch, boostVocab, selectedChar],
  );
  const expansionMatch = useMemo(
    () =>
      coreMatch || boostMatch
        ? null
        : expansionVocab.find((e) => e.char === selectedChar) ?? null,
    [coreMatch, boostMatch, expansionVocab, selectedChar],
  );

  // Detect if selectedChar belongs to Wave 3 or Wave 4 and is still loading / errored
  const pendingExpansionWave = useMemo<3 | 4 | null>(() => {
    if (coreMatch || boostMatch || expansionMatch || !expansionManifest) return null;
    for (const w of expansionManifest.waves) {
      if ((w.wave === 3 || w.wave === 4) && w.topics.some((t) => t.chars.includes(selectedChar))) {
        return w.wave;
      }
    }
    return null;
  }, [coreMatch, boostMatch, expansionMatch, expansionManifest, selectedChar]);

  const entry = coreMatch ?? characters[0];

  const currentDayNum = useMemo(
    () => (entry ? getDayForChar(entry.char, curriculumDays, characters) : 1),
    [entry, curriculumDays, characters],
  );
  const currentDayMeta = useMemo(
    () => curriculumDays.find((d) => d.day === currentDayNum) ?? null,
    [curriculumDays, currentDayNum],
  );

  const ribbonCharacters = useMemo(() => {
    if (ribbonScope === 'day' && currentDayMeta) {
      const charMap = new Map(characters.map((c) => [c.char, c]));
      const dayChars = currentDayMeta.chars
        .map((ch) => charMap.get(ch))
        .filter((e): e is HanziEntry => Boolean(e));
      if (dayChars.length > 0) {
        return dayChars;
      }
    }
    return characters;
  }, [ribbonScope, currentDayMeta, characters]);

  // Auto-scroll active character pill into horizontal center of the ribbon
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !entry) return;
    const activeBtn = strip.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!activeBtn) return;
    const targetLeft =
      activeBtn.offsetLeft - strip.clientWidth / 2 + activeBtn.clientWidth / 2;
    const clampedLeft = Math.max(0, targetLeft);
    if (typeof strip.scrollTo === 'function') {
      strip.scrollTo({ left: clampedLeft, behavior: 'smooth' });
    } else {
      strip.scrollLeft = clampedLeft;
    }
  }, [entry, ribbonScope]);

  if (pendingExpansionWave) {
    const waveErr = waveErrors[pendingExpansionWave];
    const isWaveLoading = waveLoading[pendingExpansionWave];
    return (
      <div
        className="ancient-card rounded-2xl p-6 text-center sm:p-8"
        data-testid={`expansion-studio-pending-${selectedChar}`}
      >
        {waveErr && !isWaveLoading ? (
          <div role="alert" className="space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-[#B91C1C]">
              Không thể tải Thẻ chữ {selectedChar} (Chặng {pendingExpansionWave})
            </p>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-[#524A42] sm:text-sm">
              {waveErr}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {onEnsureWaveLoaded && (
                <button
                  type="button"
                  onClick={() => onEnsureWaveLoaded(pendingExpansionWave)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B] sm:text-sm"
                >
                  Thử tải lại Chặng {pendingExpansionWave}
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectChar(characters[0]?.char ?? '日')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-4 py-2 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9] sm:text-sm"
              >
                Về 200 chữ nền tảng
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 py-4">
            <Loader2 className="h-6 w-6 animate-spin text-[#B91C1C]" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#1C1917]">
              Đang mở Thẻ chữ <span className="font-hanzi text-lg">{selectedChar}</span> (Chặng{' '}
              {pendingExpansionWave})...
            </p>
          </div>
        )}
      </div>
    );
  }

  if (boostMatch || expansionMatch) {
    const ext = expansionMatch ?? boostMatch!;
    const extWave = expansionMatch ? expansionMatch.wave : 2;
    const extTone = TONE_META[ext.tone];
    const extNotice = speechNotice?.char === ext.char ? speechNotice.text : '';
    const sameTopicPool = expansionMatch
      ? expansionVocab.filter((e) => e.topic_id === expansionMatch.topic_id)
      : boostVocab.filter((b) => b.topic_id === boostMatch!.topic_id);
    const curExtIdx = Math.max(
      0,
      sameTopicPool.findIndex((x) => x.char === ext.char),
    );

    return (
      <div className="space-y-4" data-testid={`expansion-studio-${ext.char}`}>
        {/* Compact Expansion Top Strip */}
        <div className="ancient-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-[#0F766E]/35 bg-[#E6F4F1] px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
              Chặng {extWave} · HSK {ext.hsk_level}
            </span>
            <button
              type="button"
              onClick={() => onSelectChar(characters[0]?.char ?? '日')}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
            >
              Về 200 chữ nền tảng
            </button>
          </div>

          {sameTopicPool.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Chữ trước trong chủ đề"
                onClick={() =>
                  onSelectChar(
                    sameTopicPool[(curExtIdx - 1 + sameTopicPool.length) % sameTopicPool.length]
                      .char,
                  )
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs font-semibold text-[#766B60]">
                {curExtIdx + 1}/{sameTopicPool.length}
              </span>
              <button
                type="button"
                aria-label="Chữ tiếp trong chủ đề"
                onClick={() =>
                  onSelectChar(sameTopicPool[(curExtIdx + 1) % sameTopicPool.length].char)
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
          {/* Layer 1 Specimen Card */}
          <section className="ancient-card min-w-0 rounded-2xl p-3.5 sm:p-5 lg:sticky lg:top-20">
            <div className="flex items-start gap-4">
              <div className="hanzi-grid-bg flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-[#C8AE86] font-hanzi text-6xl font-medium text-[#1C1917] sm:h-28 sm:w-28 sm:text-7xl">
                {ext.char}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-2xl font-bold ${extTone.textColorClass}`}>
                    {ext.pinyin}
                  </span>
                  <button
                    type="button"
                    aria-label={`Nghe phát âm chữ ${ext.char}`}
                    onClick={() => {
                      const res = speakMandarin(ext.char, 1, () => setSpeechNotice(null));
                      setSpeechNotice({ char: ext.char, text: res.messageVi });
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FAF6EE] text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span
                  className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${extTone.bgColorClass} ${extTone.borderColorClass} ${extTone.textColorClass}`}
                >
                  {extTone.shortLabelVi} · {extTone.labelVi.split('·')[1]?.trim()}
                </span>
                {ext.traditional !== ext.char && (
                  <p className="mt-1.5 text-xs text-[#524A42]">
                    Phồn thể: <span className="font-hanzi text-base text-[#1C1917]">{ext.traditional}</span>
                  </p>
                )}
                <p className="mt-1.5 text-sm font-semibold text-[#1C1917]">
                  Hán-Việt: <span className="text-[#B91C1C]">{ext.han_viet}</span>
                </p>
              </div>
            </div>

            {extNotice && (
              <p
                role="status"
                className="mt-3 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs text-[#524A42]"
              >
                {extNotice}
              </p>
            )}

            <div className="mt-4 border-t border-[#EFE5D5] pt-3.5">
              <p className="text-base font-bold leading-snug text-[#1C1917]">{ext.meaning_vi}</p>
              <p className="mt-2 text-sm leading-relaxed text-[#524A42]">{ext.tip_vi}</p>
            </div>

            {ext.readings && ext.readings.length > 1 && (
              <PolyphoneReadingsBox
                char={ext.char}
                readings={ext.readings}
                onSpeak={(word, pyNum) => {
                  const res = speakMandarin(word, 0.95, () => setSpeechNotice(null), pyNum);
                  setSpeechNotice({ char: ext.char, text: res.messageVi });
                }}
              />
            )}

            {(ext.etymology || ext.etymology_compact) && (
              <div className="mt-3.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
                    Tóm tắt cấu tạo &amp; từ nguyên
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ext.etymology?.luc_thu_label_vi && (
                      <span className="rounded-full border border-[#DFD2BC] bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-semibold text-[#524A42]">
                        {ext.etymology.luc_thu_label_vi}
                      </span>
                    )}
                    {ext.etymology?.verification_status && (
                      <span
                        data-testid="expansion-etymology-status"
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          ext.etymology.verification_status === 'cross_checked' ||
                          ext.etymology.verification_status === 'verified'
                            ? 'border-[#1D4ED8]/25 bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'border-[#B45309]/30 bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {ext.etymology.verification_status === 'cross_checked'
                          ? 'Đã đối chiếu nguồn mở'
                          : ext.etymology.verification_status === 'verified'
                            ? 'Đã đối chiếu học thuật'
                            : 'Gợi ý cấu tạo tự động · Đang chờ đối chiếu'}
                      </span>
                    )}
                  </div>
                </div>
                {ext.etymology?.original_meaning_vi ? (
                  <>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#1C1917]">
                      <strong>Nghĩa gốc:</strong> {ext.etymology.original_meaning_vi}
                    </p>
                    {ext.etymology.meaning_evolution_vi && (
                      <p className="mt-1 text-xs leading-relaxed text-[#524A42]">
                        {ext.etymology.meaning_evolution_vi}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-1.5 text-xs leading-relaxed text-[#524A42]">
                    {ext.etymology_compact}
                  </p>
                )}
              </div>
            )}

            {(expansionMatch || ext.ids || ext.semantic_part || ext.phonetic_part) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ext.radical && (
                  <span className="rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#524A42]">
                    Bộ thủ:{' '}
                    <strong className="font-hanzi text-sm text-[#1C1917]">{ext.radical}</strong>
                  </span>
                )}
                {ext.ids && (
                  <span className="rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 font-formula text-xs text-[#524A42]">
                    IDS: {ext.ids}
                  </span>
                )}
                {ext.semantic_part && (
                  <span className="rounded-lg border border-[#0F766E]/30 bg-[#E6F4F1] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                    Nghĩa phù: <strong className="font-hanzi text-sm">{ext.semantic_part}</strong>
                  </span>
                )}
                {ext.phonetic_part && (
                  <span className="rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] px-2.5 py-1 text-xs font-semibold text-[#B45309]">
                    Thanh phù: <strong className="font-hanzi text-sm">{ext.phonetic_part}</strong>
                  </span>
                )}
                <span className="rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#766B60]">
                  {ext.stroke_count} nét
                </span>
              </div>
            )}

            <ExpansionStrokeColorBox
              char={ext.char}
              semanticPart={ext.semantic_part}
              phoneticPart={ext.phonetic_part}
            />

            {(extWave === 2 || extWave === 3) && (
              <ExpansionAncientStagesStrip
                char={ext.char}
                traditional={ext.traditional}
                wave={extWave}
              />
            )}

            <div className="mt-4 border-t border-[#EFE5D5] pt-3.5">
              <p className="text-xs font-bold text-[#1C1917]">
                Chấm mức độ nhớ (Lịch ôn SM-2):
              </p>
              <p className="mt-0.5 text-[11px] text-[#766B60]">
                {progressItem?.intervalDays
                  ? `Đang hẹn ôn sau ${progressItem.intervalDays} ngày (${REVIEW_RATING_LABELS_VI[progressItem.lastRating ?? 'good']}).`
                  : 'Chọn mức độ để tự động lên lịch ôn ngắt quãng cho chữ này.'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {SM2_RATING_BUTTONS.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      onRecordReviewRating?.(ext.char, btn.id);
                      if (sameTopicPool.length > 1) {
                        onSelectChar(sameTopicPool[(curExtIdx + 1) % sameTopicPool.length].char);
                      }
                    }}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-90 ${btn.cls}`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleMastered(ext.char)}
              className={`mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                progressItem?.mastered
                  ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{progressItem?.mastered ? 'Đã nắm vững chữ này' : 'Đánh dấu đã nắm vững'}</span>
            </button>
          </section>

          {/* Right Column: Interactive Writing Pad, Wide Phonetic Family Card, Compounds & Example */}
          <div className="min-w-0 space-y-4" data-testid={`expansion-studio-right-${ext.char}`}>
            <QuickCharWriterCard
              char={ext.char}
              sentenceChars={[ext.char]}
              boostEntry={boostMatch ?? undefined}
              expansionEntry={expansionMatch ?? undefined}
              progressItem={progressItem}
              onWritingComplete={onWritingComplete}
              onToggleMastered={onToggleMastered}
            />

            <StudioPhoneticFamilyCard
              char={ext.char}
              phoneticManifest={phoneticManifest}
              onSelectChar={onSelectChar}
              onEnsureWaveLoaded={onEnsureWaveLoaded}
            />

            {(ext.compounds.length > 0 || (ext.example && ext.example.zh)) && (
              <section className="ancient-card min-w-0 space-y-4 rounded-2xl p-4 sm:p-5">
                {ext.compounds.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                      Từ ghép thông dụng
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {ext.compounds.map((cw) => (
                        <div
                          key={cw.word}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-hanzi text-base font-medium text-[#1C1917]">
                              {cw.word}{' '}
                              <span className="font-formula text-xs font-semibold text-[#0F766E]">
                                {cw.pinyin}
                              </span>
                            </p>
                            <p className="text-xs text-[#524A42]">{cw.meaning_vi}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Nghe từ ghép ${cw.word}`}
                            onClick={() => {
                              const res = speakMandarin(cw.word, 0.95, () => setSpeechNotice(null));
                              setSpeechNotice({ char: ext.char, text: res.messageVi });
                            }}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {ext.example && ext.example.zh && (
                  <div className="rounded-xl border border-[#EFE5D5] bg-[#FAF6EE]/80 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
                          Câu ví dụ ngữ cảnh
                        </p>
                        <p className="mt-1 font-hanzi text-base font-medium text-[#1C1917]">
                          {ext.example.zh}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[#0F766E]">
                          {ext.example.pinyin}
                        </p>
                        <p className="mt-0.5 text-xs text-[#524A42]">{ext.example.meaning_vi}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Nghe câu ví dụ ${ext.example.zh}`}
                        onClick={() => {
                          const res = speakMandarin(ext.example!.zh, 0.9, () =>
                            setSpeechNotice(null),
                          );
                          setSpeechNotice({ char: ext.char, text: res.messageVi });
                        }}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="ancient-card rounded-2xl p-6 text-center text-sm text-[#524A42]">
        Chưa có dữ liệu chữ Hán để hiển thị.
      </div>
    );
  }

  const tone = TONE_META[entry.pronunciation.tone];
  const availableCharSet = new Set(characters.map((c) => c.char));
  const activeSpeechNotice = speechNotice?.char === entry.char ? speechNotice.text : '';

  const activeRibbonIndex = Math.max(
    0,
    ribbonCharacters.findIndex((c) => c.char === entry.char),
  );

  const handlePrevChar = () => {
    const prevIdx = (activeRibbonIndex - 1 + ribbonCharacters.length) % ribbonCharacters.length;
    onSelectChar(ribbonCharacters[prevIdx].char);
  };

  const handleNextChar = () => {
    const nextIdx = (activeRibbonIndex + 1) % ribbonCharacters.length;
    onSelectChar(ribbonCharacters[nextIdx].char);
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Compact Day Context & Character Switcher Ribbon */}
      <div className="ancient-card space-y-2.5 rounded-2xl p-3 sm:p-3.5">
        {curriculumDays.length > 0 && currentDayMeta && (
          <div className="flex flex-col gap-2 border-b border-[#EFE5D5] pb-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C] tabular-nums">
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Ngày {currentDayMeta.day}/30</span>
              </span>
              <select
                aria-label="Chuyển nhanh ngày học"
                value={currentDayMeta.day}
                onChange={(e) => {
                  const targetDay = Number.parseInt(e.target.value, 10);
                  const found = curriculumDays.find((d) => d.day === targetDay);
                  if (found && found.chars[0]) {
                    onSelectChar(found.chars[0]);
                  }
                }}
                className="min-h-[34px] min-w-0 flex-1 truncate rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-1 text-xs font-semibold text-[#1C1917] focus:border-[#B91C1C] focus:outline-none sm:max-w-xs"
              >
                {curriculumDays.map((d) => (
                  <option key={d.day} value={d.day}>
                    Ngày {d.day}: {d.title_vi}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid w-full grid-cols-2 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] p-0.5 text-[11px] font-semibold sm:inline-flex sm:w-auto sm:shrink-0">
              <button
                type="button"
                onClick={() => setRibbonScope('day')}
                aria-pressed={ribbonScope === 'day'}
                className={`min-h-[36px] rounded-md px-3 py-1.5 transition-colors ${
                  ribbonScope === 'day'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                Ngày {currentDayMeta.day} ({currentDayMeta.chars.length} chữ)
              </button>
              <button
                type="button"
                onClick={() => setRibbonScope('all')}
                aria-pressed={ribbonScope === 'all'}
                className={`min-h-[36px] rounded-md px-3 py-1.5 transition-colors ${
                  ribbonScope === 'all'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                Tất cả ({characters.length})
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevChar}
            aria-label="Chữ trước"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] transition-colors hover:bg-[#F3EAD9] hover:text-[#1C1917]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div
            ref={stripRef}
            aria-label="Chọn chữ trong bài học"
            className="no-scrollbar relative flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
          >
            {ribbonCharacters.map((item) => {
              const isSelected = item.char === entry.char;
              return (
                <button
                  key={item.char}
                  type="button"
                  onClick={() => onSelectChar(item.char)}
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-semibold leading-none transition-all ${
                    isSelected
                      ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-xs'
                      : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:border-[#C8AE86] hover:bg-[#F3EAD9]'
                  }`}
                >
                  <span className="font-hanzi text-lg leading-none">{item.char}</span>
                  <span
                    className={`text-xs ${
                      isSelected ? 'text-[#FAF6EE]/90' : 'text-[#524A42]'
                    }`}
                  >
                    {item.pronunciation.pinyin}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNextChar}
            aria-label="Chữ tiếp theo"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] transition-colors hover:bg-[#F3EAD9] hover:text-[#1C1917]"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main 2-column Studio layout (Desktop 1024-1280px) / Stack (Mobile 375px) */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[312px_minmax(0,1fr)] lg:items-start xl:grid-cols-[344px_minmax(0,1fr)]">
        {/* LAYER 1 — Nhìn là hiểu (Always visible above the fold; sticky on desktop) */}
        <section
          aria-label="Thông tin cốt lõi Lớp 1"
          className="ancient-card relative min-w-0 overflow-hidden rounded-2xl p-3.5 sm:p-6 lg:sticky lg:top-20"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#B91C1C]/80 via-[#C8AE86] to-[#B91C1C]/30"
          />

          <div className="flex items-start gap-4">
            {/* Classical specimen box */}
            <div className="hanzi-grid-bg relative flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-[#C8AE86] font-hanzi text-6xl font-medium text-[#1C1917] shadow-2xs sm:text-7xl">
              {entry.char}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1 h-2 w-2 border-t border-l border-[#B91C1C]/45"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-1 bottom-1 h-2 w-2 border-r border-b border-[#B91C1C]/45"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-2xl font-bold leading-tight ${tone.textColorClass}`}>
                  {entry.pronunciation.pinyin}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const res = speakMandarin(entry.char, 1, () => setSpeechNotice(null));
                    setSpeechNotice({ char: entry.char, text: res.messageVi });
                  }}
                  aria-label={`Nghe phát âm chữ ${entry.char}`}
                  title={`Nghe tiếng Trung: ${entry.char}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FAF6EE] text-[#1C1917] transition-colors hover:bg-[#F3EAD9]"
                >
                  <Volume2 className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                </button>
                {activeSpeechNotice && (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setSpeechNotice(null);
                    }}
                    aria-label="Dừng âm thanh"
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 text-[11px] font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Dừng</span>
                  </button>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-snug ${tone.bgColorClass} ${tone.borderColorClass} ${tone.textColorClass}`}
                >
                  {tone.shortLabelVi} · {tone.labelVi.split('·')[1]?.trim()}
                </span>

                {entry.traditional !== entry.char && (
                  <span className="inline-flex items-center rounded-full border border-[#C8AE86]/70 bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-semibold text-[#524A42]">
                    Phồn thể:{' '}
                    <span className="ml-1 font-hanzi text-sm text-[#1C1917]">
                      {entry.traditional}
                    </span>
                  </span>
                )}
              </div>

              <p className="mt-2 text-sm font-semibold leading-snug text-[#1C1917]">
                Hán-Việt:{' '}
                <span className="text-[#B91C1C]">{entry.pronunciation.han_viet}</span>
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[#766B60]">
                {entry.pronunciation.han_viet_example_vi}
              </p>
            </div>
          </div>

          {activeSpeechNotice && (
            <p
              className="mt-3 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-medium leading-relaxed text-[#524A42]"
              role="status"
            >
              {activeSpeechNotice}
            </p>
          )}

          <div className="mt-4 border-t border-[#EFE5D5] pt-4">
            <p className="text-base font-bold leading-snug text-[#1C1917]">
              {entry.meaning_vi_short}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#524A42]">
              {entry.etymology.story_vi}
            </p>
          </div>

          {entry.readings && entry.readings.length > 1 && (
            <PolyphoneReadingsBox
              char={entry.char}
              readings={entry.readings}
              onSpeak={(word, pyNum) => {
                const res = speakMandarin(word, 0.95, () => setSpeechNotice(null), pyNum);
                setSpeechNotice({ char: entry.char, text: res.messageVi });
              }}
            />
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex max-w-full items-center rounded-lg border border-[#DFD2BC]/70 bg-[#F3EAD9]/80 px-2.5 py-1 text-xs font-semibold leading-snug text-[#524A42]">
              {entry.etymology.luc_thu_label_vi}
            </span>
            <span className="inline-flex items-center whitespace-nowrap rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold leading-snug text-[#766B60]">
              HSK {entry.hsk_level} · {entry.writing.stroke_count} nét
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('writing')}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2.5 text-sm font-semibold leading-snug text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#991B1B]"
            >
              <PenTool className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tập viết chữ {entry.char} ngay</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleMastered(entry.char)}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold leading-snug transition-colors ${
                progressItem?.mastered
                  ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {progressItem?.mastered ? 'Đã nắm vững chữ này' : 'Đánh dấu đã nắm vững'}
              </span>
            </button>
          </div>
        </section>

        {/* LAYER 2 — 4-Pillar Interactive Studio + LAYER 3 Collapsed Academic Drawer */}
        <section className="min-w-0 space-y-4">
          <div className="ancient-card rounded-2xl p-3.5 sm:p-6">
            <div
              role="tablist"
              aria-label="4 trụ cột học chữ Hán"
              className="grid grid-cols-2 gap-1 rounded-xl border border-[#DFD2BC]/75 bg-[#F3EAD9]/85 p-1 sm:grid-cols-[1.35fr_1fr_1fr_1fr] sm:gap-1.5 sm:p-1.5"
            >
              {PILLAR_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`studio-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls={`studio-panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex min-h-[42px] min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition-all sm:min-h-[44px] sm:gap-1.5 sm:px-2.5 sm:text-xs xl:px-3 xl:text-[13px] ${
                      isActive
                        ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-xs ring-1 ring-[#C8AE86]/70'
                        : 'text-[#524A42] hover:bg-[#FFFDF9]/50 hover:text-[#1C1917]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 xl:h-4 xl:w-4" aria-hidden="true" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              id={`studio-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`studio-tab-${activeTab}`}
              className="mt-5 min-w-0"
            >
              {activeTab === 'etymology' && (
                <EtymologyTimeline key={entry.char} entry={entry} />
              )}
              {activeTab === 'composition' && (
                <ComponentCompositionPanel
                  key={entry.char}
                  entry={entry}
                  availableChars={availableCharSet}
                  allCharacters={characters}
                  components={components}
                  phoneticManifest={phoneticManifest}
                  onSelectChar={onSelectChar}
                  onEnsureWaveLoaded={onEnsureWaveLoaded}
                  onTryComposeComponent={onTryComposeComponent}
                />
              )}
              {activeTab === 'phonetics' && (
                <PhoneticsPanel key={entry.char} entry={entry} allCharacters={characters} />
              )}
              {activeTab === 'writing' && (
                <HanziWritingPad
                  key={entry.char}
                  entry={entry}
                  allCharacters={characters}
                  components={components}
                  writingCompleted={Boolean(progressItem?.writingCompleted)}
                  onWritingComplete={onWritingComplete}
                  onSelectChar={onSelectChar}
                />
              )}
            </div>

            {/* Guided Step Footer — smooth 4-pillar progression + SM-2 rating */}
            <div className="mt-5 flex flex-col gap-2.5 border-t border-[#EFE5D5] pt-4 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
              {activeTab === 'etymology' && (
                <>
                  <span className="text-xs font-medium text-[#766B60]">
                    Bước 1/4 · Đã hiểu gốc chữ và câu chuyện
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('composition')}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#E6F4F1] px-4 py-1.5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#D1ECE6] sm:min-h-[40px] sm:w-auto"
                  >
                    <span>Tiếp: Bước 2 · Tách bộ kiện</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </>
              )}

              {activeTab === 'composition' && (
                <>
                  <span className="text-xs font-medium text-[#766B60]">
                    Bước 2/4 · Đã nắm cấu tạo Nghĩa phù &amp; Thanh phù
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('phonetics')}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#C2410C]/40 bg-[#FFF1E6] px-4 py-1.5 text-xs font-bold text-[#C2410C] transition-colors hover:bg-[#FFE4CC] sm:min-h-[40px] sm:w-auto"
                  >
                    <span>Tiếp: Bước 3 · Phát âm &amp; Đoán âm</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </>
              )}

              {activeTab === 'phonetics' && (
                <>
                  <span className="text-xs font-medium text-[#766B60]">
                    Bước 3/4 · Đã nghe thanh điệu &amp; cầu nối Hán-Việt
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('writing')}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-1.5 text-xs font-bold text-[#FFFFFF] transition-colors hover:bg-[#991B1B] sm:min-h-[40px] sm:w-auto"
                  >
                    <span>Tiếp: Bước 4 · Tập viết chuẩn nét</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </>
              )}

              {activeTab === 'writing' && (
                <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1C1917]">
                      Chấm mức độ nhớ hôm nay (Lịch ôn SM-2):
                    </p>
                    <p className="text-[11px] text-[#766B60]">
                      {progressItem?.intervalDays
                        ? `Đang hẹn ôn sau ${progressItem.intervalDays} ngày (${REVIEW_RATING_LABELS_VI[progressItem.lastRating ?? 'good']}).`
                        : 'Chọn mức độ sau khi viết để tự động lên lịch ôn ngắt quãng.'}
                    </p>
                  </div>
                  <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                    {SM2_RATING_BUTTONS.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => {
                          onRecordReviewRating?.(entry.char, btn.id);
                          setActiveTab('etymology');
                          handleNextChar();
                        }}
                        className={`min-h-[38px] rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-90 sm:min-h-[36px] ${btn.cls}`}
                      >
                        {btn.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('etymology');
                        handleNextChar();
                      }}
                      className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9] sm:col-span-1 sm:min-h-[36px]"
                    >
                      <span>Chữ tiếp</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* LAYER 3 — Collapsed Academic Deep-Dive (Rule 01) */}
          <details
            key={entry.char}
            className="ancient-card-soft group rounded-2xl px-3.5 py-3.5 sm:px-5 sm:py-4"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold leading-snug text-[#524A42]">
              <span>Xem sâu hơn (Học thuật · Đối chiếu nguồn · Chữ dễ nhầm)</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-4 grid gap-4 border-t border-[#DFD2BC] pt-4 text-xs leading-relaxed text-[#524A42] sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <p className="font-semibold text-[#1C1917]">Trạng thái kiểm chứng từ nguyên</p>
                <p>
                  Trạng thái:{' '}
                  <span className="font-formula inline-block rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#0F766E]">
                    {entry.etymology.verification_status}
                  </span>
                </p>
                <p className="break-words">
                  Nguồn đối chiếu:{' '}
                  <span className="font-formula">{entry.etymology.sources.join(', ')}</span>
                </p>
                <p>
                  Phồn thể:{' '}
                  <span className="font-hanzi text-base text-[#1C1917]">{entry.traditional}</span> ·
                  IDS: <span className="font-formula">{entry.structure.ids}</span>
                </p>
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-[#1C1917]">Chữ hình gần dễ nhầm</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {entry.structure.confusable_chars.map((conf) =>
                    availableCharSet.has(conf) ? (
                      <button
                        key={conf}
                        type="button"
                        onClick={() => onSelectChar(conf)}
                        className="rounded-lg border border-[#B91C1C]/35 bg-[#FFFDF9] px-2.5 py-1 font-hanzi text-base text-[#1C1917] transition-colors hover:border-[#B91C1C] hover:bg-[#FFF8F6]"
                        title={`Mở chữ ${conf} để so sánh`}
                      >
                        {conf}
                      </button>
                    ) : (
                      <span
                        key={conf}
                        className="rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-1 font-hanzi text-base text-[#1C1917]"
                      >
                        {conf}
                      </span>
                    ),
                  )}
                </div>
              </div>
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}

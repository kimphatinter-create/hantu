import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Gauge,
  MessageSquareText,
  PenTool,
  RotateCcw,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { speakMandarin, speakMandarinSequence, stopSpeech } from '../lib/tones';
import type {
  BoostDatasetBundle,
  BoostVocabEntry,
  ExpansionDatasetBundle,
  ExpansionVocabEntry,
  FormulaSlot,
  FormulaSlotOption,
  HanziEntry,
  SentenceFormula,
  SrsProgressMap,
} from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';
import { QuickCharWriterCard } from './QuickCharWriterCard';

interface BoostSentenceLabViewProps {
  coreCharacters: HanziEntry[];
  boost: BoostDatasetBundle;
  expansion?: ExpansionDatasetBundle;
  progress: SrsProgressMap;
  onOpenStudio: (char: string) => void;
  onToggleMastered: (char: string) => void;
  onWritingComplete: (char: string) => void;
}

type BoostSubTab = 'builder' | 'drills' | 'scenarios';

const BOOST_SUB_TABS: { id: BoostSubTab; label: string; shortLabel: string }[] = [
  { id: 'builder', label: '1. Xưởng Ghép Câu', shortLabel: '1. Ghép câu' },
  { id: 'drills', label: '2. Luyện Ghép Câu', shortLabel: '2. Luyện ghép' },
  { id: 'scenarios', label: '3. Tình Huống & 5 Quy Tắc', shortLabel: '3. Tình huống' },
];

const SLOT_BADGE_COLORS: Record<FormulaSlot['color'], string> = {
  red: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
  amber: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  teal: 'border-[#99F6E4] bg-[#E6F4F1] text-[#0F766E]',
  slate: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
  ink: 'border-[#D6C8B2] bg-[#F3EAD9] text-[#1C1917]',
};

const SLOT_ACTIVE_COLORS: Record<FormulaSlot['color'], string> = {
  red: 'bg-[#B91C1C] text-[#FFFFFF] ring-1 ring-[#991B1B]',
  amber: 'bg-[#B45309] text-[#FFFFFF] ring-1 ring-[#92400E]',
  teal: 'bg-[#0F766E] text-[#FFFFFF] ring-1 ring-[#115E59]',
  slate: 'bg-[#334155] text-[#FFFFFF] ring-1 ring-[#1E293B]',
  ink: 'bg-[#1C1917] text-[#FFFFFF] ring-1 ring-[#000000]',
};

interface ShortReadingPassage {
  id: string;
  stageLabel: string;
  titleVi: string;
  sentences: { zh: string; pinyin: string; vi: string }[];
  grammarNoteVi: string;
}

const SHORT_READING_PASSAGES: ShortReadingPassage[] = [
  {
    id: 'read_stage1_morning',
    stageLabel: 'Chặng 1 · Sơ cấp',
    titleVi: 'Buổi sáng ở quán trà',
    sentences: [
      {
        zh: '今天早上天气很好。',
        pinyin: 'Jīntiān zǎoshang tiānqì hěn hǎo.',
        vi: 'Sáng hôm nay thời tiết rất đẹp.',
      },
      {
        zh: '我和朋友去喝茶，吃早饭。',
        pinyin: 'Wǒ hé péngyou qù hē chá, chī zǎofàn.',
        vi: 'Tôi và bạn đi uống trà, ăn sáng.',
      },
      {
        zh: '这里的人很多，茶非常好喝。',
        pinyin: 'Zhèlǐ de rén hěn duō, chá fēicháng hǎohē.',
        vi: 'Người ở đây rất đông, trà cực kỳ ngon.',
      },
    ],
    grammarNoteVi: 'Chú ý định ngữ đứng trước danh từ: 这里的人 (người ở đây), không nói 人这里.',
  },
  {
    id: 'read_stage2_subway',
    stageLabel: 'Chặng 2 · Đời sống',
    titleVi: 'Đi tàu điện ngầm vào trung tâm',
    sentences: [
      {
        zh: '从我家到公司坐地铁只要二十分钟。',
        pinyin: 'Cóng wǒ jiā dào gōngsī zuò dìtiě zhǐ yào èrshí fēnzhōng.',
        vi: 'Từ nhà tôi đến công ty đi tàu điện ngầm chỉ mất 20 phút.',
      },
      {
        zh: '如果下雨，路上会有点儿堵车。',
        pinyin: 'Rúguǒ xiàyǔ, lùshang huì yǒudiǎnr dǔchē.',
        vi: 'Nếu trời mưa, trên đường sẽ hơi tắc xe.',
      },
      {
        zh: '所以我每天早上八点准时出门。',
        pinyin: 'Suǒyǐ wǒ měitiān zǎoshang bā diǎn zhǔnshí chūmén.',
        vi: 'Vì vậy mỗi sáng 8 giờ tôi đều ra khỏi nhà đúng giờ.',
      },
    ],
    grammarNoteVi: 'Cấu trúc 从 A 到 B (từ A đến B) và 如果…就 / 所以… (nếu… vì vậy…).',
  },
  {
    id: 'read_stage3_meeting',
    stageLabel: 'Chặng 3 · Công sở',
    titleVi: 'Chuẩn bị cuộc họp chiều',
    sentences: [
      {
        zh: '下午三点我们有一个项目讨论会。',
        pinyin: 'Xiàwǔ sān diǎn wǒmen yǒu yí gè xiàngmù tǎolùnhuì.',
        vi: '3 giờ chiều nay chúng ta có một buổi họp thảo luận dự án.',
      },
      {
        zh: '请大家提前把报告发到工作群里。',
        pinyin: 'Qǐng dàjiā tíqián bǎ bàogào fā dào gōngzuò qún lǐ.',
        vi: 'Mọi người vui lòng gửi báo cáo vào nhóm công việc trước nhé.',
      },
      {
        zh: '如果计划有变化，我们马上通知客户。',
        pinyin: 'Rúguǒ jìhuà yǒu biànhuà, wǒmen mǎshàng tōngzhī kèhù.',
        vi: 'Nếu kế hoạch có thay đổi, chúng ta lập tức thông báo cho khách hàng.',
      },
    ],
    grammarNoteVi: 'Câu chữ 把 (把报告发到…): đưa tân ngữ lên trước động từ để nhấn mạnh kết quả xử lý.',
  },
  {
    id: 'read_stage4_news',
    stageLabel: 'Chặng 4 · Thành thạo',
    titleVi: 'Tin ngắn công nghệ & tiêu dùng',
    sentences: [
      {
        zh: '近年来，越来越多年轻人喜欢用手机支付。',
        pinyin: 'Jìnnián lái, yuèláiyuè duō niánqīngrén xǐhuan yòng shǒujī zhīfù.',
        vi: 'Những năm gần đây, ngày càng nhiều người trẻ thích thanh toán bằng điện thoại.',
      },
      {
        zh: '这种方式不仅方便，而且大大节省了时间。',
        pinyin: 'Zhè zhǒng fāngshì bùjǐn fāngbiàn, érqiě dàdà jiéshěng le shíjiān.',
        vi: 'Cách này không chỉ tiện lợi mà còn tiết kiệm rất nhiều thời gian.',
      },
    ],
    grammarNoteVi: 'Cặp liên từ trang trọng 不仅…而且… (không chỉ… mà còn…) rất hay gặp trong báo chí & văn bản.',
  },
];

type FormulaCategoryFilter = 'all' | NonNullable<SentenceFormula['category']>;

const FORMULA_CATEGORY_FILTERS: { id: FormulaCategoryFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'basic', label: 'Cơ bản' },
  { id: 'neg_question', label: 'Phủ định & Hỏi' },
  { id: 'tense', label: 'Thì & Thời gian' },
  { id: 'advanced', label: 'Nâng cao' },
];

const NEG_QUESTION_FORMULA_IDS = new Set([
  'formula_bu_vs_mei',
  'formula_yesno_zhengfan',
  'formula_wh_question',
  'formula_choice_haishi',
]);

const TENSE_FORMULA_IDS = new Set([
  'formula_present_ongoing',
  'formula_le_change',
  'formula_future_intent',
]);

function getFormulaCategory(f: SentenceFormula): NonNullable<SentenceFormula['category']> {
  if (
    f.category === 'basic' ||
    f.category === 'neg_question' ||
    f.category === 'tense' ||
    f.category === 'advanced'
  ) {
    return f.category;
  }
  if (NEG_QUESTION_FORMULA_IDS.has(f.id)) return 'neg_question';
  if (TENSE_FORMULA_IDS.has(f.id)) return 'tense';
  return (f.wave ?? 2) >= 3 ? 'advanced' : 'basic';
}

function assembleVietnameseMeaning(
  chosen: { slotIdx: number; opt: FormulaSlotOption | null }[],
  vietnameseOrder?: number[],
): string {
  const orderedIndices: number[] = [];
  if (Array.isArray(vietnameseOrder) && vietnameseOrder.length > 0) {
    for (const idx of vietnameseOrder) {
      if (idx >= 0 && idx < chosen.length && !orderedIndices.includes(idx)) {
        orderedIndices.push(idx);
      }
    }
  }
  for (let i = 0; i < chosen.length; i += 1) {
    if (!orderedIndices.includes(i)) orderedIndices.push(i);
  }
  const parts = orderedIndices
    .map((idx) => chosen[idx]?.opt?.gloss_vi?.trim() ?? '')
    .filter(Boolean);
  if (parts.length === 0) return '';
  const joined = parts
    .map((part, idx) => (idx === 0 ? part : part.charAt(0).toLowerCase() + part.slice(1)))
    .join(' ')
    .replace(/\s+([,.;:!?])/g, '$1');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

function extractUniqueCjkChars(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    if (ch >= '\u4e00' && ch <= '\u9fff' && !seen.has(ch)) {
      seen.add(ch);
      out.push(ch);
    }
  }
  return out;
}

export function BoostSentenceLabView({
  coreCharacters,
  boost,
  expansion,
  progress,
  onOpenStudio,
  onToggleMastered,
  onWritingComplete,
}: BoostSentenceLabViewProps) {
  const [subTab, setSubTab] = useState<BoostSubTab>('builder');
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [formulaPickerOpen, setFormulaPickerOpen] = useState<boolean>(false);
  const [formulaCategoryFilter, setFormulaCategoryFilter] =
    useState<FormulaCategoryFilter>('all');

  // Formula Builder state (merges 12 base/tense/negation/question formulas + 4 Wave 3-4 advanced = 16)
  const allFormulas = useMemo(
    () => [
      ...(boost.sentenceBuilder?.formulas ?? []),
      ...(expansion?.practice?.formulas ?? []),
    ],
    [boost.sentenceBuilder, expansion?.practice],
  );
  const formulaCategoryCounts = useMemo(() => {
    const counts: Record<FormulaCategoryFilter, number> = {
      all: allFormulas.length,
      basic: 0,
      neg_question: 0,
      tense: 0,
      advanced: 0,
    };
    for (const f of allFormulas) {
      counts[getFormulaCategory(f)] += 1;
    }
    return counts;
  }, [allFormulas]);

  const formulas = useMemo(() => {
    if (formulaCategoryFilter === 'all') return allFormulas;
    return allFormulas.filter((f) => getFormulaCategory(f) === formulaCategoryFilter);
  }, [allFormulas, formulaCategoryFilter]);

  const [activeFormulaId, setActiveFormulaId] = useState<string>(
    () => allFormulas[0]?.id ?? 'formula_affirmative_basics',
  );
  const [slotSelections, setSlotSelections] = useState<Record<string, number>>({});

  // Inline Quick Writer state (shared across builder, drills, scenarios, and vocab bank)
  const writerAnchorRef = useRef<HTMLDivElement | null>(null);
  const [writerTarget, setWriterTarget] = useState<{
    char: string;
    sentenceChars: string[];
  } | null>(null);

  useEffect(() => {
    if (writerTarget && typeof writerAnchorRef.current?.scrollIntoView === 'function') {
      writerAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [writerTarget]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  // Scramble Drill state (22 base + 8 advanced Wave 3-4 = 30 drills)
  const [drillWaveFilter, setDrillWaveFilter] = useState<'all' | 'base' | 'advanced'>('all');
  const allDrills = useMemo(
    () => [
      ...(boost.sentenceBuilder?.scramble_drills ?? []),
      ...(expansion?.practice?.scramble_drills ?? []),
    ],
    [boost.sentenceBuilder, expansion?.practice],
  );
  const drillWaveCounts = useMemo(
    () => ({
      all: allDrills.length,
      base: allDrills.filter((d) => !d.wave || d.wave <= 2).length,
      advanced: allDrills.filter((d) => (d.wave ?? 2) >= 3).length,
    }),
    [allDrills],
  );
  const drills = useMemo(() => {
    if (drillWaveFilter === 'base') return allDrills.filter((d) => !d.wave || d.wave <= 2);
    if (drillWaveFilter === 'advanced') return allDrills.filter((d) => (d.wave ?? 2) >= 3);
    return allDrills;
  }, [allDrills, drillWaveFilter]);

  const [drillIndex, setDrillIndex] = useState<number>(0);
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const [drillChecked, setDrillChecked] = useState<boolean>(false);
  const [solvedDrillIds, setSolvedDrillIds] = useState<Set<string>>(() => new Set());

  // Survival Scenarios filter (10 everyday + 6 Wave 3-4 workplace/independent = 16 scenarios)
  const scenarios = useMemo(
    () => [
      ...(boost.sentenceBuilder?.scenarios ?? []),
      ...(expansion?.practice?.scenarios ?? []),
    ],
    [boost.sentenceBuilder, expansion?.practice],
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string>('all');
  const [activeReadingId, setActiveReadingId] = useState<string>(SHORT_READING_PASSAGES[0].id);
  const [showReadingPinyin, setShowReadingPinyin] = useState<boolean>(true);
  const [showReadingVi, setShowReadingVi] = useState<boolean>(false);

  const coreByChar = useMemo(() => {
    const map = new Map<string, HanziEntry>();
    for (const c of coreCharacters) map.set(c.char, c);
    return map;
  }, [coreCharacters]);

  const boostByChar = useMemo(() => {
    const map = new Map<string, BoostVocabEntry>();
    for (const b of boost.vocab) map.set(b.char, b);
    return map;
  }, [boost.vocab]);

  const expansionByChar = useMemo(() => {
    const map = new Map<string, ExpansionVocabEntry>();
    for (const e of expansion?.wave3Vocab ?? []) map.set(e.char, e);
    for (const e of expansion?.wave4Vocab ?? []) map.set(e.char, e);
    return map;
  }, [expansion?.wave3Vocab, expansion?.wave4Vocab]);

  const activeFormula = useMemo(
    () => formulas.find((f) => f.id === activeFormulaId) ?? formulas[0] ?? null,
    [formulas, activeFormulaId],
  );

  const builtSentence = useMemo(() => {
    if (!activeFormula) return null;
    const chosen = activeFormula.slots.map((slot, slotIdx) => {
      const key = `${activeFormula.id}:${slot.id}`;
      const rawIdx = slotSelections[key];
      if (slot.optional_label_vi && rawIdx === -1) {
        return { slot, slotIdx, opt: null as FormulaSlotOption | null };
      }
      const idx = typeof rawIdx === 'number' && rawIdx >= 0 ? rawIdx : 0;
      const opt = slot.options[idx] ?? slot.options[0] ?? null;
      return { slot, slotIdx, opt };
    });
    const activeChosen = chosen.filter(
      (c): c is { slot: FormulaSlot; slotIdx: number; opt: FormulaSlotOption } => c.opt !== null,
    );
    const zh = activeChosen.map((c) => c.opt.zh).join('');
    const pinyin = activeChosen
      .map((c) => c.opt.pinyin)
      .join(' ')
      .replace(/\s+([,.;:!?])/g, '$1');
    const naturalVi = assembleVietnameseMeaning(chosen, activeFormula.vietnamese_order);
    const glosses = activeChosen.map((c) => ({
      label: c.slot.label_vi,
      color: c.slot.color,
      zh: c.opt.zh,
      gloss: c.opt.gloss_vi,
    }));
    const selectedNotes = activeChosen
      .filter((c) => Boolean(c.opt.usage_note_vi))
      .map((c) => ({
        slotLabel: c.slot.label_vi,
        color: c.slot.color,
        zh: c.opt.zh,
        note: c.opt.usage_note_vi!,
      }));
    const slotZhs = activeChosen.map((c) => c.opt.zh);
    const uniqueChars = extractUniqueCjkChars(zh);
    return { zh, pinyin, naturalVi, glosses, selectedNotes, slotZhs, uniqueChars };
  }, [activeFormula, slotSelections]);

  const activeDrill = drills[drillIndex % Math.max(1, drills.length)] ?? null;
  const assembledDrillZh = useMemo(() => {
    if (!activeDrill) return '';
    return pickedTokenIndices.map((idx) => activeDrill.shuffled[idx]).join('');
  }, [activeDrill, pickedTokenIndices]);
  const isDrillCorrect =
    drillChecked && activeDrill !== null && assembledDrillZh === activeDrill.target_zh;

  const filteredScenarios = useMemo(() => {
    if (activeScenarioId === 'all') return scenarios;
    return scenarios.filter((sc) => sc.id === activeScenarioId);
  }, [scenarios, activeScenarioId]);

  const roadmap = boost.sentenceBuilder?.roadmap ?? null;

  const openWriterForSentence = (zhText: string, initialChar?: string) => {
    const chars = extractUniqueCjkChars(zhText);
    if (chars.length === 0) return;
    const chosenChar = initialChar && chars.includes(initialChar) ? initialChar : chars[0];
    setWriterTarget({ char: chosenChar, sentenceChars: chars });
  };

  const handlePlayZh = (zh: string, rate = 1.0) => {
    const res = speakMandarin(zh, rate, () => setAudioNotice(''));
    setAudioNotice(res.messageVi);
  };

  const handlePlayBuiltSentence = (zh: string, segments: string[], rate = 1.0) => {
    const res = speakMandarinSequence(zh, segments, rate, () => setAudioNotice(''));
    setAudioNotice(res.messageVi);
  };

  const handleCheckDrill = () => {
    if (!activeDrill || pickedTokenIndices.length === 0) return;
    setDrillChecked(true);
    if (assembledDrillZh === activeDrill.target_zh) {
      setSolvedDrillIds((prev) => {
        const next = new Set(prev);
        next.add(activeDrill.id);
        return next;
      });
    }
  };

  const handleResetDrill = (nextIdx?: number) => {
    stopSpeech();
    if (typeof nextIdx === 'number') {
      setDrillIndex(nextIdx);
    }
    setPickedTokenIndices([]);
    setDrillChecked(false);
    setAudioNotice('');
  };

  if (!boost.sentenceBuilder && boost.vocab.length === 0) {
    return (
      <section className="ancient-card rounded-2xl p-6 text-center">
        <p className="text-base font-bold text-[#1C1917]">
          Đang chuẩn bị dữ liệu Ghép câu &amp; Tăng tốc (/boost)...
        </p>
        <p className="mt-1 text-sm text-[#524A42]">
          Không tìm thấy gói dữ liệu mở rộng <code>boost_manifest.json</code>.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Classical Header Banner — mobile-streamlined */}
      <section className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#B91C1C] via-[#C8AE86] to-[#0F766E]"
        />

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C] sm:px-3 sm:py-1 sm:text-xs">
            <MessageSquareText className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>Xưởng Ghép Câu · Ngữ Pháp Thực Dụng</span>
          </span>
          <span className="inline-flex max-w-full items-center rounded-xl border border-[#0F766E]/30 bg-[#E6F4F1] px-2.5 py-0.5 text-[11px] font-semibold leading-snug text-[#0F766E] tabular-nums sm:rounded-full sm:px-3 sm:py-1 sm:text-xs">
            {allFormulas.length} khung câu · {allDrills.length} bài ghép · {scenarios.length} tình huống
          </span>
          {solvedDrillIds.size > 0 && (
            <span className="hidden items-center rounded-full border border-[#DFD2BC] bg-[#F3EAD9]/85 px-3 py-1 text-xs font-semibold text-[#524A42] sm:inline-flex">
              Đã ghép đúng: {solvedDrillIds.size}/{allDrills.length} bài
            </span>
          )}
        </div>

        <h1 className="mt-2 text-lg font-bold leading-snug text-[#1C1917] sm:mt-3 sm:text-2xl">
          Ghép chữ thành câu đời sống — Ngữ pháp thực dụng chống hiểu sai
        </h1>
        <p className="mt-1 hidden max-w-[74ch] text-sm leading-relaxed text-[#524A42] sm:block">
          Lắp ghép <strong className="text-[#1C1917]">{allFormulas.length} công thức giao tiếp</strong>
          , thực hành <strong className="text-[#B91C1C]">{allDrills.length} bài sắp xếp câu</strong>{' '}
          và nắm chắc <strong className="text-[#0F766E]">5 quy tắc nhớ nhanh + {scenarios.length} tình huống giao tiếp</strong>{' '}
          (chạm bất kỳ chữ nào để luyện viết nét ngay).
        </p>

        {/* 3 Focused Sub-tabs (balanced 3-col on mobile, inline flex on desktop) */}
        <div
          role="tablist"
          aria-label="3 phần học ghép câu và giao tiếp"
          className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-[#DFD2BC] bg-[#F3EAD9]/75 p-1 sm:mt-4 sm:flex sm:flex-wrap sm:gap-1.5 sm:p-1.5"
        >
          {BOOST_SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  stopSpeech();
                  setAudioNotice('');
                  setWriterTarget(null);
                  setSubTab(tab.id);
                }}
                className={`min-h-[42px] rounded-lg px-2.5 py-2 text-center text-xs font-semibold leading-snug transition-colors sm:shrink-0 sm:px-3.5 sm:text-[13px] ${
                  active
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/70'
                    : 'text-[#524A42] hover:bg-[#FFFDF9]/60 hover:text-[#1C1917]'
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AudioStatusBanner message={audioNotice} onDismiss={() => setAudioNotice('')} />
      </section>

      {/* Inline Quick Char Writer Drawer (appears on demand & scrolls into view) */}
      {writerTarget && (
        <div ref={writerAnchorRef} className="scroll-mt-20">
          <QuickCharWriterCard
            char={writerTarget.char}
            sentenceChars={writerTarget.sentenceChars}
            onSelectChar={(nextCh) =>
              setWriterTarget((prev) => (prev ? { ...prev, char: nextCh } : null))
            }
            coreEntry={coreByChar.get(writerTarget.char)}
            boostEntry={boostByChar.get(writerTarget.char)}
            expansionEntry={expansionByChar.get(writerTarget.char)}
            progressItem={progress[writerTarget.char]}
            onWritingComplete={onWritingComplete}
            onToggleMastered={onToggleMastered}
            onOpenStudio={onOpenStudio}
            onClose={() => setWriterTarget(null)}
          />
        </div>
      )}

      {/* SUB-TAB 1: INTERACTIVE SENTENCE FORMULA BUILDER (16 FORMULAS ACROSS WAVES 1-4) */}
      {subTab === 'builder' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Formula Selector Strip — ALWAYS rendered even if a category is empty */}
          <section className="ancient-card-soft rounded-2xl p-3 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#524A42]">
                Chọn 1 trong {formulas.length} Mẫu Ghép Câu
              </p>
              <div
                className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                role="group"
                aria-label="Lọc nhóm mẫu câu"
              >
                {FORMULA_CATEGORY_FILTERS.map((cat) => {
                  const count = formulaCategoryCounts[cat.id];
                  const lbl = `${cat.label} (${count})`;
                  const active = formulaCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        stopSpeech();
                        setAudioNotice('');
                        setFormulaCategoryFilter(cat.id);
                        setFormulaPickerOpen(false);
                        const nextList =
                          cat.id === 'all'
                            ? allFormulas
                            : allFormulas.filter((f) => getFormulaCategory(f) === cat.id);
                        if (
                          nextList.length > 0 &&
                          !nextList.some((f) => f.id === activeFormulaId)
                        ) {
                          setActiveFormulaId(nextList[0].id);
                        }
                      }}
                      className={`min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-2xs'
                          : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeFormula ? (
              <>
                {/* Mobile dropdown toggle */}
                <button
                  type="button"
                  onClick={() => setFormulaPickerOpen((p) => !p)}
                  aria-expanded={formulaPickerOpen}
                  className="mt-2 flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-[#C8AE86] bg-[#FFFDF9] px-3 py-2 text-left sm:hidden"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold text-[#B91C1C]">
                      {activeFormula.badge_vi}
                    </span>
                    <span className="block break-words text-xs font-bold leading-snug text-[#1C1917]">
                      {activeFormula.title_vi}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#524A42] transition-transform ${
                      formulaPickerOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  role="group"
                  aria-label="Chọn khung ghép câu"
                  className={`${
                    formulaPickerOpen ? 'grid' : 'hidden'
                  } mt-2.5 grid-cols-1 gap-2 sm:mt-3 sm:grid sm:grid-cols-2 lg:grid-cols-4`}
                >
                  {formulas.map((f) => {
                    const isSelected = f.id === activeFormula.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          stopSpeech();
                          setAudioNotice('');
                          setActiveFormulaId(f.id);
                          setFormulaPickerOpen(false);
                        }}
                        className={`flex h-full min-h-[68px] flex-col items-start justify-start gap-1 rounded-xl border p-3 text-left transition-all sm:min-h-[78px] sm:p-3.5 ${
                          isSelected
                            ? 'border-[#B91C1C] bg-[#FFFDF9] shadow-xs ring-1 ring-[#B91C1C]/35'
                            : 'border-[#DFD2BC] bg-[#FFFDF9]/80 hover:border-[#C8AE86] hover:bg-[#FFFDF9]'
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-tight text-[#B91C1C]">
                          {f.badge_vi}
                        </span>
                        <span className="break-words text-[13px] font-semibold leading-snug text-[#1C1917] sm:line-clamp-2">
                          {f.title_vi}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div
                data-testid="formula-category-empty"
                className="mt-3 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4 text-center"
              >
                <p className="text-sm font-bold text-[#1C1917]">
                  Chưa có mẫu câu thuộc nhóm này trong dữ liệu đang lưu.
                </p>
                <p className="mt-1 text-xs text-[#524A42]">
                  Bạn có thể xem toàn bộ mẫu câu hoặc tải lại trang để đồng bộ bản cập nhật mới nhất.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {formulaCategoryFilter !== 'all' && allFormulas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormulaCategoryFilter('all');
                        if (allFormulas[0]) setActiveFormulaId(allFormulas[0].id);
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-xl bg-[#B91C1C] px-4 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                    >
                      Xem tất cả mẫu câu ({allFormulas.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') window.location.reload();
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-4 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                  >
                    Tải lại dữ liệu mới nhất
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Active Formula Workbench */}
          {activeFormula && builtSentence && (
          <section
            data-testid="sentence-builder-workbench"
            className="ancient-card rounded-2xl p-3.5 sm:p-6"
          >
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
              <div className="min-w-0 lg:flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  {activeFormula.badge_vi}
                </p>
                <h2 className="mt-0.5 break-words text-base font-bold leading-snug text-[#1C1917] sm:text-xl">
                  {activeFormula.title_vi}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#524A42] sm:text-sm">
                  {activeFormula.summary_vi}
                </p>
              </div>
              <span className="max-w-full self-start break-words rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-bold leading-snug text-[#1C1917] lg:max-w-[44%]">
                {activeFormula.pattern_vi}
              </span>
            </div>

            {/* Vietnamese Guidance Panel: When to use + Step-by-step instructions */}
            {((activeFormula.when_to_use_vi?.length ?? 0) > 0 ||
              (activeFormula.guide_steps_vi?.length ?? 0) > 0) && (
              <div
                data-testid="formula-usage-guide"
                className="mt-3.5 grid grid-cols-1 gap-3.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3.5 sm:mt-4 sm:p-4 md:grid-cols-2 md:gap-5"
              >
                {activeFormula.when_to_use_vi && activeFormula.when_to_use_vi.length > 0 && (
                  <div className="md:border-r md:border-[#DFD2BC]/75 md:pr-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                      Khi nào dùng mẫu này
                    </p>
                    <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-[#44403C] sm:text-sm">
                      {activeFormula.when_to_use_vi.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeFormula.guide_steps_vi && activeFormula.guide_steps_vi.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
                      Hướng dẫn cách ghép
                    </p>
                    <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-[#44403C] sm:text-sm">
                      {activeFormula.guide_steps_vi.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Interactive Slot Picker */}
            <div
              className={`mt-4 grid gap-3 sm:mt-5 ${
                activeFormula.slots.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : activeFormula.slots.length === 3
                    ? 'grid-cols-1 md:grid-cols-3'
                    : activeFormula.slots.length === 4
                      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {activeFormula.slots.map((slot) => {
                const selKey = `${activeFormula.id}:${slot.id}`;
                const rawSel = slotSelections[selKey];
                const isOmitted = Boolean(slot.optional_label_vi) && rawSel === -1;
                const selectedIdx = isOmitted ? -1 : typeof rawSel === 'number' && rawSel >= 0 ? rawSel : 0;
                return (
                  <div
                    key={slot.id}
                    className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/80 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${SLOT_BADGE_COLORS[slot.color]}`}
                      >
                        {slot.label_vi}
                      </span>
                      {slot.optional_label_vi && (
                        <button
                          type="button"
                          aria-pressed={isOmitted}
                          onClick={() => {
                            stopSpeech();
                            setAudioNotice('');
                            setSlotSelections((prev) => ({
                              ...prev,
                              [selKey]: isOmitted ? 0 : -1,
                            }));
                          }}
                          className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isOmitted
                              ? 'bg-[#334155] text-[#FFFFFF]'
                              : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:border-[#C8AE86]'
                          }`}
                        >
                          {slot.optional_label_vi}
                        </button>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {slot.options.map((opt, idx) => {
                        const isPicked = idx === selectedIdx;
                        return (
                          <button
                            key={`${slot.id}-${opt.zh}`}
                            type="button"
                            aria-pressed={isPicked}
                            onClick={() => {
                              stopSpeech();
                              setAudioNotice('');
                              setSlotSelections((prev) => {
                                const next: Record<string, number> = { ...prev, [selKey]: idx };
                                if (opt.auto_select) {
                                  for (const [targetSlotId, targetOptIdx] of Object.entries(
                                    opt.auto_select,
                                  )) {
                                    next[`${activeFormula.id}:${targetSlotId}`] = targetOptIdx;
                                  }
                                }
                                return next;
                              });
                            }}
                            className={`flex min-h-[44px] max-w-full min-w-0 flex-col items-start justify-center rounded-xl px-3 py-2 text-left transition-all ${
                              isPicked
                                ? SLOT_ACTIVE_COLORS[slot.color]
                                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:border-[#C8AE86]'
                            }`}
                          >
                            <span className="break-words font-hanzi text-base font-medium leading-tight sm:text-[17px]">
                              {opt.zh}
                            </span>
                            <span
                              className={`mt-0.5 break-words text-xs leading-snug ${
                                isPicked ? 'text-[#FAF6EE]/90' : 'text-[#766B60]'
                              }`}
                            >
                              {opt.gloss_vi}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dynamic Selected-Word Explanation Strip */}
            {builtSentence.selectedNotes.length > 0 && (
              <div
                data-testid="formula-selected-notes"
                className="mt-3.5 rounded-xl border border-[#C8AE86]/70 bg-[#FFFDF9] p-3.5"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-[#B45309]">
                  Giải thích từ bạn vừa chọn
                </p>
                <div className="mt-2 space-y-2">
                  {builtSentence.selectedNotes.map((item, idx) => (
                    <p
                      key={`${item.zh}-${idx}`}
                      className="text-[13px] leading-relaxed text-[#44403C] sm:text-sm"
                    >
                      <strong className="mr-2 inline-block rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 font-hanzi text-sm font-semibold text-[#92400E]">
                        {item.zh}
                      </strong>
                      <span>{item.note}</span>
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Live Assembled Sentence Output Card */}
            <div
              data-testid="live-sentence-output"
              className="mt-4 rounded-2xl border-2 border-[#C8AE86] bg-[#FFFDF9] p-3.5 sm:mt-5 sm:p-5"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
                  Câu Bạn Vừa Ghép (Chạm từng chữ để tập viết hoặc xem nghĩa)
                </p>
                <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayBuiltSentence(builtSentence.zh, builtSentence.slotZhs, 1.0)
                    }
                    className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B] sm:col-span-1 sm:min-h-[38px]"
                  >
                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Nghe câu (1.0x)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayBuiltSentence(builtSentence.zh, builtSentence.slotZhs, 0.7)
                    }
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9] sm:px-3"
                  >
                    <Gauge className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                    <span>Nghe chậm (0.7x)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openWriterForSentence(builtSentence.zh)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#E6F4F1] px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#D5ECE7] sm:px-3"
                  >
                    <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Tập viết câu này</span>
                  </button>
                </div>
              </div>

              <p
                data-testid="built-sentence-zh"
                className="mt-3 break-words font-hanzi text-xl font-medium leading-relaxed tracking-wide text-[#1C1917] sm:text-3xl"
              >
                {builtSentence.zh}
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[#0F766E]">
                {builtSentence.pinyin}
              </p>
              {builtSentence.naturalVi && (
                <p className="mt-1 break-words text-xs font-medium leading-relaxed text-[#44403C] sm:text-sm">
                  <span className="mr-1.5 font-bold text-[#B91C1C]">Nghĩa tiếng Việt:</span>
                  <span>{builtSentence.naturalVi}</span>
                </p>
              )}

              {/* Word-by-word literal Vietnamese glue */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {builtSentence.glosses.map((g, i) => (
                  <span
                    key={`${g.zh}-${i}`}
                    className={`inline-flex max-w-full flex-wrap items-center gap-1 break-words rounded-lg border px-2 py-1 text-xs font-medium leading-snug sm:px-2.5 ${SLOT_BADGE_COLORS[g.color]}`}
                  >
                    <strong className="font-hanzi text-sm">{g.zh}</strong>
                    <span>= {g.gloss}</span>
                  </span>
                ))}
              </div>

              {/* Clickable Character Pills inside sentence */}
              <div className="mt-4 border-t border-[#EFE5D5] pt-3">
                <p className="mb-1.5 text-[11px] font-semibold text-[#766B60]">
                  Tách từng chữ Hán trong câu (chạm để tập viết nét hoặc mở Thẻ chữ):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {builtSentence.uniqueChars.map((ch) => {
                    const core = coreByChar.get(ch);
                    const b = boostByChar.get(ch);
                    const ex = expansionByChar.get(ch);
                    const py = core?.pronunciation.pinyin ?? b?.pinyin ?? ex?.pinyin ?? '';
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => openWriterForSentence(builtSentence.zh, ch)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-1 text-xs transition-colors hover:border-[#B91C1C]/50 hover:bg-[#FEF2F2]"
                      >
                        <span className="font-hanzi text-base font-medium text-[#1C1917]">
                          {ch}
                        </span>
                        {py && <span className="text-[11px] font-semibold text-[#524A42]">{py}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Anti-Misunderstanding Guardrail Box */}
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 md:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Tránh ghép ngược dễ hiểu sai</span>
                </p>
                <p className="mt-1 font-hanzi text-base font-medium text-[#991B1B]">
                  {activeFormula.trap_wrong_zh}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#78350F]">
                  {activeFormula.trap_wrong_why_vi}
                </p>
              </div>
              <div className="rounded-xl border border-[#0F766E]/25 bg-[#FFFDF9] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Ghép chuẩn người Trung hiểu ngay</span>
                </p>
                <p className="mt-1 font-hanzi text-base font-medium text-[#1C1917]">
                  {activeFormula.trap_right_zh}
                </p>
                <p className="mt-1 text-xs text-[#524A42]">{activeFormula.trap_right_vi}</p>
              </div>
            </div>

            {/* 3-Form Quick Conversion (Affirmative / Negative / Question) */}
            {activeFormula.transform_examples && (
              <div
                data-testid="formula-transform-examples"
                className="mt-4 rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/70 p-3.5 sm:p-5"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-[#524A42]">
                  Đổi nhanh 3 dạng câu (Khẳng định · Phủ định · Câu hỏi)
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(
                    [
                      {
                        label: 'Khẳng định',
                        pillClass: 'border-[#99F6E4] bg-[#E6F4F1] text-[#0F766E]',
                        zh: activeFormula.transform_examples.affirmative_zh,
                        py: activeFormula.transform_examples.affirmative_py,
                        vi: activeFormula.transform_examples.affirmative_vi,
                      },
                      {
                        label: 'Phủ định',
                        pillClass: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
                        zh: activeFormula.transform_examples.negative_zh,
                        py: activeFormula.transform_examples.negative_py,
                        vi: activeFormula.transform_examples.negative_vi,
                      },
                      {
                        label: 'Câu hỏi',
                        pillClass: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
                        zh: activeFormula.transform_examples.question_zh,
                        py: activeFormula.transform_examples.question_py,
                        vi: activeFormula.transform_examples.question_vi,
                      },
                    ] as const
                  ).map((ex) => {
                    const segs = ex.zh.split(' / ').map((s) => s.trim()).filter(Boolean);
                    return (
                      <div
                        key={ex.label}
                        className="flex flex-col justify-between rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${ex.pillClass}`}
                            >
                              {ex.label}
                            </span>
                            <button
                              type="button"
                              aria-label={`Nghe câu ${ex.label}`}
                              onClick={() =>
                                segs.length > 1
                                  ? handlePlayBuiltSentence(ex.zh, segs, 1.0)
                                  : handlePlayZh(segs[0] ?? ex.zh, 1.0)
                              }
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
                            >
                              <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Nghe</span>
                            </button>
                          </div>
                          <p className="mt-2 break-words font-hanzi text-base font-medium leading-snug text-[#1C1917] sm:text-lg">
                            {ex.zh}
                          </p>
                          <p className="mt-1 break-words text-xs font-medium text-[#0F766E] sm:text-[13px]">
                            {ex.py}
                          </p>
                        </div>
                        <p className="mt-2 break-words text-[13px] leading-relaxed text-[#524A42]">
                          {ex.vi}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Word/Pattern Contrast Table */}
            {activeFormula.compare_table && activeFormula.compare_table.length > 0 && (
              <div
                data-testid="formula-compare-table"
                className="mt-4 rounded-2xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5 sm:p-5"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-[#524A42]">
                  Bảng phân biệt các từ thường gặp trong mẫu này
                </p>

                {/* Mobile stacked list */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {activeFormula.compare_table.map((row) => (
                    <div
                      key={row.term_zh}
                      className="rounded-xl border border-[#EFE5D5] bg-[#FAF6EE]/70 p-3 text-[13px]"
                    >
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <strong className="font-hanzi text-base text-[#B91C1C]">
                          {row.term_zh}
                        </strong>
                        <span className="text-xs font-semibold text-[#0F766E]">{row.pinyin}</span>
                        <span className="text-[#44403C]">— {row.meaning_vi}</span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-[#524A42]">{row.usage_vi}</p>
                      <p className="mt-1.5 font-hanzi text-sm text-[#1C1917]">
                        {row.example_zh}{' '}
                        <span className="font-sans text-xs text-[#766B60]">
                          ({row.example_vi})
                        </span>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="mt-3 hidden overflow-x-auto rounded-xl border border-[#EFE5D5] md:block">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#DFD2BC] bg-[#FAF6EE] text-[11px] font-bold uppercase text-[#766B60]">
                        <th className="w-[19%] px-3 py-2.5">Từ / Cấu trúc</th>
                        <th className="w-[17%] px-3 py-2.5">Nghĩa</th>
                        <th className="w-[38%] px-3 py-2.5">Cách dùng chuẩn</th>
                        <th className="w-[26%] px-3 py-2.5">Ví dụ minh họa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE5D5]">
                      {activeFormula.compare_table.map((row) => (
                        <tr key={row.term_zh} className="align-top odd:bg-[#FAF6EE]/35">
                          <td className="px-3 py-3">
                            <span className="block font-hanzi text-base font-semibold text-[#B91C1C]">
                              {row.term_zh}
                            </span>
                            <span className="text-xs font-medium text-[#0F766E]">
                              {row.pinyin}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-medium text-[#1C1917]">
                            {row.meaning_vi}
                          </td>
                          <td className="px-3 py-3 leading-relaxed text-[#524A42]">
                            {row.usage_vi}
                          </td>
                          <td className="px-3 py-3">
                            <span className="block font-hanzi text-[15px] text-[#1C1917]">
                              {row.example_zh}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#766B60]">
                              {row.example_vi}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
          )}
        </div>
      )}

      {/* SUB-TAB 2: SCRAMBLE DRILLS */}
      {subTab === 'drills' && (
        <div className="space-y-6">
          {/* Interactive Anti-Misunderstanding Scramble Drill */}
          <section
            data-testid="scramble-drill-card"
            className="ancient-card rounded-2xl p-3.5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
                  {activeDrill
                    ? `Luyện Tự Ghép Câu Tránh Bẫy Việt–Trung · Câu ${(drillIndex % drills.length) + 1}/${drills.length}`
                    : 'Luyện Tự Ghép Câu Tránh Bẫy Việt–Trung'}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#1C1917]">
                  {activeDrill ? activeDrill.category_vi : 'Chưa có bài ghép trong nhóm lọc này'}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      ['all', `Tất cả (${drillWaveCounts.all})`],
                      ['base', `Cơ bản (${drillWaveCounts.base})`],
                      ['advanced', `Chặng 3–4 (${drillWaveCounts.advanced})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={drillWaveFilter === k}
                      onClick={() => {
                        setDrillWaveFilter(k);
                        handleResetDrill(0);
                      }}
                      className={`min-h-[34px] rounded-md px-2.5 py-1 transition-colors ${
                        drillWaveFilter === k
                          ? 'bg-[#B91C1C] text-[#FFFFFF]'
                          : 'text-[#524A42] hover:text-[#1C1917]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <span className="rounded-full border border-[#0F766E]/30 bg-[#E6F4F1] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                  Đã ghép đúng: {solvedDrillIds.size}/{allDrills.length} câu
                </span>
              </div>
            </div>

            {activeDrill ? (
            <div className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#766B60]">
                  Hãy ghép câu tiếng Trung đúng ý cho câu tiếng Việt sau:
                </p>
                <p className="mt-1 text-base font-bold text-[#1C1917]">
                  &ldquo;{activeDrill.prompt_vi}&rdquo;
                </p>

                {/* User assembly tray */}
                <div
                  aria-label="Khung câu bạn đang ghép"
                  className="mt-3 flex min-h-[54px] flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-[#C8AE86] bg-[#FFFDF9] p-2.5"
                >
                  {pickedTokenIndices.length === 0 ? (
                    <span className="text-xs text-[#766B60]">
                      Chạm lần lượt vào các mảnh chữ bên dưới để ghép câu...
                    </span>
                  ) : (
                    pickedTokenIndices.map((tokIdx, pos) => (
                      <button
                        key={`picked-${tokIdx}-${pos}`}
                        type="button"
                        onClick={() => {
                          setDrillChecked(false);
                          setPickedTokenIndices((prev) => prev.filter((_, i) => i !== pos));
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#1C1917] px-3 py-1 font-hanzi text-base font-medium text-[#FFFFFF] hover:bg-[#B91C1C]"
                        title="Chạm để bỏ mảnh này ra"
                      >
                        <span>{activeDrill.shuffled[tokIdx]}</span>
                        <X className="h-3 w-3 opacity-80" aria-hidden="true" />
                      </button>
                    ))
                  )}
                </div>

                {/* Shuffled Token Bank */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {activeDrill.shuffled.map((token, idx) => {
                    const used = pickedTokenIndices.includes(idx);
                    return (
                      <button
                        key={`bank-${token}-${idx}`}
                        type="button"
                        disabled={used}
                        onClick={() => {
                          setDrillChecked(false);
                          setPickedTokenIndices((prev) => [...prev, idx]);
                        }}
                        className={`min-h-[42px] rounded-xl px-3.5 py-2 font-hanzi text-base font-medium transition-all ${
                          used
                            ? 'cursor-not-allowed border border-[#EFE5D5] bg-[#EFE5D5]/60 text-[#A89F91]'
                            : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] shadow-2xs hover:border-[#B91C1C] hover:text-[#B91C1C]'
                        }`}
                      >
                        {token}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    disabled={pickedTokenIndices.length === 0}
                    onClick={handleCheckDrill}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Kiểm tra câu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetDrill()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Ghép lại</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleResetDrill((drillIndex - 1 + drills.length) % drills.length)
                    }
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Câu trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetDrill((drillIndex + 1) % drills.length)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                  >
                    <span>Câu tiếp theo</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {/* Compact Drill Jump Strip */}
                <div
                  role="group"
                  aria-label={`Chuyển nhanh giữa ${drills.length} câu luyện ghép`}
                  className="mt-3 flex flex-wrap gap-1.5"
                >
                  {drills.map((d, idx) => {
                    const isCurrent = idx === drillIndex % drills.length;
                    const isSolved = solvedDrillIds.has(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={isCurrent}
                        aria-label={`Câu ${idx + 1}: ${d.category_vi}`}
                        onClick={() => handleResetDrill(idx)}
                        className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition-colors sm:h-7 sm:min-w-[28px] sm:text-[11px] ${
                          isCurrent
                            ? 'bg-[#B91C1C] text-[#FFFFFF]'
                            : isSolved
                              ? 'border border-[#0F766E]/40 bg-[#E6F4F1] text-[#0F766E]'
                              : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {drillChecked && (
                  <div
                    role="status"
                    className={`mt-4 rounded-xl border p-3.5 text-xs leading-relaxed ${
                      isDrillCorrect
                        ? 'border-[#0F766E]/35 bg-[#E6F4F1] text-[#0F766E]'
                        : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                    }`}
                  >
                    <p className="flex items-center gap-1.5 font-bold">
                      {isDrillCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Chính xác! Câu tự nhiên, người Trung hiểu đúng 100%!</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            Chưa đúng trật tự — đáp án chuẩn là:{' '}
                            <strong className="font-hanzi text-sm">{activeDrill.target_zh}</strong> (
                            {activeDrill.pinyin})
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1.5 text-[#1C1917]">{activeDrill.why_vi}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlayZh(activeDrill.target_zh, 0.9)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#1C1917]"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                        <span>Nghe đáp án</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openWriterForSentence(activeDrill.target_zh)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#0F766E]/35 bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#0F766E]"
                      >
                        <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tập viết câu này</span>
                      </button>
                    </div>
                  </div>
                )}
                </div>
            ) : (
              <div
                data-testid="drill-wave-empty"
                className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] p-4 text-center"
              >
                <p className="text-sm font-bold text-[#1C1917]">
                  Chưa có bài luyện ghép thuộc nhóm này trong dữ liệu đang lưu.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {drillWaveFilter !== 'all' && allDrills.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrillWaveFilter('all');
                        handleResetDrill(0);
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-xl bg-[#B91C1C] px-4 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                    >
                      Xem tất cả bài ghép ({allDrills.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') window.location.reload();
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                  >
                    Tải lại dữ liệu mới nhất
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: 5 GOLDEN VIETNAMESE GRAMMAR RULES + 16 REAL-LIFE & WORK SCENARIOS */}
      {subTab === 'scenarios' && (
        <div className="space-y-6">
          {/* 5 Golden Anti-Misunderstanding Rules for Vietnamese */}
          {roadmap && (
            <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
              <h2 className="text-base font-bold leading-snug text-[#1C1917] sm:text-lg">
                5 Quy Tắc Ghép Câu Vàng Cho Người Việt (Nhớ 5 Điều Này Không Bao Giờ Hiểu Sai!)
              </h2>
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:mt-4 md:grid-cols-2">
                {roadmap.vietnamese_core_rules.map((r) => (
                  <article
                    key={r.id}
                    className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3.5 sm:p-4"
                  >
                    <h3 className="text-sm font-bold text-[#1C1917]">{r.title_vi}</h3>
                    <p className="mt-1 break-words rounded-lg bg-[#FFFDF9] px-2.5 py-1 text-xs font-bold text-[#0F766E]">
                      {r.formula_vi}
                    </p>
                    <p className="mt-2 text-xs text-[#991B1B]">❌ {r.wrong_vi}</p>
                    <p className="mt-1.5 font-hanzi text-sm font-medium text-[#1C1917]">
                      ✅ {r.right_zh}
                    </p>
                    <p className="text-[11px] font-medium text-[#0F766E]">{r.right_py}</p>
                    <p className="text-xs text-[#524A42]">{r.right_vi}</p>
                  </article>
                ))}
              </div>
            </section>

          )}

          {/* Lightweight P3 Graded Short Reading Passages */}
          <section
            aria-label="Luyện đọc hiểu đoạn ngắn"
            data-testid="short-reading-section"
            className="ancient-card rounded-2xl p-3.5 sm:p-6"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-bold leading-snug text-[#1C1917] sm:text-lg">
                  <BookOpen className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  <span>Đọc Hiểu Đoạn Ngắn Theo 4 Chặng (Ẩn/Hiện Pinyin)</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#524A42]">
                  Tắt Pinyin và nghĩa Việt để tự luyện đọc mặt chữ Hán thật trước khi đối chiếu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={showReadingPinyin}
                  onClick={() => setShowReadingPinyin((v) => !v)}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    showReadingPinyin
                      ? 'border-[#0F766E]/40 bg-[#E6F4F1] text-[#0F766E]'
                      : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42]'
                  }`}
                >
                  {showReadingPinyin ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Pinyin</span>
                </button>
                <button
                  type="button"
                  aria-pressed={showReadingVi}
                  onClick={() => setShowReadingVi((v) => !v)}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    showReadingVi
                      ? 'border-[#B91C1C]/40 bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42]'
                  }`}
                >
                  {showReadingVi ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Dịch Việt</span>
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Chọn bài đọc ngắn">
              {SHORT_READING_PASSAGES.map((psg) => {
                const isSelected = psg.id === activeReadingId;
                return (
                  <button
                    key={psg.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveReadingId(psg.id)}
                    className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#B91C1C] text-[#FFFFFF]'
                        : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    {psg.stageLabel} · {psg.titleVi}
                  </button>
                );
              })}
            </div>

            {(() => {
              const passage =
                SHORT_READING_PASSAGES.find((p) => p.id === activeReadingId) ??
                SHORT_READING_PASSAGES[0];
              const fullText = passage.sentences.map((s) => s.zh).join('');
              return (
                <div className="mt-3.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3.5 sm:p-4">
                  <div className="space-y-2.5">
                    {passage.sentences.map((s, idx) => (
                      <div
                        key={`${passage.id}-${idx}`}
                        className="rounded-lg border border-[#EFE5D5] bg-[#FFFDF9] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-hanzi text-lg font-medium leading-relaxed text-[#1C1917] sm:text-xl">
                            {s.zh}
                          </p>
                          <button
                            type="button"
                            aria-label={`Nghe câu đọc hiểu ${idx + 1}`}
                            onClick={() => handlePlayZh(s.zh, 0.9)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        {showReadingPinyin && (
                          <p className="mt-1 font-formula text-xs font-semibold text-[#0F766E]">
                            {s.pinyin}
                          </p>
                        )}
                        {showReadingVi && (
                          <p className="mt-1 text-xs font-medium text-[#524A42]">{s.vi}</p>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 rounded-lg border border-[#0F766E]/25 bg-[#E6F4F1]/70 px-3 py-2 text-xs leading-relaxed text-[#1C1917]">
                    <strong className="text-[#0F766E]">Điểm ngữ pháp:</strong>{' '}
                    {passage.grammarNoteVi}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handlePlayZh(fullText, 0.9)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1 text-xs font-semibold text-[#1C1917] hover:bg-[#FEF2F2]"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                      <span>Nghe cả đoạn</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openWriterForSentence(fullText)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0F766E]/35 bg-[#FFFDF9] px-3 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#E6F4F1]"
                    >
                      <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tập viết chữ trong đoạn</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Real-Life & Work Survival Scenarios (10 Everyday + 6 Advanced Wave 3-4) */}
          <section className="space-y-4">
            <div className="ancient-card-soft rounded-2xl p-3.5 sm:p-5">
              <h2 className="text-base font-bold text-[#1C1917] sm:text-lg">
                {scenarios.length} Tình Huống Đời Sống &amp; Công Việc
              </h2>
              <p className="mt-1 text-xs text-[#524A42] sm:text-sm">
                Bao phủ trọn vẹn từ quán ăn, mặc cả, tàu điện ngầm đến ngân hàng, thuê nhà, công sở
                và đàm phán.
              </p>
              <div
                role="group"
                aria-label="Lọc tình huống đời sống"
                className="mt-3 flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={activeScenarioId === 'all'}
                  onClick={() => setActiveScenarioId('all')}
                  className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    activeScenarioId === 'all'
                      ? 'bg-[#B91C1C] text-[#FFFFFF]'
                      : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                  }`}
                >
                  Tất cả ({scenarios.length})
                </button>
                {scenarios.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    aria-pressed={activeScenarioId === sc.id}
                    onClick={() => setActiveScenarioId(sc.id)}
                    className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      activeScenarioId === sc.id
                        ? 'bg-[#0F766E] text-[#FFFFFF]'
                        : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    {sc.badge_vi}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredScenarios.map((sc) => (
                <article key={sc.id} className="ancient-card min-w-0 rounded-2xl p-3.5 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="min-w-0 text-base font-bold leading-snug text-[#1C1917]">
                      {sc.title_vi}
                    </h3>
                    <span className="max-w-full shrink-0 break-words rounded-full border border-[#DFD2BC] bg-[#F3EAD9] px-2.5 py-0.5 text-[11px] font-semibold text-[#524A42]">
                      {sc.badge_vi}
                    </span>
                  </div>
                  <div className="mt-3 space-y-3">
                    {sc.phrases.map((ph, idx) => (
                      <div
                        key={`${sc.id}-${idx}`}
                        className="rounded-xl border border-[#EFE5D5] bg-[#FAF6EE]/80 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-hanzi text-lg font-medium leading-snug text-[#1C1917]">
                            {ph.zh}
                          </p>
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              aria-label={`Nghe câu ${ph.zh}`}
                              onClick={() => handlePlayZh(ph.zh, 0.95)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Tập viết câu ${ph.zh}`}
                              onClick={() => openWriterForSentence(ph.zh)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] text-[#0F766E] hover:bg-[#E6F4F1]"
                            >
                              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-[#0F766E]">{ph.pinyin}</p>
                        <p className="mt-1 text-xs font-semibold text-[#1C1917]">{ph.meaning_vi}</p>
                        <p className="mt-1 text-[11px] text-[#524A42]">
                          <strong className="text-[#766B60]">Ghép từng khúc:</strong>{' '}
                          {ph.literal_glue_vi}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-[#B45309]">
                          💡 {ph.avoid_mistake_vi}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  Loader2,
  MessageSquareQuote,
  PenTool,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  getDayProgress,
  getDueReviewChars,
  getNextRecommendedChar,
  getNextRecommendedDay,
  getPrerequisitesLabelVi,
  stripVietnameseDiacritics,
} from '../lib/curriculum';
import { speakMandarin, TONE_META } from '../lib/tones';
import type {
  AppRoute,
  BoostDatasetBundle,
  BoostVocabEntry,
  CurriculumDay,
  CurriculumWeek,
  ExpansionDatasetBundle,
  ExpansionVocabEntry,
  HanziEntry,
  RoadmapStageNumber,
  SrsProgressMap,
} from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';
import { QuickCharWriterCard } from './QuickCharWriterCard';

interface HomeViewProps {
  characters: HanziEntry[];
  curriculumWeeks: CurriculumWeek[];
  curriculumDays: CurriculumDay[];
  selectedDay: number;
  onSelectDay: (day: number) => void;
  activeStage: RoadmapStageNumber;
  onSelectStage: (stage: RoadmapStageNumber) => void;
  boost: BoostDatasetBundle;
  expansion: ExpansionDatasetBundle;
  waveLoading: Record<3 | 4, boolean>;
  waveErrors?: Record<3 | 4, string | null>;
  onEnsureWaveLoaded: (wave: 3 | 4) => void;
  progress: SrsProgressMap;
  onStartLesson: (char: string) => void;
  onToggleMastered: (char: string) => void;
  onWritingComplete: (char: string) => void;
  onOpenFlashcards?: () => void;
  onNavigate: (route: AppRoute) => void;
}

type HomeMode = 'stage' | 'browse' | 'roadmap';
type BrowseFilter =
  | 'all'
  | 'pictograph'
  | 'hoi_y'
  | 'hinh_thanh'
  | 'series_qing'
  | 'series_bao'
  | 'series_ma_ba'
  | 'unmastered'
  | 'due';

const BROWSE_FILTERS: { id: BrowseFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pictograph', label: 'Tượng hình & Chỉ sự' },
  { id: 'hoi_y', label: 'Hội ý' },
  { id: 'hinh_thanh', label: 'Hình thanh' },
  { id: 'series_qing', label: 'Họ Thanh (青)' },
  { id: 'series_bao', label: 'Họ Bao (包)' },
  { id: 'series_ma_ba', label: 'Họ 马 · 巴' },
  { id: 'unmastered', label: 'Chưa thuộc' },
  { id: 'due', label: 'Đến hạn SM-2' },
];

type StageVocabItem = (BoostVocabEntry | ExpansionVocabEntry) & {
  waveNum: 2 | 3 | 4;
};

interface StageTopicMeta {
  id: string;
  order: number;
  title_vi: string;
  goal_vi: string;
  char_count: number;
  chars: string[];
}

export function HomeView({
  characters,
  curriculumWeeks,
  curriculumDays,
  selectedDay,
  onSelectDay,
  activeStage,
  onSelectStage,
  boost,
  expansion,
  waveLoading,
  waveErrors = { 3: null, 4: null },
  onEnsureWaveLoaded,
  progress,
  onStartLesson,
  onToggleMastered,
  onWritingComplete,
  onOpenFlashcards,
  onNavigate,
}: HomeViewProps) {
  const [mode, setMode] = useState<HomeMode>('stage');
  const [dayPickerOpen, setDayPickerOpen] = useState<boolean>(false);
  const [topicPickerOpen, setTopicPickerOpen] = useState<boolean>(false);
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<number | 'all'>('all');
  const [selectedTopicByStage, setSelectedTopicByStage] = useState<Record<2 | 3 | 4, string>>({
    2: boost.topics[0]?.id ?? 'topic_communication',
    3: expansion.manifest?.waves.find((w) => w.wave === 3)?.topics[0]?.id ?? 'w3_office_career',
    4: expansion.manifest?.waves.find((w) => w.wave === 4)?.topics[0]?.id ?? 'w4_media_news',
  });
  const [stageCharLimit, setStageCharLimit] = useState<number>(24);
  const [browseStageScope, setBrowseStageScope] = useState<'core' | 'all'>('core');
  const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('all');
  const [hskFilter, setHskFilter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [browseLimit, setBrowseLimit] = useState<number>(36);
  const [wave4DayBatch, setWave4DayBatch] = useState<number | 'all'>(1);
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [writerChar, setWriterChar] = useState<string | null>(null);
  const roadmap = boost.sentenceBuilder?.roadmap ?? null;
  const [selectedPaceId, setSelectedPaceId] = useState<string>(
    () => roadmap?.pace_profiles[1]?.id ?? roadmap?.pace_profiles[0]?.id ?? 'fast',
  );
  const activePace =
    roadmap?.pace_profiles.find((p) => p.id === selectedPaceId) ??
    roadmap?.pace_profiles[0] ??
    null;
  const writerAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeStage === 3 || activeStage === 4) {
      onEnsureWaveLoaded(activeStage);
    }
  }, [activeStage, onEnsureWaveLoaded]);

  useEffect(() => {
    if (mode === 'browse' && browseStageScope === 'all') {
      onEnsureWaveLoaded(3);
      onEnsureWaveLoaded(4);
    }
  }, [mode, browseStageScope, onEnsureWaveLoaded]);

  useEffect(() => {
    if (writerChar && typeof writerAnchorRef.current?.scrollIntoView === 'function') {
      writerAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [writerChar]);

  const charBySymbol = useMemo(() => {
    const map = new Map<string, HanziEntry>();
    for (const c of characters) map.set(c.char, c);
    return map;
  }, [characters]);

  const boostByChar = useMemo(() => {
    const map = new Map<string, BoostVocabEntry>();
    for (const b of boost.vocab) map.set(b.char, b);
    return map;
  }, [boost.vocab]);

  const expansionByChar = useMemo(() => {
    const map = new Map<string, ExpansionVocabEntry>();
    for (const e of expansion.wave3Vocab) map.set(e.char, e);
    for (const e of expansion.wave4Vocab) map.set(e.char, e);
    return map;
  }, [expansion.wave3Vocab, expansion.wave4Vocab]);

  const coreMasteredCount = characters.filter((c) => progress[c.char]?.mastered).length;
  const wave2Chars = useMemo(
    () => boost.topics.flatMap((t) => t.chars),
    [boost.topics],
  );
  const wave3Meta = useMemo(
    () => expansion.manifest?.waves.find((w) => w.wave === 3) ?? null,
    [expansion.manifest],
  );
  const wave4Meta = useMemo(
    () => expansion.manifest?.waves.find((w) => w.wave === 4) ?? null,
    [expansion.manifest],
  );
  const wave3Chars = useMemo(
    () => wave3Meta?.topics.flatMap((t) => t.chars) ?? [],
    [wave3Meta],
  );
  const wave4Chars = useMemo(
    () => wave4Meta?.topics.flatMap((t) => t.chars) ?? [],
    [wave4Meta],
  );

  const allRoadmapCharSymbols = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of characters) {
      if (!seen.has(c.char)) {
        seen.add(c.char);
        list.push(c.char);
      }
    }
    for (const ch of [...wave2Chars, ...wave3Chars, ...wave4Chars]) {
      if (!seen.has(ch)) {
        seen.add(ch);
        list.push(ch);
      }
    }
    return list;
  }, [characters, wave2Chars, wave3Chars, wave4Chars]);

  const nextRecommendedDay = useMemo(
    () => getNextRecommendedDay(curriculumDays, progress),
    [curriculumDays, progress],
  );
  const nextRecommended = useMemo(
    () => getNextRecommendedChar(characters, progress, curriculumDays, allRoadmapCharSymbols),
    [characters, progress, curriculumDays, allRoadmapCharSymbols],
  );
  const dueReviewCharSymbols = useMemo(
    () => getDueReviewChars(allRoadmapCharSymbols, progress),
    [allRoadmapCharSymbols, progress],
  );
  const dueCharSet = useMemo(() => new Set(dueReviewCharSymbols), [dueReviewCharSymbols]);

  const wave2Mastered = wave2Chars.filter((ch) => progress[ch]?.mastered).length;
  const wave3Mastered = wave3Chars.filter((ch) => progress[ch]?.mastered).length;
  const wave4Mastered = wave4Chars.filter((ch) => progress[ch]?.mastered).length;

  const totalRoadmapChars =
    characters.length + wave2Chars.length + wave3Chars.length + wave4Chars.length;
  const totalMasteredAll = coreMasteredCount + wave2Mastered + wave3Mastered + wave4Mastered;
  const corePct =
    characters.length > 0 ? Math.round((coreMasteredCount / characters.length) * 100) : 0;

  const completedDaysCount = useMemo(
    () => curriculumDays.filter((d) => getDayProgress(d, progress).completed).length,
    [curriculumDays, progress],
  );

  const activeDayMeta: CurriculumDay | null = useMemo(() => {
    if (curriculumDays.length === 0) return null;
    return curriculumDays.find((d) => d.day === selectedDay) ?? curriculumDays[0];
  }, [curriculumDays, selectedDay]);

  const activeWeekMeta: CurriculumWeek | null = useMemo(() => {
    if (!activeDayMeta || curriculumWeeks.length === 0) return null;
    return curriculumWeeks.find((w) => w.week === activeDayMeta.week) ?? null;
  }, [activeDayMeta, curriculumWeeks]);

  useEffect(() => {
    if (
      selectedWeekFilter !== 'all' &&
      activeDayMeta &&
      activeDayMeta.week !== selectedWeekFilter
    ) {
      setSelectedWeekFilter(activeDayMeta.week);
    }
  }, [activeDayMeta, selectedWeekFilter]);

  const visibleDayButtons = useMemo(() => {
    if (selectedWeekFilter === 'all') return curriculumDays;
    return curriculumDays.filter((d) => d.week === selectedWeekFilter);
  }, [curriculumDays, selectedWeekFilter]);

  const activeDayEntries = useMemo(() => {
    if (!activeDayMeta) return characters;
    return activeDayMeta.chars
      .map((sym) => charBySymbol.get(sym))
      .filter((e): e is HanziEntry => Boolean(e));
  }, [activeDayMeta, charBySymbol, characters]);

  // Topics & entries for Stage 2, 3, or 4
  const activeStageTopics: StageTopicMeta[] = useMemo(() => {
    if (activeStage === 2) return boost.topics;
    if (activeStage === 3) return wave3Meta?.topics ?? [];
    if (activeStage === 4) return wave4Meta?.topics ?? [];
    return [];
  }, [activeStage, boost.topics, wave3Meta, wave4Meta]);

  const activeStageTopic: StageTopicMeta | null = useMemo(() => {
    if (activeStage === 1 || activeStageTopics.length === 0) return null;
    const savedId = selectedTopicByStage[activeStage];
    return activeStageTopics.find((t) => t.id === savedId) ?? activeStageTopics[0];
  }, [activeStage, activeStageTopics, selectedTopicByStage]);

  const activeStageEntries: StageVocabItem[] = useMemo(() => {
    if (activeStage === 1 || !activeStageTopic) return [];
    if (activeStage === 2) {
      return boost.vocab
        .filter((e) => e.topic_id === activeStageTopic.id)
        .map((e) => ({ ...e, waveNum: 2 as const }));
    }
    const pool = activeStage === 3 ? expansion.wave3Vocab : expansion.wave4Vocab;
    return pool
      .filter((e) => e.topic_id === activeStageTopic.id)
      .map((e) => ({ ...e, waveNum: activeStage }));
  }, [activeStage, activeStageTopic, boost.vocab, expansion.wave3Vocab, expansion.wave4Vocab]);

  const filteredBrowseCharacters = useMemo(() => {
    const q = searchQuery.trim();
    const qNorm = stripVietnameseDiacritics(q);
    const effectiveFilter: BrowseFilter =
      browseStageScope === 'all' && browseFilter !== 'unmastered' && browseFilter !== 'due'
        ? 'all'
        : browseFilter;

    return characters.filter((entry) => {
      if (effectiveFilter === 'pictograph') {
        if (entry.etymology.luc_thu !== 'tuong_hinh' && entry.etymology.luc_thu !== 'chi_su') {
          return false;
        }
      } else if (effectiveFilter === 'hoi_y') {
        if (entry.etymology.luc_thu !== 'hoi_y') return false;
      } else if (effectiveFilter === 'hinh_thanh') {
        if (entry.etymology.luc_thu !== 'hinh_thanh') return false;
      } else if (effectiveFilter === 'series_qing') {
        if (entry.structure.phonetic_series_id !== 'series_qing_青') return false;
      } else if (effectiveFilter === 'series_bao') {
        if (entry.structure.phonetic_series_id !== 'series_bao_包') return false;
      } else if (effectiveFilter === 'series_ma_ba') {
        if (
          entry.structure.phonetic_series_id !== 'series_ma_马' &&
          entry.structure.phonetic_series_id !== 'series_ba_巴'
        ) {
          return false;
        }
      } else if (effectiveFilter === 'unmastered') {
        if (progress[entry.char]?.mastered) return false;
      } else if (effectiveFilter === 'due') {
        if (!dueCharSet.has(entry.char)) return false;
      }

      if (hskFilter !== 'all' && entry.hsk_level !== hskFilter) return false;

      if (!qNorm) return true;
      if (entry.char === q || entry.traditional === q) return true;
      const haystack = stripVietnameseDiacritics(
        [
          entry.char,
          entry.traditional,
          entry.pronunciation.pinyin,
          entry.pronunciation.pinyin_numbered,
          entry.pronunciation.han_viet,
          entry.meaning_vi_short,
          entry.learning_stage?.day ? `ngay ${entry.learning_stage.day}` : '',
        ].join(' '),
      );
      return haystack.includes(qNorm);
    });
  }, [characters, browseStageScope, browseFilter, hskFilter, searchQuery, progress, dueCharSet]);

  const filteredExpansionBrowse: StageVocabItem[] = useMemo(() => {
    if (browseStageScope !== 'all') return [];
    const q = searchQuery.trim();
    const qNorm = stripVietnameseDiacritics(q);
    const pool: StageVocabItem[] = [
      ...boost.vocab.map((e) => ({ ...e, waveNum: 2 as const })),
      ...expansion.wave3Vocab.map((e) => ({ ...e, waveNum: 3 as const })),
      ...expansion.wave4Vocab.map((e) => ({ ...e, waveNum: 4 as const })),
    ];
    return pool.filter((entry) => {
      if (browseFilter === 'unmastered' && progress[entry.char]?.mastered) return false;
      if (browseFilter === 'due' && !dueCharSet.has(entry.char)) return false;
      if (hskFilter !== 'all' && entry.hsk_level !== hskFilter) return false;
      if (!qNorm) return true;
      if (entry.char === q || entry.traditional === q) return true;
      const hay = stripVietnameseDiacritics(
        [
          entry.char,
          entry.traditional,
          entry.pinyin,
          entry.pinyin_numbered,
          entry.han_viet,
          entry.meaning_vi,
          ...entry.compounds.map((c) => `${c.word} ${c.meaning_vi}`),
        ].join(' '),
      );
      return hay.includes(qNorm);
    });
  }, [
    browseStageScope,
    searchQuery,
    browseFilter,
    hskFilter,
    boost.vocab,
    expansion.wave3Vocab,
    expansion.wave4Vocab,
    progress,
    dueCharSet,
  ]);

  const STAGE_BUTTONS: {
    stage: RoadmapStageNumber;
    shortLabel: string;
    subLabel: string;
    mastered: number;
    total: number;
  }[] = [
    {
      stage: 1,
      shortLabel: 'Chặng 1 · 200',
      subLabel: 'Nền móng 30 ngày',
      mastered: coreMasteredCount,
      total: characters.length,
    },
    {
      stage: 2,
      shortLabel: 'Chặng 2 · +400',
      subLabel: 'Đời sống (600)',
      mastered: wave2Mastered,
      total: wave2Chars.length || 400,
    },
    {
      stage: 3,
      shortLabel: 'Chặng 3 · +600',
      subLabel: 'Tự lập (1.200)',
      mastered: wave3Mastered,
      total: wave3Chars.length || 600,
    },
    {
      stage: 4,
      shortLabel: 'Chặng 4 · +1.300',
      subLabel: 'Thành thạo (2.500)',
      mastered: wave4Mastered,
      total: wave4Chars.length || 1300,
    },
  ];

  const handleSwitchStage = (stage: RoadmapStageNumber) => {
    setMode('stage');
    setDayPickerOpen(false);
    setTopicPickerOpen(false);
    setWriterChar(null);
    setStageCharLimit(24);
    onSelectStage(stage);
  };

  const handleSelectStageTopic = (stage: 2 | 3 | 4, topicId: string) => {
    setSelectedTopicByStage((prev) => ({ ...prev, [stage]: topicId }));
    setTopicPickerOpen(false);
    setStageCharLimit(24);
    setWriterChar(null);
  };

  const renderCharacterCard = (entry: HanziEntry, showDayTag = false) => {
    const tone = TONE_META[entry.pronunciation.tone];
    const itemProg = progress[entry.char];
    const prereqNote = getPrerequisitesLabelVi(entry, progress);
    const isRecommended = entry.char === nextRecommended;
    const isDue = dueCharSet.has(entry.char);
    const isLeech = (itemProg?.lapses ?? 0) >= 2 && !itemProg?.mastered;
    const dayNum = entry.learning_stage?.day;
    const extraReadings = entry.readings && entry.readings.length > 1 ? entry.readings : null;

    return (
      <button
        key={entry.char}
        type="button"
        onClick={() => onStartLesson(entry.char)}
        className={`ancient-card group flex h-full min-w-0 flex-col justify-between rounded-2xl p-2.5 text-left transition-all hover:border-[#B91C1C]/55 hover:shadow-md sm:p-4 ${
          isRecommended ? 'ring-2 ring-[#B91C1C]/35' : ''
        }`}
      >
        <div className="w-full min-w-0">
          <div className="flex w-full items-start justify-between gap-1.5 sm:gap-2">
            <span className="font-hanzi text-[34px] font-medium leading-none text-[#1C1917] transition-colors group-hover:text-[#B91C1C] sm:text-[44px]">
              {entry.char}
            </span>
            <div className="flex min-w-0 flex-col items-end gap-1">
              <span
                className={`inline-flex max-w-full items-center truncate rounded-full border px-1.5 py-0.5 text-[11px] font-bold leading-snug sm:px-2 ${tone.bgColorClass} ${tone.borderColorClass} ${tone.textColorClass}`}
              >
                {entry.pronunciation.pinyin}
              </span>
              {extraReadings && (
                <span
                  title={extraReadings.map((r) => `${r.pinyin} (${r.meaning_vi})`).join(' · ')}
                  className="inline-flex max-w-full items-center truncate rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#B45309]"
                >
                  Đa âm · {extraReadings.length}
                </span>
              )}
              {isDue ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold text-[#B45309] sm:gap-1 sm:text-[11px]">
                  <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Đến hạn ôn</span>
                </span>
              ) : itemProg?.mastered ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold text-[#0F766E] sm:gap-1 sm:text-[11px]">
                  <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Đã thuộc</span>
                </span>
              ) : isRecommended ? (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold text-[#B91C1C] sm:gap-1 sm:text-[11px]">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Học tiếp</span>
                </span>
              ) : null}
            </div>
          </div>

          <p className="mt-2 w-full break-words text-[11px] font-semibold leading-snug text-[#524A42] sm:text-xs">
            Hán-Việt: <span className="text-[#1C1917]">{entry.pronunciation.han_viet}</span>
          </p>
          <p className="mt-0.5 line-clamp-3 w-full break-words text-[12px] font-medium leading-snug text-[#1C1917] sm:text-[13px]">
            {entry.meaning_vi_short}
          </p>

          {entry.structure.formula_short_vi && (
            <span className="mt-1.5 block w-full break-words rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-1 text-[10.5px] font-semibold leading-snug text-[#524A42] sm:mt-2 sm:text-[11px]">
              {entry.structure.formula_short_vi}
            </span>
          )}

          {prereqNote && (
            <p className="mt-1.5 w-full break-words text-[10.5px] font-medium leading-snug text-[#0F766E] sm:text-[11px]">
              {prereqNote}
            </p>
          )}

          {isLeech && (
            <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#B45309] sm:text-[11px]">
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Hay nhầm · Cần ôn</span>
            </p>
          )}
        </div>

        <div className="mt-2.5 flex w-full flex-wrap items-center justify-between gap-1 border-t border-[#EFE5D5] pt-2 text-[10px] text-[#766B60] tabular-nums sm:text-[11px]">
          <span className="whitespace-nowrap">
            {showDayTag && dayNum ? `N.${dayNum} · ` : ''}HSK {entry.hsk_level} ·{' '}
            {entry.writing.stroke_count} nét
          </span>
          {itemProg?.writingCompleted && (
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-[#0F766E] sm:gap-1">
              <PenTool className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Đã viết</span>
            </span>
          )}
        </div>
      </button>
    );
  };

  const renderExpansionCard = (entry: StageVocabItem) => {
    const tone = TONE_META[entry.tone];
    const itemProg = progress[entry.char];
    const idsStr = 'ids' in entry ? entry.ids : null;
    const isDue = dueCharSet.has(entry.char);
    const extraReadings = entry.readings && entry.readings.length > 1 ? entry.readings : null;

    return (
      <article
        key={`${entry.waveNum}-${entry.char}`}
        className="ancient-card flex h-full min-w-0 flex-col justify-between rounded-2xl p-3.5 sm:p-4"
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onStartLesson(entry.char)}
              className="group flex min-w-0 items-baseline gap-1.5 text-left focus:outline-none"
              title={`Mở Thẻ chữ ${entry.char}`}
            >
              <span className="font-hanzi text-[38px] font-medium leading-none text-[#1C1917] transition-colors group-hover:text-[#B91C1C] sm:text-[44px]">
                {entry.char}
              </span>
              {entry.traditional !== entry.char && (
                <span className="font-hanzi text-sm text-[#766B60]" title="Phồn thể">
                  ({entry.traditional})
                </span>
              )}
            </button>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span
                className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold leading-snug ${tone.bgColorClass} ${tone.borderColorClass} ${tone.textColorClass}`}
              >
                {entry.pinyin}
              </span>
              {extraReadings && (
                <span
                  title={extraReadings.map((r) => `${r.pinyin} (${r.meaning_vi})`).join(' · ')}
                  className="inline-flex whitespace-nowrap rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold leading-none text-[#B45309]"
                >
                  Đa âm · {extraReadings.map((r) => r.pinyin).join(' / ')}
                </span>
              )}
              {isDue && (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold text-[#B45309]">
                  <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Đến hạn SM-2</span>
                </span>
              )}
              <span className="whitespace-nowrap text-[11px] text-[#766B60] tabular-nums">
                HSK {entry.hsk_level} · {entry.stroke_count} nét
              </span>
            </div>
          </div>

          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#524A42]">
            <span>
              Hán-Việt: <strong className="text-[#B91C1C]">{entry.han_viet}</strong>
            </span>
            {idsStr && idsStr !== entry.char && (
              <span className="rounded bg-[#FAF6EE] px-1.5 py-0.5 font-formula text-[10px] text-[#766B60]">
                {idsStr}
              </span>
            )}
          </p>
          <p className="mt-1 break-words text-[14px] font-bold leading-snug text-[#1C1917]">
            {entry.meaning_vi}
          </p>

          {entry.compounds.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.compounds.slice(0, 2).map((cw) => (
                <span
                  key={cw.word}
                  className="max-w-full break-words rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 text-[11px] leading-snug text-[#524A42]"
                >
                  <strong className="font-hanzi text-xs text-[#1C1917]">{cw.word}</strong> (
                  {cw.meaning_vi})
                </span>
              ))}
            </div>
          )}

          <p className="mt-2 break-words text-xs leading-relaxed text-[#524A42]">{entry.tip_vi}</p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#EFE5D5] pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const res = speakMandarin(entry.char, 0.9, () => setAudioNotice(''));
                setAudioNotice(res.messageVi);
              }}
              aria-label={`Nghe chữ ${entry.char}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-semibold text-[#1C1917] hover:bg-[#FEF2F2]"
            >
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>Nghe</span>
            </button>
            <button
              type="button"
              onClick={() => setWriterChar(entry.char)}
              aria-label={`Tập viết chữ ${entry.char}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#0F766E]/30 bg-[#E6F4F1] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D5ECE7]"
            >
              <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Viết</span>
            </button>
            <button
              type="button"
              onClick={() => onStartLesson(entry.char)}
              aria-label={`Xem thẻ chữ ${entry.char}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Thẻ</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleMastered(entry.char)}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              itemProg?.mastered
                ? 'bg-[#0F766E] text-[#FFFFFF]'
                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{itemProg?.mastered ? 'Thuộc' : 'Đánh dấu'}</span>
          </button>
        </div>
      </article>
    );
  };

  const activeDayProgress = activeDayMeta ? getDayProgress(activeDayMeta, progress) : null;
  const firstUnmasteredOfActiveDay =
    activeDayEntries.find((c) => !progress[c.char]?.mastered)?.char ??
    activeDayEntries[0]?.char ??
    nextRecommended;

  const activeStageTopicIndex = activeStageTopic
    ? activeStageTopics.findIndex((t) => t.id === activeStageTopic.id)
    : 0;
  const isCurrentWaveLoading =
    (activeStage === 3 && waveLoading[3]) || (activeStage === 4 && waveLoading[4]);
  const currentWaveError =
    activeStage === 3 ? waveErrors[3] : activeStage === 4 ? waveErrors[4] : null;

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Compact Classical Hero Banner — balanced on mobile & desktop */}
      <section className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#B91C1C] via-[#C8AE86] to-[#0F766E]/70"
        />

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C] tabular-nums sm:px-3 sm:py-1 sm:text-xs">
            <Calendar className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>4 Chặng · {totalRoadmapChars.toLocaleString('vi-VN')} chữ</span>
          </span>
          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-[#DFD2BC] bg-[#F3EAD9]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#524A42] tabular-nums sm:px-3 sm:py-1 sm:text-xs">
            Nền tảng: {coreMasteredCount}/{characters.length} ({corePct}%)
          </span>
          <span className="hidden items-center whitespace-nowrap rounded-full border border-[#0F766E]/30 bg-[#E6F4F1] px-3 py-1 text-xs font-semibold text-[#0F766E] tabular-nums sm:inline-flex">
            Tổng đã thuộc: {totalMasteredAll}/{totalRoadmapChars.toLocaleString('vi-VN')} chữ
          </span>
          {dueReviewCharSymbols.length > 0 && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309] tabular-nums sm:px-3 sm:py-1 sm:text-xs">
              <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{dueReviewCharSymbols.length} cần ôn</span>
            </span>
          )}
        </div>

        <h1 className="mt-2 text-lg font-bold leading-snug tracking-tight text-[#1C1917] sm:mt-2.5 sm:text-2xl">
          Học chữ theo lộ trình 30 ngày &amp; 4 Chặng (200 → 2.500 chữ)
        </h1>
        <p className="mt-1 hidden max-w-[70ch] text-sm leading-relaxed text-[#524A42] sm:block">
          <strong className="text-[#B91C1C]">30 ngày nắm 200 chữ nền móng &amp; giao tiếp sinh tồn</strong>, sau đó mở rộng mượt mà qua <strong className="text-[#0F766E]">Chặng 2 (+400)</strong>,{' '}
          <strong className="text-[#1C1917]">Chặng 3 (+600)</strong> và{' '}
          <strong className="text-[#1C1917]">Chặng 4 (+1.300)</strong> cùng lịch ôn SM-2 đồng bộ toàn bộ 2.500 chữ.
        </p>

        {/* Compact Progress Rail + Action Row */}
        <div className="mt-3 flex flex-col gap-2.5 sm:mt-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStartLesson(nextRecommended)}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold leading-snug text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#991B1B] sm:w-auto sm:px-5 sm:text-sm"
            >
              <span>
                {dueReviewCharSymbols.length > 0
                  ? `Ôn bài đến hạn (Chữ ${nextRecommended})`
                  : `Học ngay Ngày ${nextRecommendedDay} (Chữ ${nextRecommended})`}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            {onOpenFlashcards && (
              <button
                type="button"
                onClick={onOpenFlashcards}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#B45309]/40 bg-[#FFFBEB] px-4 py-2 text-xs font-semibold text-[#B45309] transition-colors hover:bg-[#FEF3C7] sm:w-auto sm:text-sm"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {dueReviewCharSymbols.length > 0
                    ? `Ôn nhanh Flashcard (${dueReviewCharSymbols.length})`
                    : 'Ôn nhanh Flashcard'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('composer')}
              className="hidden min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F3EAD9] sm:inline-flex"
            >
              <Layers className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span>Ghép chữ</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('boost')}
              className="hidden min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#E6F4F1] px-4 py-2 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#D5ECE7] sm:inline-flex"
            >
              <MessageSquareQuote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Ghép câu</span>
            </button>
          </div>

          <div className="w-full sm:w-48 sm:shrink-0">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#766B60] tabular-nums">
              <span>Tiến độ 30 ngày gốc</span>
              <span>
                {completedDaysCount}/{curriculumDays.length || 30} ngày
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5D5]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#B91C1C] to-[#0F766E] transition-all duration-500"
                style={{ width: `${Math.max(corePct, coreMasteredCount > 0 ? 5 : 0)}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4 Stage Buttons + Mode Switch (Zero cramped text on mobile, clean 4-col on desktop) */}
      <section aria-labelledby="study-plan-heading" className="space-y-3 sm:space-y-4">
        <div className="ancient-card-soft rounded-2xl p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="study-plan-heading"
              className="text-sm font-bold leading-snug text-[#1C1917] sm:text-base"
            >
              Chọn Giai Đoạn Học Chữ
            </h2>
            <div
              className="grid w-full grid-cols-3 gap-0.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] p-0.5 sm:inline-flex sm:w-auto sm:gap-1"
              role="tablist"
              aria-label="Chế độ xem Học chữ"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'stage'}
                onClick={() => {
                  setMode('stage');
                  setWriterChar(null);
                  setDayPickerOpen(false);
                  setTopicPickerOpen(false);
                }}
                className={`inline-flex min-h-[36px] min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors sm:min-h-[34px] sm:px-3 sm:text-xs ${
                  mode === 'stage'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/65'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Theo chặng</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'browse'}
                onClick={() => {
                  setMode('browse');
                  setWriterChar(null);
                  setDayPickerOpen(false);
                  setTopicPickerOpen(false);
                }}
                className={`inline-flex min-h-[36px] min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors sm:min-h-[34px] sm:px-3 sm:text-xs ${
                  mode === 'browse'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/65'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap sm:hidden">Tra cứu</span>
                <span className="hidden whitespace-nowrap sm:inline">
                  Tra cứu ({characters.length} chữ)
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'roadmap'}
                onClick={() => {
                  setMode('roadmap');
                  setWriterChar(null);
                  setDayPickerOpen(false);
                  setTopicPickerOpen(false);
                }}
                className={`inline-flex min-h-[36px] min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors sm:min-h-[34px] sm:px-3 sm:text-xs ${
                  mode === 'roadmap'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/65'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap sm:hidden">Lộ trình</span>
                <span className="hidden whitespace-nowrap sm:inline">Lộ trình 2.500</span>
              </button>
            </div>
          </div>

          {/* 4 Stage Selector Buttons */}
          {mode === 'stage' && (
            <div
              role="tablist"
              aria-label="4 chặng lộ trình học chữ"
              className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {STAGE_BUTTONS.map((st) => {
                const isSelected = activeStage === st.stage;
                const pct = st.total > 0 ? Math.round((st.mastered / st.total) * 100) : 0;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSwitchStage(st.stage)}
                    className={`flex min-h-[64px] min-w-0 flex-col justify-between rounded-xl border px-2.5 py-2 text-left transition-all sm:min-h-[68px] sm:px-3 sm:py-2.5 ${
                      isSelected
                        ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FFFFFF] shadow-xs'
                        : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:border-[#C8AE86] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    <div className="w-full min-w-0">
                      <span className="block text-xs font-bold leading-tight">
                        {st.shortLabel}
                      </span>
                      <span
                        className={`mt-0.5 block text-[10.5px] leading-snug sm:text-[11px] ${
                          isSelected ? 'text-[#FAF6EE]/90' : 'text-[#766B60]'
                        }`}
                      >
                        {st.subLabel}
                      </span>
                    </div>
                    <div className="mt-1.5 flex w-full items-center gap-2">
                      <div
                        className={`h-1.5 min-w-0 flex-1 overflow-hidden rounded-full ${
                          isSelected ? 'bg-[#FFFFFF]/25' : 'bg-[#EFE5D5]'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            isSelected ? 'bg-[#FFFFFF]' : 'bg-[#0F766E]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`shrink-0 text-[10px] font-bold leading-none tabular-nums ${
                          isSelected ? 'text-[#FFFFFF]' : 'text-[#0F766E]'
                        }`}
                      >
                        {st.mastered}/{st.total}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Quick Writer Drawer for Stage 2 / 3 / 4 characters */}
        {writerChar && (
          <div ref={writerAnchorRef} className="scroll-mt-16">
            <QuickCharWriterCard
              char={writerChar}
              sentenceChars={[writerChar]}
              coreEntry={charBySymbol.get(writerChar)}
              boostEntry={boostByChar.get(writerChar)}
              expansionEntry={expansionByChar.get(writerChar)}
              progressItem={progress[writerChar]}
              onWritingComplete={onWritingComplete}
              onToggleMastered={onToggleMastered}
              onOpenStudio={onStartLesson}
              onClose={() => setWriterChar(null)}
            />
          </div>
        )}

        {/* STAGE 1: 30-DAY CORE CURRICULUM WITH COLLAPSIBLE "XỔ BẢNG" DAY PICKER */}
        {mode === 'stage' && activeStage === 1 && curriculumDays.length > 0 && activeDayMeta && (
          <div className="space-y-3.5 sm:space-y-4">
            {/* Compact Collapsible Day Dropdown Trigger Bar (CLOSED by default!) */}
            <div className="ancient-card-soft rounded-2xl p-2.5 sm:p-3.5">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={activeDayMeta.day <= 1}
                  onClick={() => onSelectDay(Math.max(1, activeDayMeta.day - 1))}
                  aria-label="Ngày học trước"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setDayPickerOpen((prev) => !prev)}
                  aria-expanded={dayPickerOpen}
                  aria-controls="home-day-picker-panel"
                  className="flex min-h-[46px] min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-[#C8AE86] bg-[#FFFDF9] px-3 py-2 text-left shadow-2xs transition-colors hover:bg-[#FAF6EE]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="whitespace-nowrap rounded-md bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] font-bold text-[#B91C1C] tabular-nums">
                        Ngày {activeDayMeta.day}/{curriculumDays.length}
                      </span>
                      {activeDayProgress && (
                        <span className="whitespace-nowrap text-[11px] font-semibold text-[#0F766E] tabular-nums">
                          {activeDayProgress.mastered}/{activeDayProgress.total} thuộc
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-[#1C1917] sm:line-clamp-1 sm:text-sm">
                      {activeDayMeta.title_vi}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FAF6EE] px-2 py-1 text-[11px] font-semibold text-[#524A42]">
                    <span className="hidden sm:inline">Chọn ngày</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        dayPickerOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={activeDayMeta.day >= curriculumDays.length}
                  onClick={() => onSelectDay(Math.min(curriculumDays.length, activeDayMeta.day + 1))}
                  aria-label="Ngày học tiếp theo"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Collapsible Day Table ("Xổ bảng chọn ngày") — only mounted/shown when user opens it */}
              {dayPickerOpen && (
                <div
                  id="home-day-picker-panel"
                  className="mt-3 border-t border-[#DFD2BC] pt-3"
                >
                  {curriculumWeeks.length > 0 && (
                    <div
                      className="mb-2.5 flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Lọc theo tuần"
                    >
                      <button
                        type="button"
                        aria-pressed={selectedWeekFilter === 'all'}
                        onClick={() => setSelectedWeekFilter('all')}
                        className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                          selectedWeekFilter === 'all'
                            ? 'bg-[#B91C1C] text-[#FFFFFF]'
                            : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                        }`}
                      >
                        Tất cả 30 ngày
                      </button>
                      {curriculumWeeks.map((w) => {
                        const isWeekActive = selectedWeekFilter === w.week;
                        return (
                          <button
                            key={w.week}
                            type="button"
                            aria-pressed={isWeekActive}
                            onClick={() => {
                              setSelectedWeekFilter(w.week);
                              if (activeDayMeta.week !== w.week) {
                                onSelectDay(w.day_range[0]);
                              }
                            }}
                            className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                              isWeekActive
                                ? 'bg-[#B91C1C] text-[#FFFFFF]'
                                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                            }`}
                          >
                            {w.badge_vi}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div
                    className="grid grid-cols-4 gap-1.5 min-[400px]:grid-cols-5 sm:grid-cols-6 lg:grid-cols-10"
                    role="group"
                    aria-label="Danh sách 30 ngày học chữ"
                  >
                    {visibleDayButtons.map((d) => {
                      const prog = getDayProgress(d, progress);
                      const isActive = d.day === activeDayMeta.day;
                      return (
                        <button
                          key={d.day}
                          type="button"
                          aria-pressed={isActive}
                          aria-label={`Ngày ${d.day}: ${d.title_vi}`}
                          onClick={() => {
                            onSelectDay(d.day);
                            setDayPickerOpen(false);
                          }}
                          className={`flex min-h-[46px] min-w-0 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-all ${
                            isActive
                              ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FFFFFF] shadow-xs'
                              : prog.completed
                                ? 'border-[#0F766E]/45 bg-[#E6F4F1] text-[#0F766E] hover:border-[#0F766E]'
                                : prog.mastered > 0
                                  ? 'border-[#C8AE86] bg-[#FFF8EB] text-[#1C1917] hover:border-[#B91C1C]/60'
                                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:border-[#C8AE86] hover:bg-[#FAF6EE]'
                          }`}
                        >
                          <span className="whitespace-nowrap text-[11px] font-bold leading-none">
                            Ngày {d.day}
                          </span>
                          <span
                            className={`mt-1 inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold leading-none tabular-nums ${
                              isActive
                                ? 'text-[#FAF6EE]/90'
                                : prog.completed
                                  ? 'text-[#0F766E]'
                                  : 'text-[#766B60]'
                            }`}
                          >
                            {prog.completed ? (
                              <>
                                <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>Xong</span>
                              </>
                            ) : (
                              <span>
                                {prog.mastered}/{prog.total}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeWeekMeta && (
                    <p className="mt-2.5 border-t border-[#DFD2BC]/75 pt-2 text-xs leading-relaxed text-[#524A42]">
                      <strong className="text-[#1C1917]">
                        {activeWeekMeta.badge_vi} — {activeWeekMeta.title_vi}:
                      </strong>{' '}
                      {activeWeekMeta.goal_vi}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Active Day Study Panel — immediately prominent above the fold! */}
            <div
              className="ancient-card rounded-2xl p-3.5 sm:p-6"
              data-testid={`day-panel-${activeDayMeta.day}`}
            >
              <div className="border-b border-[#EFE5D5] pb-3 sm:pb-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C] tabular-nums">
                      Ngày {activeDayMeta.day} / {curriculumDays.length}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#524A42] tabular-nums">
                      {activeDayEntries.length} chữ mới
                    </span>
                  </div>

                  {activeDayProgress && (
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums sm:px-3 sm:py-1 sm:text-xs ${
                        activeDayProgress.completed
                          ? 'border-[#0F766E]/40 bg-[#E6F4F1] text-[#0F766E]'
                          : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42]'
                      }`}
                    >
                      Đã thuộc {activeDayProgress.mastered}/{activeDayProgress.total} chữ
                    </span>
                  )}
                </div>

                {activeDayMeta.theme_vi && (
                  <p className="mt-1.5 text-[11px] font-medium leading-snug text-[#766B60] sm:text-xs">
                    {activeDayMeta.theme_vi}
                  </p>
                )}

                <h3 className="mt-1 text-base font-bold leading-snug text-[#1C1917] sm:text-xl">
                  Ngày {activeDayMeta.day} · {activeDayMeta.title_vi}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#524A42] sm:text-sm">
                  <strong className="text-[#0F766E]">Mục tiêu giao tiếp:</strong>{' '}
                  {activeDayMeta.goal_vi}
                </p>
              </div>

              {/* Method Guide */}
              <div className="mt-3 rounded-xl border border-[#DFD2BC]/85 bg-[#FAF6EE]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#524A42] sm:mt-4 sm:px-4 sm:py-3 sm:text-sm">
                <strong className="font-bold text-[#0F766E]">
                  Cách học &amp; ghép chữ Ngày {activeDayMeta.day}:
                </strong>{' '}
                {activeDayMeta.method_guide_vi}
              </div>

              {/* Character Cards for Active Day — 1-col at <=349px, crisp 2-col on mobile, 3-col tablet, 4-col desktop */}
              <div className="mt-3.5 grid grid-cols-1 gap-2.5 min-[350px]:grid-cols-2 sm:mt-4 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
                {activeDayEntries.map((entry) => renderCharacterCard(entry, false))}
              </div>

              {/* Practical Daily Dialogues for Active Day */}
              {activeDayMeta.dialogues && activeDayMeta.dialogues.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/75 p-3.5 sm:mt-5 sm:p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
                    <MessageSquareQuote className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Mẫu câu giao tiếp ứng dụng Ngày {activeDayMeta.day}</span>
                  </div>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                    {activeDayMeta.dialogues.map((dlg, idx) => (
                      <div
                        key={`day-${activeDayMeta.day}-dlg-${idx}`}
                        className="flex min-w-0 flex-col justify-between rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-hanzi text-lg font-medium leading-snug text-[#1C1917]">
                              {dlg.zh}
                            </p>
                            <p className="font-formula mt-0.5 text-xs font-semibold text-[#0F766E]">
                              {dlg.pinyin}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const res = speakMandarin(dlg.zh, 0.9, () => setAudioNotice(''));
                              setAudioNotice(res.messageVi);
                            }}
                            aria-label={`Nghe tiếng Trung câu ${dlg.zh}`}
                            title="Nghe phát âm tiếng Trung"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FAF6EE] text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs font-semibold text-[#1C1917]">
                          {dlg.meaning_vi}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#524A42]">
                          {dlg.note_vi}
                        </p>
                      </div>
                    ))}
                  </div>
                  <AudioStatusBanner message={audioNotice} onDismiss={() => setAudioNotice('')} />
                </div>
              )}

              {/* Day Navigation Footer — clean full-width primary CTA + balanced prev/next on mobile */}
              <div className="mt-4 flex flex-col gap-2 border-t border-[#EFE5D5] pt-3.5 sm:mt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-4">
                <button
                  type="button"
                  onClick={() => onStartLesson(firstUnmasteredOfActiveDay)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-2xs transition-colors hover:bg-[#991B1B] sm:order-2 sm:min-h-[40px] sm:w-auto sm:text-sm"
                >
                  <span>
                    Mở Thẻ chữ Ngày {activeDayMeta.day} ({firstUnmasteredOfActiveDay})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>

                <div className="grid grid-cols-2 gap-2 sm:contents">
                  <button
                    type="button"
                    disabled={activeDayMeta.day <= 1}
                    onClick={() => onSelectDay(Math.max(1, activeDayMeta.day - 1))}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-45 sm:order-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Ngày {Math.max(1, activeDayMeta.day - 1)}</span>
                  </button>

                  <button
                    type="button"
                    disabled={activeDayMeta.day >= curriculumDays.length}
                    onClick={() => onSelectDay(Math.min(curriculumDays.length, activeDayMeta.day + 1))}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-45 sm:order-3"
                  >
                    <span>Ngày {Math.min(curriculumDays.length, activeDayMeta.day + 1)}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAGES 2, 3, 4: COLLAPSIBLE TOPIC DROPDOWN ("XỔ BẢNG CHỌN CHỦ ĐỀ") + CHARACTER CARDS */}
        {mode === 'stage' && activeStage !== 1 && (
          <div className="space-y-3.5 sm:space-y-4" data-testid={`stage-panel-${activeStage}`}>
            {activeStageTopic && (
              <div className="ancient-card-soft rounded-2xl p-2.5 sm:p-3.5">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    disabled={activeStageTopicIndex <= 0}
                    onClick={() => {
                      const prev = activeStageTopics[Math.max(0, activeStageTopicIndex - 1)];
                      if (prev) handleSelectStageTopic(activeStage, prev.id);
                    }}
                    aria-label="Chủ đề trước"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setTopicPickerOpen((prev) => !prev)}
                    aria-expanded={topicPickerOpen}
                    aria-controls="home-topic-picker-panel"
                    className="flex min-h-[46px] min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-[#C8AE86] bg-[#FFFDF9] px-3 py-2 text-left shadow-2xs transition-colors hover:bg-[#FAF6EE]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="whitespace-nowrap rounded-md bg-[#E6F4F1] px-1.5 py-0.5 text-[11px] font-bold text-[#0F766E] tabular-nums">
                          Chặng {activeStage} · Chủ đề {activeStageTopic.order}/
                          {activeStageTopics.length}
                        </span>
                        <span className="whitespace-nowrap text-[11px] font-semibold text-[#766B60] tabular-nums">
                          {activeStageTopic.char_count} chữ
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-[#1C1917] sm:line-clamp-1 sm:text-sm">
                        {activeStageTopic.title_vi}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FAF6EE] px-2 py-1 text-[11px] font-semibold text-[#524A42]">
                      <span className="hidden sm:inline">Chọn chủ đề</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          topicPickerOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={activeStageTopicIndex >= activeStageTopics.length - 1}
                    onClick={() => {
                      const next =
                        activeStageTopics[
                          Math.min(activeStageTopics.length - 1, activeStageTopicIndex + 1)
                        ];
                      if (next) handleSelectStageTopic(activeStage, next.id);
                    }}
                    aria-label="Chủ đề tiếp theo"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] transition-colors hover:bg-[#FAF6EE] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Collapsible Topic Grid */}
                {topicPickerOpen && (
                  <div
                    id="home-topic-picker-panel"
                    role="group"
                    aria-label={`Danh sách chủ đề Chặng ${activeStage}`}
                    className="mt-3 grid grid-cols-1 gap-1.5 border-t border-[#DFD2BC] pt-3 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {activeStageTopics.map((t) => {
                      const isSelected = t.id === activeStageTopic.id;
                      const done = t.chars.filter((ch) => progress[ch]?.mastered).length;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectStageTopic(activeStage, t.id)}
                          className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                            isSelected
                              ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FFFFFF]'
                              : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:border-[#C8AE86]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-bold leading-snug sm:truncate">
                              {t.order}. {t.title_vi}
                            </p>
                            <p
                              className={`mt-0.5 text-[10px] tabular-nums ${
                                isSelected ? 'text-[#FAF6EE]/85' : 'text-[#766B60]'
                              }`}
                            >
                              {t.char_count} chữ
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                              isSelected
                                ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]'
                                : 'bg-[#E6F4F1] text-[#0F766E]'
                            }`}
                          >
                            {done}/{t.char_count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <AudioStatusBanner message={audioNotice} onDismiss={() => setAudioNotice('')} />

            {isCurrentWaveLoading ? (
              <div className="ancient-card flex items-center justify-center gap-2 rounded-2xl p-8 text-sm font-medium text-[#524A42]">
                <Loader2 className="h-4 w-4 animate-spin text-[#B91C1C]" aria-hidden="true" />
                <span>Đang tải kho chữ Chặng {activeStage}...</span>
              </div>
            ) : currentWaveError && activeStageEntries.length === 0 && (activeStage === 3 || activeStage === 4) ? (
              <div
                role="alert"
                className="ancient-card rounded-2xl border-[#B91C1C]/35 bg-[#FEF2F2]/90 p-6 text-center"
              >
                <p className="text-sm font-bold text-[#B91C1C]">
                  Không thể tải kho chữ Chặng {activeStage}
                </p>
                <p className="mt-1 text-xs text-[#524A42]">{currentWaveError}</p>
                <button
                  type="button"
                  onClick={() => onEnsureWaveLoaded(activeStage)}
                  className="mt-3 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                >
                  Thử tải lại Chặng {activeStage}
                </button>
              </div>
            ) : (
              <div className="ancient-card rounded-2xl p-3.5 sm:p-5">
                {activeStageTopic && (
                  <div className="mb-3.5 border-b border-[#EFE5D5] pb-3">
                    <h3 className="text-base font-bold text-[#1C1917] sm:text-lg">
                      {activeStageTopic.order}. {activeStageTopic.title_vi}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#524A42] sm:text-sm">
                      {activeStageTopic.goal_vi}
                    </p>
                    {activeStage === 4 && activeStageEntries.length > 10 && (
                      <div
                        className="mt-3 flex flex-wrap items-center gap-1.5"
                        role="group"
                        aria-label="Chia nhịp học theo ngày (10 chữ/ngày)"
                        data-testid="wave4-daily-pacing"
                      >
                        <span className="text-[11px] font-bold text-[#0F766E]">
                          Nhịp 10 chữ/ngày:
                        </span>
                        {Array.from(
                          { length: Math.ceil(activeStageEntries.length / 10) },
                          (_, i) => i + 1,
                        ).map((dayIdx) => {
                          const isDayActive = wave4DayBatch === dayIdx;
                          return (
                            <button
                              key={`w4-day-${dayIdx}`}
                              type="button"
                              aria-pressed={isDayActive}
                              onClick={() => setWave4DayBatch(dayIdx)}
                              className={`min-h-[30px] rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                isDayActive
                                  ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                              }`}
                            >
                              Ngày {dayIdx}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={wave4DayBatch === 'all'}
                          onClick={() => setWave4DayBatch('all')}
                          className={`min-h-[30px] rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            wave4DayBatch === 'all'
                              ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FFFFFF]'
                              : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]'
                          }`}
                        >
                          Tất cả ({activeStageEntries.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(() => {
                  const isWave4Daily = activeStage === 4 && wave4DayBatch !== 'all';
                  const displayedEntries = isWave4Daily
                    ? activeStageEntries.slice(
                        (wave4DayBatch - 1) * 10,
                        wave4DayBatch * 10,
                      )
                    : activeStageEntries.slice(0, stageCharLimit);
                  return (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {displayedEntries.map((entry) => renderExpansionCard(entry))}
                      </div>

                      {!isWave4Daily && stageCharLimit < activeStageEntries.length && (
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setStageCharLimit((n) => n + 24)}
                            className="inline-flex min-h-[40px] items-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF6EE]"
                          >
                            Xem thêm 24 chữ ({activeStageEntries.length - stageCharLimit} chữ còn
                            lại)
                          </button>
                          <button
                            type="button"
                            onClick={() => setStageCharLimit(activeStageEntries.length)}
                            className="inline-flex min-h-[40px] items-center rounded-xl bg-[#FAF6EE] px-4 py-2 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
                          >
                            Hiện tất cả ({activeStageEntries.length})
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* BROWSE & SEARCH MODE (Core 200 or Full 2,500 Chars) */}
        {mode === 'browse' && (
          <div className="space-y-3.5 sm:space-y-4">
            <div className="ancient-card-soft space-y-2.5 rounded-2xl p-3.5 sm:p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#766B60]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setBrowseLimit(36);
                    }}
                    aria-label={
                      browseStageScope === 'core'
                        ? 'Tìm kiếm trong 200 chữ Hán'
                        : 'Tìm kiếm trong toàn bộ 2.500 chữ Hán'
                    }
                    placeholder="Tìm chữ Hán (好), Pinyin (hao), Hán-Việt, nghĩa..."
                    className="min-h-[42px] w-full rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] py-2 pr-10 pl-10 text-sm text-[#1C1917] placeholder:text-[#766B60] focus:border-[#B91C1C] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#766B60] hover:bg-[#F3EAD9]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="grid w-full grid-cols-2 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-1 sm:inline-flex sm:w-auto sm:shrink-0">
                  <button
                    type="button"
                    aria-pressed={browseStageScope === 'core'}
                    onClick={() => {
                      setBrowseStageScope('core');
                      setBrowseLimit(36);
                    }}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      browseStageScope === 'core'
                        ? 'bg-[#B91C1C] text-[#FFFFFF]'
                        : 'text-[#524A42] hover:text-[#1C1917]'
                    }`}
                  >
                    Chặng 1 ({characters.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={browseStageScope === 'all'}
                    onClick={() => {
                      setBrowseStageScope('all');
                      if (browseFilter !== 'unmastered' && browseFilter !== 'due') {
                        setBrowseFilter('all');
                      }
                      setBrowseLimit(36);
                    }}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      browseStageScope === 'all'
                        ? 'bg-[#0F766E] text-[#FFFFFF]'
                        : 'text-[#524A42] hover:text-[#1C1917]'
                    }`}
                  >
                    Toàn bộ ({totalRoadmapChars.toLocaleString('vi-VN')})
                  </button>
                </div>
              </div>

              {browseStageScope === 'core' ? (
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Lọc nhóm chữ"
                >
                  {BROWSE_FILTERS.map((f) => {
                    const active = browseFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setBrowseFilter(f.id);
                          setBrowseLimit(36);
                        }}
                        className={`inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold leading-none transition-colors ${
                          active
                            ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-2xs'
                            : 'border border-[#DFD2BC] bg-[#FFFDF9]/90 text-[#524A42] hover:bg-[#F3EAD9]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Lọc toàn bộ 2.500 chữ"
                >
                  {(
                    [
                      { id: 'all', label: 'Tất cả 2.500 chữ' },
                      { id: 'unmastered', label: 'Chưa thuộc' },
                      { id: 'due', label: `Đến hạn SM-2 (${dueReviewCharSymbols.length})` },
                    ] as const
                  ).map((f) => {
                    const active = browseFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setBrowseFilter(f.id);
                          setBrowseLimit(36);
                        }}
                        className={`inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold leading-none transition-colors ${
                          active
                            ? 'bg-[#0F766E] text-[#FFFFFF] shadow-2xs'
                            : 'border border-[#DFD2BC] bg-[#FFFDF9]/90 text-[#524A42] hover:bg-[#F3EAD9]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Option 7A: Non-destructive HSK 1-6 filter across Core / 2,500 chars */}
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Lọc theo cấp HSK"
                data-testid="hsk-filter-strip"
              >
                <span className="mr-0.5 text-[11px] font-bold uppercase tracking-wide text-[#766B60]">
                  HSK:
                </span>
                {(['all', 1, 2, 3, 4, 5, 6] as const).map((lv) => {
                  const active = hskFilter === lv;
                  return (
                    <button
                      key={`hsk-${lv}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setHskFilter(lv);
                        setBrowseLimit(36);
                        if (browseStageScope === 'all' && typeof lv === 'number' && lv >= 3) {
                          onEnsureWaveLoaded?.(3);
                          if (lv >= 4) {
                            onEnsureWaveLoaded?.(4);
                          }
                        }
                      }}
                      className={`inline-flex min-h-[30px] shrink-0 items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[#B45309] bg-[#B45309] text-[#FFFFFF]'
                          : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                      }`}
                    >
                      {lv === 'all' ? 'Tất cả HSK' : `HSK ${lv}`}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs font-medium text-[#766B60]">
                {browseStageScope === 'core'
                  ? `Đang hiển thị ${Math.min(browseLimit, filteredBrowseCharacters.length)} / ${filteredBrowseCharacters.length} chữ nền tảng.`
                  : `Khớp ${filteredBrowseCharacters.length} chữ nền tảng + ${filteredExpansionBrowse.length} chữ mở rộng (Chặng 2–4).`}
              </p>

              {browseStageScope === 'all' && (waveLoading[3] || waveLoading[4]) && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang tải thêm kho chữ Chặng 3–4 để tra cứu đầy đủ 2.500 chữ...</span>
                </p>
              )}

              {browseStageScope === 'all' && (waveErrors[3] || waveErrors[4]) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                >
                  <span>
                    Chưa tải được một phần Chặng 3–4 ({waveErrors[3] ?? waveErrors[4]}).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (waveErrors[3]) onEnsureWaveLoaded(3);
                      if (waveErrors[4]) onEnsureWaveLoaded(4);
                    }}
                    className="rounded-lg bg-[#B91C1C] px-3 py-1 text-[11px] font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                  >
                    Thử tải lại
                  </button>
                </div>
              )}
            </div>

            {filteredBrowseCharacters.length === 0 && filteredExpansionBrowse.length === 0 ? (
              <div className="ancient-card rounded-2xl p-8 text-center">
                <p className="text-sm font-semibold text-[#524A42]">
                  Không tìm thấy chữ nào khớp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setBrowseFilter('all');
                  }}
                  className="mt-3 inline-flex min-h-[38px] items-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-4 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <>
                {filteredBrowseCharacters.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 min-[350px]:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
                    {filteredBrowseCharacters
                      .slice(0, browseLimit)
                      .map((entry) => renderCharacterCard(entry, true))}
                  </div>
                )}

                {browseStageScope === 'all' && filteredExpansionBrowse.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                      Kho chữ Mở rộng Chặng 2 · 3 · 4 ({filteredExpansionBrowse.length} chữ khớp)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {filteredExpansionBrowse
                        .slice(0, browseLimit)
                        .map((entry) => renderExpansionCard(entry))}
                    </div>
                  </div>
                )}

                {(browseLimit < filteredBrowseCharacters.length ||
                  browseLimit < filteredExpansionBrowse.length) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setBrowseLimit((prev) => prev + 36)}
                      className="inline-flex min-h-[40px] items-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF6EE]"
                    >
                      Xem thêm 36 chữ
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ROADMAP MODE: 200 -> 2.500 FLUENCY ROADMAP, PACE CALCULATOR & 10-TOPIC PROGRESS */}
        {mode === 'roadmap' && roadmap && (
          <div data-testid="fluency-roadmap-panel" className="space-y-4 sm:space-y-5">
            <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
              <div className="flex flex-col gap-1.5">
                <h3 className="text-base font-bold leading-snug text-[#1C1917] sm:text-xl">
                  Tổng Lộ Trình Thành Thạo Giao Tiếp Đời Sống (200 → 2.500 Chữ)
                </h3>
                <p className="text-xs leading-relaxed text-[#524A42] sm:text-sm">
                  {roadmap.summary_vi}
                </p>
              </div>

              {/* Pace Calculator for fast vs steady learners */}
              <div className="mt-4 rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-3.5 sm:p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  Máy Tính Tốc Độ Cho Người Học Nhanh ({totalMasteredAll}/
                  {totalRoadmapChars.toLocaleString('vi-VN')} chữ đã thuộc)
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 sm:gap-2">
                  {roadmap.pace_profiles.map((p) => {
                    const active = activePace?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedPaceId(p.id)}
                        className={`min-h-[40px] rounded-xl px-3 py-1.5 text-left text-xs transition-all ${
                          active
                            ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-xs'
                            : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
                        }`}
                      >
                        <span className="block font-bold">{p.label_vi}</span>
                        <span
                          className={`block text-[11px] ${
                            active ? 'text-[#FAF6EE]/90' : 'text-[#766B60]'
                          }`}
                        >
                          {p.chars_per_day} chữ/ngày · {p.minutes_per_day}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activePace && (
                  <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#DFD2BC] pt-3 sm:grid-cols-3">
                    {[
                      { label: 'Mốc 600 chữ (Đời sống 80%)', target: 600 },
                      { label: 'Mốc 1.200 chữ (Tự lập 91%)', target: 1200 },
                      { label: 'Mốc 2.500 chữ (Thành thạo 98%)', target: 2500 },
                    ].map((m) => {
                      const remaining = Math.max(0, m.target - totalMasteredAll);
                      const daysNeeded = Math.ceil(remaining / activePace.chars_per_day);
                      return (
                        <div
                          key={m.target}
                          className="rounded-xl border border-[#EFE5D5] bg-[#FFFDF9] p-3"
                        >
                          <p className="text-[11px] font-semibold text-[#766B60]">{m.label}</p>
                          <p className="mt-0.5 text-base font-bold text-[#1C1917]">
                            ~{daysNeeded} ngày
                          </p>
                          <p className="text-[11px] text-[#0F766E]">
                            Còn {remaining} chữ ({activePace.chars_per_day} chữ/ngày)
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4-Stage Milestone Cards — direct jump inside Học chữ */}
              <div className="mt-5 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                {roadmap.stages.map((st) => {
                  const isLive = st.status === 'live';
                  const stageNum = Math.min(4, Math.max(1, st.tier)) as RoadmapStageNumber;
                  const stageDone =
                    stageNum === 1
                      ? coreMasteredCount
                      : stageNum === 2
                        ? wave2Mastered
                        : stageNum === 3
                          ? wave3Mastered
                          : wave4Mastered;
                  const stagePct = Math.round((stageDone / Math.max(1, st.target_chars)) * 100);
                  return (
                    <article
                      key={st.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 sm:p-5 ${
                        isLive
                          ? 'border-[#0F766E]/35 bg-[#FFFDF9]'
                          : 'border-[#DFD2BC] bg-[#FAF6EE]/80'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isLive
                                ? 'bg-[#E6F4F1] text-[#0F766E]'
                                : 'bg-[#F3EAD9] text-[#524A42]'
                            }`}
                          >
                            {st.badge_vi}
                          </span>
                          <span className="text-xs font-bold text-[#B91C1C]">
                            Phủ ~{st.coverage_pct}% · {st.hsk_band}
                          </span>
                        </div>
                        <h4 className="mt-2 text-base font-bold text-[#1C1917]">{st.title_vi}</h4>

                        <div className="mt-2.5">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#524A42]">
                            <span>Tiến độ Chặng {stageNum}</span>
                            <span className="text-[#0F766E] tabular-nums">
                              {stageDone}/{st.target_chars} chữ ({stagePct}%)
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5D5]">
                            <div
                              className="h-full rounded-full bg-[#0F766E] transition-all"
                              style={{ width: `${stagePct}%` }}
                            />
                          </div>
                        </div>

                        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#524A42]">
                          {st.skills_unlocked_vi.map((sk, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <Sparkles
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]"
                                aria-hidden="true"
                              />
                              <span>{sk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE5D5] pt-2.5">
                        <span className="text-[11px] font-semibold text-[#766B60]">
                          {st.app_location_vi}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSwitchStage(stageNum)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#B91C1C] px-3 py-1 text-[11px] font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                        >
                          <span>Học Chặng {stageNum}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 10-Topic Live Mastery Grid (Stage 2) */}
            <section className="ancient-card-soft rounded-2xl p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1C1917] sm:text-base">
                  Tiến Độ Theo 10 Chủ Đề Đời Sống (Chạm để nhảy thẳng vào học chủ đề đó)
                </h3>
                <span className="text-xs font-semibold text-[#524A42] tabular-nums">
                  {wave2Mastered}/{boost.vocab.length} chữ Chặng 2
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 min-[350px]:grid-cols-2 sm:gap-2.5 md:grid-cols-3 lg:grid-cols-5">
                {boost.topics.map((t) => {
                  const done = t.chars.filter((ch) => progress[ch]?.mastered).length;
                  const topicPct = Math.round((done / Math.max(1, t.char_count)) * 100);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTopicByStage((prev) => ({ ...prev, 2: t.id }));
                        setTopicPickerOpen(false);
                        setStageCharLimit(24);
                        setWriterChar(null);
                        setMode('stage');
                        onSelectStage(2);
                      }}
                      className="rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3 text-left transition-all hover:border-[#0F766E]"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-[#B91C1C]">Chủ đề {t.order}</span>
                        <span className="text-[#0F766E]">
                          {done}/{t.char_count}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-3 text-xs font-semibold leading-snug text-[#1C1917]">
                        {t.title_vi}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5D5]">
                        <div
                          className="h-full rounded-full bg-[#0F766E]"
                          style={{ width: `${topicPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('boost')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
                >
                  <MessageSquareQuote className="h-4 w-4" aria-hidden="true" />
                  <span>Mở Xưởng Ghép Câu</span>
                </button>
              </div>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

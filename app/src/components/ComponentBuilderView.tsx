import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Network,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  buildCompositionRecipes,
  buildExtendedCompositionRecipes,
  matchCompositionRecipe,
  resolveComposableSymbol,
} from '../lib/composition';
import {
  playSuccessChime,
  speakMandarin,
  TONE_META,
} from '../lib/tones';
import type {
  BoostVocabEntry,
  ComponentEntry,
  ComponentPosition,
  ExpansionVocabEntry,
  HanziEntry,
  PhoneticSeriesIndexEntry,
  PhoneticSeriesManifest,
  PhoneticSeriesMember,
} from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';
import {
  POSITION_SHORT_VI,
  PositionMeaningGuideAccordion,
  PositionMiniDiagram,
  SoundSimilarityBadge,
  usePhoneticSeriesEntry,
  usePhoneticSeriesManifest,
} from './PhoneticFamilyWidgets';

interface ComponentBuilderViewProps {
  characters: HanziEntry[];
  components?: ComponentEntry[];
  boostVocab?: BoostVocabEntry[];
  expansionVocab?: ExpansionVocabEntry[];
  phoneticManifest?: PhoneticSeriesManifest | null;
  onEnsureWaveLoaded?: (wave: 3 | 4) => void;
  initialPiece?: string | null;
  onOpenStudio: (char: string) => void;
  onCompositionSuccess: (char: string) => void;
}

type BuilderMode = 'workbench' | 'network';

type BuilderFamilyFilter = 'all' | 'hoi_y' | 'series_qing' | 'series_bao' | 'series_ma_ba';

const BUILDER_FILTERS: { id: BuilderFamilyFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả công thức' },
  { id: 'hoi_y', label: 'Hội ý (Ghép nghĩa)' },
  { id: 'series_qing', label: 'Họ Thanh (青)' },
  { id: 'series_bao', label: 'Họ Bao (包)' },
  { id: 'series_ma_ba', label: 'Họ 马 · 巴' },
];

const PIECE_HINTS: Record<string, string> = {
  日: 'Mặt trời',
  月: 'Mặt trăng',
  亻: 'Người',
  木: 'Cái cây',
  氵: 'Nước',
  青: 'qīng/qíng',
  讠: 'Lời nói',
  忄: 'Trái tim',
  米: 'Hạt gạo',
  勹: 'Bao bọc',
  巳: 'Bào thai',
  包: 'bāo/pǎo',
  饣: 'Đồ ăn',
  足: 'Bàn chân',
  '⻊': 'Bàn chân',
  '扌': 'Bàn tay',
  女: 'Phụ nữ',
  子: 'Em bé',
  口: 'Miệng',
  马: 'mǎ/mā',
  巴: 'bā/bà',
  父: 'Cha',
  门: 'Cánh cửa',
  宀: 'Mái nhà',
  '艹': 'Cây cỏ',
  广: 'Mái hiên',
  '疒': 'Giường bệnh',
  '冫': 'Băng giá',
  火: 'Lửa',
  '灬': 'Lửa đáy',
  土: 'Đất',
  目: 'Mắt',
  手: 'Bàn tay',
  心: 'Trái tim',
};

export function ComponentBuilderView({
  characters,
  components = [],
  boostVocab = [],
  expansionVocab = [],
  phoneticManifest = null,
  onEnsureWaveLoaded,
  initialPiece = null,
  onOpenStudio,
  onCompositionSuccess,
}: ComponentBuilderViewProps) {
  const [mode, setMode] = useState<BuilderMode>('workbench');
  const [composerScope, setComposerScope] = useState<'core' | 'extended'>('core');
  const [networkQuery, setNetworkQuery] = useState<string>('');
  const [networkPreset, setNetworkPreset] = useState<'all' | 'easy' | 'hsk13' | 'hsk46'>('all');
  const [positionFilter, setPositionFilter] = useState<'all' | ComponentPosition>('all');
  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [revealedQuizChars, setRevealedQuizChars] = useState<Set<string>>(() => new Set());
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('series_fang_方');
  const [networkSpeechNotice, setNetworkSpeechNotice] = useState<string>('');

  const {
    manifest: activeManifest,
    loading: networkLoading,
    error: networkError,
  } = usePhoneticSeriesManifest(phoneticManifest);

  const filteredSeries = useMemo<PhoneticSeriesIndexEntry[]>(() => {
    let list = activeManifest?.series_index ?? [];
    if (networkPreset === 'easy') {
      list = list.filter((s) => s.member_count > 0 && s.easy_count / s.member_count >= 0.45);
    } else if (networkPreset === 'hsk13') {
      list = list.filter((s) => s.hsk_min <= 3);
    } else if (networkPreset === 'hsk46') {
      list = list.filter((s) => s.hsk_max >= 4);
    }

    const q = networkQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) => {
      if (
        s.phonetic_stem.includes(q) ||
        s.stem_pinyin.toLowerCase().includes(q) ||
        s.stem_han_viet.toLowerCase().includes(q) ||
        s.stem_meaning_vi.toLowerCase().includes(q)
      ) {
        return true;
      }
      return s.member_chars.some((ch) => ch.includes(q));
    });
  }, [activeManifest, networkQuery, networkPreset]);

  const selectedSeriesMeta = useMemo<PhoneticSeriesIndexEntry | null>(() => {
    if (filteredSeries.length === 0) return null;
    return filteredSeries.find((s) => s.series_id === selectedSeriesId) ?? filteredSeries[0] ?? null;
  }, [filteredSeries, selectedSeriesId]);

  const activeSeriesId = selectedSeriesMeta?.series_id ?? '';
  useEffect(() => {
    setPositionFilter('all');
    setRevealedQuizChars(new Set());
  }, [activeSeriesId]);

  const {
    series: selectedSeries,
    loading: seriesChunkLoading,
    error: seriesChunkError,
  } = usePhoneticSeriesEntry(
    selectedSeriesMeta?.series_id ?? null,
    selectedSeriesMeta?.chunk_index ?? null,
    activeManifest,
  );

  const visibleMembers = useMemo<PhoneticSeriesMember[]>(() => {
    if (!selectedSeries) return [];
    if (positionFilter === 'all') return selectedSeries.members;
    return selectedSeries.members.filter((m) => m.semantic_position === positionFilter);
  }, [selectedSeries, positionFilter]);

  const selectedSeriesStats = useMemo(() => {
    if (!selectedSeries) {
      return { exact: 0, tone_diff: 0, near_sound: 0, drifted: 0, close: 0 };
    }
    const sc = selectedSeries.similarity_counts ?? {
      exact: selectedSeries.members.filter((m) => m.sound_similarity === 'exact').length,
      tone_diff: selectedSeries.members.filter((m) => m.sound_similarity === 'tone_diff').length,
      near_sound: selectedSeries.members.filter((m) => m.sound_similarity === 'near_sound').length,
      drifted: selectedSeries.members.filter((m) => m.sound_similarity === 'drifted').length,
    };
    return { ...sc, close: sc.exact + sc.tone_diff };
  }, [selectedSeries]);

  const handleOpenNetworkMember = (member: PhoneticSeriesMember) => {
    if ((member.wave === 3 || member.wave === 4) && onEnsureWaveLoaded) {
      onEnsureWaveLoaded(member.wave);
    }
    onOpenStudio(member.char);
  };

  const coreRecipes = useMemo(() => buildCompositionRecipes(characters), [characters]);
  const coreCharSet = useMemo(() => new Set(characters.map((c) => c.char)), [characters]);
  const extendedRecipes = useMemo(
    () => buildExtendedCompositionRecipes(boostVocab, expansionVocab, coreCharSet),
    [boostVocab, expansionVocab, coreCharSet],
  );
  const allRecipes = composerScope === 'extended' ? extendedRecipes : coreRecipes;
  const [familyFilter, setFamilyFilter] = useState<BuilderFamilyFilter>('all');

  const recipes = useMemo(() => {
    if (composerScope === 'extended' || familyFilter === 'all') return allRecipes;
    if (familyFilter === 'hoi_y') {
      return allRecipes.filter((r) => r.entry.etymology.luc_thu === 'hoi_y');
    }
    if (familyFilter === 'series_qing') {
      return allRecipes.filter((r) => r.entry.structure.phonetic_series_id === 'series_qing_青');
    }
    if (familyFilter === 'series_bao') {
      return allRecipes.filter((r) => r.entry.structure.phonetic_series_id === 'series_bao_包');
    }
    return allRecipes.filter(
      (r) =>
        r.entry.structure.phonetic_series_id === 'series_ma_马' ||
        r.entry.structure.phonetic_series_id === 'series_ba_巴',
    );
  }, [composerScope, allRecipes, familyFilter]);

  const hintBySymbol = useMemo(() => {
    const map: Record<string, string> = { ...PIECE_HINTS };
    for (const comp of components) {
      const shortName = comp.name_vi.split('(')[0]?.trim() || comp.name_vi;
      if (!map[comp.symbol]) {
        map[comp.symbol] = shortName;
      }
      for (const variant of comp.variants) {
        if (!map[variant]) {
          map[variant] = shortName;
        }
      }
    }
    for (const recipe of allRecipes) {
      for (const piece of recipe.entry.structure.components) {
        if (!map[piece.symbol]) {
          const concise = piece.meaning_or_sound_vi.split(/[,(:—]/)[0]?.trim();
          if (concise) {
            if (concise.length <= 24) {
              map[piece.symbol] = concise;
            } else {
              const cut = concise.slice(0, 24);
              const lastSpace = cut.lastIndexOf(' ');
              map[piece.symbol] = lastSpace > 8 ? cut.slice(0, lastSpace) : cut;
            }
          }
        }
      }
    }
    return map;
  }, [components, allRecipes]);

  const leftChoices = useMemo(
    () => Array.from(new Set(recipes.map((r) => r.leftSymbol))),
    [recipes],
  );
  const rightChoices = useMemo(
    () => Array.from(new Set(recipes.map((r) => r.rightSymbol))),
    [recipes],
  );

  const allComposableSet = useMemo(
    () => new Set(allRecipes.flatMap((r) => [r.leftSymbol, r.rightSymbol])),
    [allRecipes],
  );

  const resolvedInitialPiece = useMemo(() => {
    if (!initialPiece) return null;
    const meta =
      components.find((c) => c.symbol === initialPiece || c.variants.includes(initialPiece)) ?? null;
    return resolveComposableSymbol(initialPiece, meta, allComposableSet);
  }, [initialPiece, components, allComposableSet]);

  const [leftPiece, setLeftPiece] = useState<string | null>(() => {
    if (resolvedInitialPiece && allRecipes.some((r) => r.leftSymbol === resolvedInitialPiece)) {
      return resolvedInitialPiece;
    }
    if (resolvedInitialPiece && allRecipes.some((r) => r.rightSymbol === resolvedInitialPiece)) {
      const pair = allRecipes.find((r) => r.rightSymbol === resolvedInitialPiece);
      return pair?.leftSymbol ?? leftChoices[0] ?? null;
    }
    return leftChoices[0] ?? null;
  });
  const [rightPiece, setRightPiece] = useState<string | null>(() => {
    if (resolvedInitialPiece && allRecipes.some((r) => r.rightSymbol === resolvedInitialPiece)) {
      return resolvedInitialPiece;
    }
    if (resolvedInitialPiece && allRecipes.some((r) => r.leftSymbol === resolvedInitialPiece)) {
      const pair = allRecipes.find((r) => r.leftSymbol === resolvedInitialPiece);
      return pair?.rightSymbol ?? rightChoices[0] ?? null;
    }
    return rightChoices[0] ?? null;
  });
  const [speechNotice, setSpeechNotice] = useState<string>('');

  useEffect(() => {
    if (!resolvedInitialPiece) return;
    setFamilyFilter('all');
    if (allRecipes.some((r) => r.leftSymbol === resolvedInitialPiece)) {
      setLeftPiece(resolvedInitialPiece);
      const pair = allRecipes.find((r) => r.leftSymbol === resolvedInitialPiece);
      if (pair) setRightPiece(pair.rightSymbol);
    } else if (allRecipes.some((r) => r.rightSymbol === resolvedInitialPiece)) {
      setRightPiece(resolvedInitialPiece);
      const pair = allRecipes.find((r) => r.rightSymbol === resolvedInitialPiece);
      if (pair) setLeftPiece(pair.leftSymbol);
    }
  }, [resolvedInitialPiece, allRecipes]);

  const matched = useMemo(
    () => matchCompositionRecipe(allRecipes, leftPiece, rightPiece),
    [allRecipes, leftPiece, rightPiece],
  );

  const compatibleRightsForLeft = useMemo(() => {
    if (!leftPiece) return new Set<string>();
    const set = new Set<string>();
    for (const r of recipes) {
      if (r.leftSymbol === leftPiece) set.add(r.rightSymbol);
      if (r.rightSymbol === leftPiece) set.add(r.leftSymbol);
    }
    return set;
  }, [recipes, leftPiece]);

  const handleSelectLeft = (sym: string) => {
    setLeftPiece(sym);
    setSpeechNotice('');
    const nextMatch = matchCompositionRecipe(allRecipes, sym, rightPiece);
    if (nextMatch) {
      playSuccessChime();
      onCompositionSuccess(nextMatch.entry.char);
    }
  };

  const handleSelectRight = (sym: string) => {
    setRightPiece(sym);
    setSpeechNotice('');
    const nextMatch = matchCompositionRecipe(allRecipes, leftPiece, sym);
    if (nextMatch) {
      playSuccessChime();
      onCompositionSuccess(nextMatch.entry.char);
    }
  };

  const handleSelectFamilyFilter = (nextFilter: BuilderFamilyFilter) => {
    setFamilyFilter(nextFilter);
    setSpeechNotice('');
    if (nextFilter === 'all') return;
    const nextRecipes =
      nextFilter === 'hoi_y'
        ? allRecipes.filter((r) => r.entry.etymology.luc_thu === 'hoi_y')
        : nextFilter === 'series_qing'
          ? allRecipes.filter((r) => r.entry.structure.phonetic_series_id === 'series_qing_青')
          : nextFilter === 'series_bao'
            ? allRecipes.filter((r) => r.entry.structure.phonetic_series_id === 'series_bao_包')
            : allRecipes.filter(
                (r) =>
                  r.entry.structure.phonetic_series_id === 'series_ma_马' ||
                  r.entry.structure.phonetic_series_id === 'series_ba_巴',
              );
    const stillValid = matchCompositionRecipe(nextRecipes, leftPiece, rightPiece);
    if (!stillValid && nextRecipes[0]) {
      setLeftPiece(nextRecipes[0].leftSymbol);
      setRightPiece(nextRecipes[0].rightSymbol);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Mode Switcher: Xưởng Ghép Mảnh vs Mạng Họ Chữ Thanh Phù */}
      <div
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#DFD2BC] bg-[#FFFDF9] p-1.5 shadow-2xs"
        role="tablist"
        aria-label="Chế độ học Ghép chữ"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'workbench'}
          onClick={() => setMode('workbench')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors sm:flex-none sm:px-4 sm:text-sm ${
            mode === 'workbench'
              ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-2xs'
              : 'text-[#524A42] hover:bg-[#FAF6EE]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Xưởng Ghép Mảnh</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'network'}
          onClick={() => setMode('network')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors sm:flex-none sm:px-4 sm:text-sm ${
            mode === 'network'
              ? 'bg-[#0F766E] text-[#FFFFFF] shadow-2xs'
              : 'text-[#524A42] hover:bg-[#FAF6EE]'
          }`}
        >
          <Network className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Mạng Họ Chữ ({activeManifest ? `${activeManifest.total_series} họ` : '176 họ'})
          </span>
        </button>
      </div>

      {mode === 'network' ? (
        <section className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#C2410C] via-[#C8AE86] to-[#0F766E]"
          />

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#C2410C] sm:text-xs">
              Mạng Họ Chữ Thanh Phù ·{' '}
              {activeManifest
                ? `${activeManifest.total_series} họ · ${activeManifest.total_members} chữ Hình thanh`
                : 'Họ Thanh phù năng suất cao (Chặng 1–4)'}
            </p>
            <h1 className="text-lg font-bold leading-snug text-[#1C1917] sm:text-2xl">
              Học 1 Thanh phù gốc → Mở khóa cả chùm chữ Hán
            </h1>
            <p className="max-w-[74ch] text-xs leading-relaxed text-[#524A42] sm:text-sm">
              Chọn 1 mảnh gợi âm (Thanh phù) ở dưới để xem quy luật chuyển âm Hán-Việt và từng nhánh
              Nghĩa phù phân biệt nghĩa. Chạm vào bất kỳ chữ nào để mở ngay Thẻ chữ.
            </p>
          </div>

          {/* Search box */}
          <div className="relative mt-3 sm:mt-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#766B60]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={networkQuery}
              onChange={(e) => setNetworkQuery(e.target.value)}
              placeholder="Tìm họ thanh phù (方, 青, 工, 艮) hoặc chữ thành viên (房, 访, 银)..."
              aria-label="Tìm kiếm họ chữ thanh phù"
              className="w-full min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] py-2 pl-9 pr-9 text-xs text-[#1C1917] placeholder:text-[#766B60] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 sm:text-sm"
            />
            {networkQuery && (
              <button
                type="button"
                onClick={() => setNetworkQuery('')}
                aria-label="Xóa tìm kiếm họ chữ"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#766B60] hover:bg-[#EFE5D5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {networkLoading && (
            <p className="mt-4 text-xs text-[#766B60]">Đang tải Mạng Họ Chữ Thanh Phù…</p>
          )}
          {networkError && (
            <p className="mt-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              {networkError}
            </p>
          )}

          {!networkLoading && (
            <div className="mt-3 space-y-3">
              {/* Quick Level / Similarity Preset Filter */}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc họ thanh phù">
                {(
                  [
                    { id: 'all', label: `Tất cả (${activeManifest?.total_series ?? 0})` },
                    { id: 'easy', label: 'Dễ nhớ nhất (giữ âm sát)' },
                    { id: 'hsk13', label: 'HSK 1–3' },
                    { id: 'hsk46', label: 'HSK 4–6' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={networkPreset === preset.id}
                    onClick={() => setNetworkPreset(preset.id)}
                    className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      networkPreset === preset.id
                        ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                        : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Collapsible Position → Meaning Guide & 3 Traps */}
              <PositionMeaningGuideAccordion />
            </div>
          )}

          {!networkLoading && filteredSeries.length > 0 && (
            <>
              {/* Phonetic Stem Selector — Horizontal Scrollable Chip Strip on Mobile, Wrapping Grid on Desktop */}
              <div
                className="mt-3.5 flex gap-1.5 overflow-x-auto rounded-xl border border-[#EFE5D5] bg-[#FAF6EE]/70 p-2 pb-2.5 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:p-2.5"
                role="group"
                aria-label="Chọn Thanh phù gốc"
                data-testid="phonetic-stem-strip"
              >
                {filteredSeries.map((series) => {
                  const isSelected = selectedSeriesMeta?.series_id === series.series_id;
                  return (
                    <button
                      key={series.series_id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedSeriesId(series.series_id);
                        setPositionFilter('all');
                        setRevealedQuizChars(new Set());
                        setNetworkSpeechNotice('');
                      }}
                      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition-all ${
                        isSelected
                          ? 'border-[#C2410C] bg-[#C2410C] text-[#FFFFFF] shadow-2xs'
                          : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:border-[#C2410C]/60'
                      }`}
                    >
                      <span className="font-hanzi text-base font-semibold leading-none sm:text-lg">
                        {series.phonetic_stem}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isSelected ? 'text-[#FFF1E6]' : 'text-[#524A42]'
                        }`}
                      >
                        {series.stem_pinyin}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]'
                            : 'bg-[#FFF1E6] text-[#C2410C]'
                        }`}
                      >
                        {series.member_count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {seriesChunkLoading && (
                <p className="mt-4 text-xs text-[#766B60]">
                  Đang tải nhánh chữ họ {selectedSeriesMeta?.phonetic_stem}…
                </p>
              )}
              {seriesChunkError && (
                <p className="mt-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                  {seriesChunkError}
                </p>
              )}

              {/* Selected Stem Hub & Semantic Branches */}
              {selectedSeries && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-2xl border border-[#C2410C]/30 bg-[#FFF1E6]/50 p-3.5 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="hanzi-grid-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#C2410C] font-hanzi text-3xl font-semibold text-[#1C1917] sm:h-16 sm:w-16 sm:text-4xl">
                          {selectedSeries.phonetic_stem}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#FFFFFF]">
                              ♪ Thanh phù gốc
                            </span>
                            <span className="text-base font-bold text-[#C2410C] sm:text-lg">
                              {selectedSeries.stem_pinyin}
                            </span>
                            <span className="text-xs font-semibold text-[#524A42] sm:text-sm">
                              Hán-Việt:{' '}
                              <strong className="text-[#1C1917]">
                                {selectedSeries.stem_han_viet}
                              </strong>
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-[#1C1917] sm:text-sm">
                            Nghĩa gốc: {selectedSeries.stem_meaning_vi}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#524A42]">
                            {selectedSeries.members.length} chữ ·{' '}
                            <span className="text-[#0F766E]">
                              {selectedSeriesStats.close} giữ âm sát
                            </span>{' '}
                            ·{' '}
                            <span className="text-[#B45309]">
                              {selectedSeriesStats.near_sound} gần âm
                            </span>{' '}
                            ·{' '}
                            <span className="text-[#57534E]">
                              {selectedSeriesStats.drifted} biến âm cổ
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = speakMandarin(selectedSeries.phonetic_stem, 1, () =>
                              setNetworkSpeechNotice(''),
                            );
                            setNetworkSpeechNotice(res.messageVi);
                          }}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#FAF6EE]"
                        >
                          <Volume2 className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                          <span>Nghe âm gốc</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={quizMode}
                          onClick={() => {
                            setQuizMode((prev) => !prev);
                            setRevealedQuizChars(new Set());
                          }}
                          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                            quizMode
                              ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                              : 'border-[#0F766E]/40 bg-[#ECFDF5] text-[#0F766E] hover:bg-[#D1FAE5]'
                          }`}
                        >
                          {quizMode ? (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{quizMode ? 'Tắt Đố nhanh' : 'Đố nhanh 30 giây'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-[#0F766E]/25 bg-[#FFFDF9] px-3 py-2.5 text-xs leading-relaxed text-[#1C1917] sm:text-sm">
                      <strong className="text-[#0F766E]">Quy luật chuyển âm &amp; Hán-Việt:</strong>{' '}
                      {selectedSeries.sound_pattern_vi}
                    </div>
                    <AudioStatusBanner
                      message={networkSpeechNotice}
                      onDismiss={() => setNetworkSpeechNotice('')}
                    />
                  </div>

                  {/* Position Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                      ◆ Các nhánh Nghĩa phù ({visibleMembers.length}/{selectedSeries.members.length}{' '}
                      chữ · {quizMode ? 'Chạm thẻ để lật đáp án' : 'Chạm để mở Thẻ chữ'})
                    </p>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Lọc theo vị trí Nghĩa phù">
                      {(
                        [
                          { id: 'all', label: 'Mọi vị trí' },
                          { id: 'left', label: 'Trái' },
                          { id: 'right', label: 'Phải (đảo)' },
                          { id: 'top', label: 'Trên' },
                          { id: 'bottom', label: 'Dưới' },
                          { id: 'enclosing', label: 'Bao quanh' },
                        ] as const
                      ).map((pf) => (
                        <button
                          key={pf.id}
                          type="button"
                          aria-pressed={positionFilter === pf.id}
                          onClick={() => setPositionFilter(pf.id)}
                          className={`min-h-[30px] rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            positionFilter === pf.id
                              ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                              : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                          }`}
                        >
                          {pf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Branch Member Cards with 2-Color Position Diagram & Sound Similarity Badge */}
                  {visibleMembers.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#DFD2BC] bg-[#FAF6EE] px-4 py-3 text-xs text-[#766B60]">
                      Họ chữ {selectedSeries.phonetic_stem} không có thành viên ở vị trí này. Bấm
                      “Mọi vị trí” để xem đầy đủ.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {visibleMembers.map((member) => {
                        const isMasked = quizMode && !revealedQuizChars.has(member.char);
                        return (
                          <button
                            key={member.char}
                            type="button"
                            onClick={() => {
                              if (isMasked) {
                                setRevealedQuizChars((prev) => new Set(prev).add(member.char));
                                return;
                              }
                              handleOpenNetworkMember(member);
                            }}
                            className="group flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#DFD2BC] bg-[#FFFDF9] p-3 text-left transition-all hover:border-[#0F766E] hover:shadow-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div className="flex flex-col items-center gap-1">
                                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] font-hanzi text-3xl font-medium text-[#1C1917] group-hover:border-[#0F766E]">
                                    {isMasked ? '?' : member.char}
                                  </span>
                                  <PositionMiniDiagram
                                    semanticPosition={member.semantic_position}
                                    phoneticPosition={member.phonetic_position}
                                    idsLayout={member.ids_layout}
                                    size="sm"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-sm font-bold text-[#0F766E]">
                                      {isMasked ? 'Đoán âm…' : member.pinyin}
                                    </span>
                                    {!isMasked && (
                                      <span className="text-xs font-semibold text-[#524A42]">
                                        · {member.han_viet}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 line-clamp-2 break-words text-xs font-semibold text-[#1C1917]">
                                    {isMasked
                                      ? `Gợi ý: ${member.semantic_hint_vi}`
                                      : member.meaning_vi}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    <SoundSimilarityBadge
                                      similarity={member.sound_similarity}
                                      compact
                                    />
                                    {member.semantic_position && (
                                      <span className="rounded bg-[#FAF6EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#524A42]">
                                        {POSITION_SHORT_VI[member.semantic_position]}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-bold text-[#524A42]">
                                C{member.wave} · HSK {member.hsk_level}
                              </span>
                            </div>

                            <div className="space-y-1 rounded-lg bg-[#E6F4F1]/60 px-2.5 py-1.5 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="min-w-0 leading-snug text-[#0F766E]">
                                  {member.semantic_role_vi ?? (
                                    <>
                                      <strong className="font-hanzi text-xs text-[#1C1917]">
                                        {member.semantic_radical}
                                      </strong>{' '}
                                      +{' '}
                                      <strong className="font-hanzi text-xs text-[#C2410C]">
                                        {selectedSeries.phonetic_stem}
                                      </strong>{' '}
                                      · {member.semantic_hint_vi}
                                    </>
                                  )}
                                </span>
                                <ArrowRight
                                  className="h-3.5 w-3.5 shrink-0 text-[#0F766E] transition-transform group-hover:translate-x-0.5"
                                  aria-hidden="true"
                                />
                              </div>
                              {member.note_vi && !isMasked && (
                                <p className="text-[10px] italic text-[#92400E]">{member.note_vi}</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {!networkLoading && !networkError && filteredSeries.length === 0 && (
            <p className="mt-4 text-xs text-[#766B60]">
              Không tìm thấy họ thanh phù khớp với &ldquo;{networkQuery}&rdquo;. Thử tìm{' '}
              <strong className="font-hanzi text-[#1C1917]">方</strong>,{' '}
              <strong className="font-hanzi text-[#1C1917]">青</strong>,{' '}
              <strong className="font-hanzi text-[#1C1917]">工</strong> hoặc{' '}
              <strong className="font-hanzi text-[#1C1917]">艮</strong>.
            </p>
          )}
        </section>
      ) : (
        <>
          <div className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0F766E] via-[#C8AE86] to-[#C2410C]"
        />

        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2.5">
            <p className="min-w-0 flex-1 pt-1 text-[11px] font-bold uppercase leading-snug tracking-wide text-[#0F766E] sm:text-xs">
              Xưởng Ghép Chữ Tương Tác · {recipes.length}/{allRecipes.length} công thức ghép chuẩn
            </p>
            <button
              type="button"
              onClick={() => {
                setLeftPiece(null);
                setRightPiece(null);
                setSpeechNotice('');
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9] sm:min-h-[40px] sm:px-4 sm:py-2 sm:text-sm"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>Chọn lại</span>
            </button>
          </div>
          <h1 className="text-lg font-bold leading-snug text-[#1C1917] sm:text-2xl">
            Chọn 1 mảnh gợi nghĩa + 1 mảnh ghép để tạo chữ Hán
          </h1>
          <p className="max-w-[74ch] text-xs leading-relaxed text-[#524A42] sm:text-sm">
            Thực hành nguyên lý ghép Bộ kiện: ghép đúng sẽ hiện ngay mặt chữ, bố cục IDS, Pinyin,
            Hán-Việt và phát âm tiếng Trung. Mảnh có chấm xanh ngọc gợi ý ghép khớp với mảnh Bước 1.
          </p>
        </div>

        {/* Scope Switcher: Chặng 1 (Cơ bản) vs Mở rộng (Chặng 2–4) */}
        <div
          className="mt-3 flex flex-wrap items-center gap-1.5 sm:mt-4"
          role="group"
          aria-label="Chọn phạm vi kho công thức ghép"
        >
          <button
            type="button"
            aria-pressed={composerScope === 'core'}
            onClick={() => {
              setComposerScope('core');
              setFamilyFilter('all');
              setSpeechNotice('');
              if (coreRecipes[0]) {
                setLeftPiece(coreRecipes[0].leftSymbol);
                setRightPiece(coreRecipes[0].rightSymbol);
              }
            }}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              composerScope === 'core'
                ? 'bg-[#0F766E] text-[#FFFFFF] shadow-2xs'
                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
            }`}
          >
            Chặng 1 (Cơ bản · {coreRecipes.length})
          </button>
          <button
            type="button"
            aria-pressed={composerScope === 'extended'}
            onClick={() => {
              onEnsureWaveLoaded?.(3);
              onEnsureWaveLoaded?.(4);
              setComposerScope('extended');
              setFamilyFilter('all');
              setSpeechNotice('');
              if (extendedRecipes[0]) {
                setLeftPiece(extendedRecipes[0].leftSymbol);
                setRightPiece(extendedRecipes[0].rightSymbol);
              }
            }}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              composerScope === 'extended'
                ? 'bg-[#C2410C] text-[#FFFFFF] shadow-2xs'
                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
            }`}
          >
            Mở rộng (Chặng 2–4 · {extendedRecipes.length})
          </button>
        </div>

        {/* Family filter strip (Core 200 families) */}
        {composerScope === 'core' && (
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Lọc họ công thức ghép">
            {BUILDER_FILTERS.map((f) => {
              const active = familyFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectFamilyFilter(f.id)}
                  className={`min-h-[36px] rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 ${
                    active
                      ? 'bg-[#B91C1C] text-[#FFFFFF]'
                      : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#FAF6EE]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:mt-5 sm:gap-4 md:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-[#0F766E]/30 bg-[#E6F4F1]/50 p-3 sm:p-4">
            <p className="text-xs font-bold uppercase leading-snug tracking-wide text-[#0F766E]">
              ◆ Bước 1 · Chọn Nghĩa phù / Khung bao ({leftChoices.length} mảnh)
            </p>
            <div className="mt-2.5 grid max-h-[240px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 min-[350px]:grid-cols-3 sm:mt-3 sm:max-h-[320px] sm:grid-cols-4 md:grid-cols-3 lg:grid-cols-4 sm:gap-2">
              {leftChoices.map((sym) => {
                const isSelected = leftPiece === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectLeft(sym)}
                    className={`flex min-h-[70px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] px-1.5 py-1.5 transition-all sm:min-h-[76px] sm:py-2 ${
                      isSelected
                        ? 'border-[#0F766E] bg-[#FFFDF9] shadow-xs ring-2 ring-[#0F766E]/25'
                        : 'border-[#DFD2BC] bg-[#FFFDF9] hover:border-[#0F766E]/60'
                    }`}
                  >
                    <span className="font-hanzi text-2xl leading-none text-[#1C1917] sm:text-3xl">{sym}</span>
                    <span className="line-clamp-2 w-full break-words text-center text-[10px] font-semibold leading-tight text-[#0F766E] sm:text-[11px]">
                      {hintBySymbol[sym] ?? 'Bộ kiện'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#C2410C]/30 bg-[#FFF1E6]/55 p-3 sm:p-4">
            <p className="text-xs font-bold uppercase leading-snug tracking-wide text-[#C2410C]">
              ♪ Bước 2 · Chọn Thanh phù / Mảnh ghép thứ 2 ({rightChoices.length} mảnh)
            </p>
            <div className="mt-2.5 grid max-h-[240px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 min-[350px]:grid-cols-3 sm:mt-3 sm:max-h-[320px] sm:grid-cols-4 md:grid-cols-3 lg:grid-cols-4 sm:gap-2">
              {rightChoices.map((sym) => {
                const isSelected = rightPiece === sym;
                const isCompatible = compatibleRightsForLeft.has(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectRight(sym)}
                    className={`relative flex min-h-[70px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] px-1.5 py-1.5 transition-all sm:min-h-[76px] sm:py-2 ${
                      isSelected
                        ? 'border-[#C2410C] bg-[#FFFDF9] shadow-xs ring-2 ring-[#C2410C]/25'
                        : isCompatible
                          ? 'border-[#0F766E]/55 bg-[#FFFDF9] hover:border-[#C2410C]/70'
                          : 'border-[#DFD2BC] bg-[#FFFDF9] hover:border-[#C2410C]/60'
                    }`}
                  >
                    {isCompatible && !isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#0F766E]"
                      />
                    )}
                    <span className="font-hanzi text-2xl leading-none text-[#1C1917] sm:text-3xl">{sym}</span>
                    <span className="line-clamp-2 w-full break-words text-center text-[10px] font-semibold leading-tight text-[#C2410C] sm:text-[11px]">
                      {hintBySymbol[sym] ?? 'Bộ kiện'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Result Workbench */}
        <div className="mt-4 rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/95 p-3.5 sm:mt-6 sm:p-5">
          <div className="flex flex-nowrap items-center justify-center gap-2 text-center sm:gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#0F766E] bg-[#E6F4F1] font-hanzi text-2xl text-[#1C1917] sm:h-14 sm:w-14 sm:text-3xl">
              {leftPiece ?? '?'}
            </span>
            <span className="text-lg font-bold text-[#766B60] sm:text-xl">+</span>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#C2410C] bg-[#FFF1E6] font-hanzi text-2xl text-[#1C1917] sm:h-14 sm:w-14 sm:text-3xl">
              {rightPiece ?? '?'}
            </span>
            <span className="text-lg font-bold text-[#766B60] sm:text-xl">=</span>
            <span className="hanzi-grid-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#B91C1C] font-hanzi text-3xl font-semibold text-[#1C1917] shadow-xs sm:h-16 sm:w-16 sm:text-4xl">
              {matched ? matched.entry.char : '？'}
            </span>
          </div>

          {matched ? (
            <div className="mt-5 rounded-xl border border-[#0F766E]/35 bg-[#FFFDF9] p-4 shadow-2xs">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-bold text-[#0F766E]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Ghép thành công!</span>
                    </span>
                    <span className="rounded-full border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#524A42]">
                      {matched.entry.structure.layout_vi}
                    </span>
                    <span
                      className={`text-lg font-bold ${
                        TONE_META[matched.entry.pronunciation.tone].textColorClass
                      }`}
                    >
                      {matched.entry.pronunciation.pinyin}
                    </span>
                    <span className="text-sm font-semibold text-[#524A42]">
                      Hán-Việt: <strong className="text-[#1C1917]">{matched.entry.pronunciation.han_viet}</strong>
                    </span>
                  </div>
                  <p className="mt-1.5 text-base font-bold text-[#1C1917]">
                    {matched.entry.meaning_vi_short}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#524A42]">
                    {matched.entry.structure.composition_formula_vi}
                  </p>
                  {matched.entry.structure.composition_method_vi && (
                    <p className="mt-1.5 rounded-lg border border-[#0F766E]/20 bg-[#E6F4F1]/45 px-3 py-1.5 text-xs leading-relaxed text-[#1C1917]">
                      <strong className="text-[#0F766E]">Cách nhớ ghép:</strong>{' '}
                      {matched.entry.structure.composition_method_vi}
                    </p>
                  )}
                  {matched.entry.usage?.example_sentences?.[0] && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#524A42]">
                      <strong className="text-[#B91C1C]">Ví dụ dùng:</strong>{' '}
                      <span className="font-hanzi text-sm">
                        {matched.entry.usage.example_sentences[0].zh}
                      </span>{' '}
                      <span className="font-formula text-[#0F766E]">
                        ({matched.entry.usage.example_sentences[0].pinyin})
                      </span>{' '}
                      — {matched.entry.usage.example_sentences[0].meaning_vi}
                    </p>
                  )}
                </div>

                <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap lg:shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const res = speakMandarin(matched.entry.char, 1, () => setSpeechNotice(''));
                      setSpeechNotice(res.messageVi);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F3EAD9] sm:text-sm"
                  >
                    <Volume2 className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                    <span>Nghe tiếng Trung</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStudio(matched.entry.char)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B] sm:text-sm"
                  >
                    <span>Mở Thẻ Chữ 4 Trụ Cột</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <AudioStatusBanner message={speechNotice} onDismiss={() => setSpeechNotice('')} />
            </div>
          ) : (
            <p className="mt-4 text-center text-sm leading-relaxed text-[#524A42]">
              Cặp mảnh này chưa nằm trong bộ mẫu 30 ngày — thử ghép các mảnh có chấm xanh ngọc hoặc{' '}
              <strong className="text-[#1C1917]">氵 + 青 → 清</strong>,{' '}
              <strong className="text-[#1C1917]">女 + 马 → 妈</strong>,{' '}
              <strong className="text-[#1C1917]">日 + 月 → 明</strong>,{' '}
              <strong className="text-[#1C1917]">扌 + 包 → 抱</strong>.
            </p>
          )}
        </div>
      </div>

      {/* Wave 3-4 Component Expansion Strip (unlocks 2,500 chars via real IDS matching) */}
      {(leftPiece || rightPiece) && (
        <section className="ancient-card-soft rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                Mở rộng bộ kiện lên 2.500 chữ (Chặng 3 &amp; 4)
              </p>
              <p className="mt-0.5 text-xs text-[#524A42]">
                Các chữ HSK 4–6 chứa bộ kiện{' '}
                <strong className="font-hanzi text-sm text-[#1C1917]">
                  {[leftPiece, rightPiece].filter(Boolean).join(' / ')}
                </strong>{' '}
                trong cấu tạo IDS:
              </p>
            </div>
            {expansionVocab.length === 0 && onEnsureWaveLoaded && (
              <button
                type="button"
                onClick={() => {
                  onEnsureWaveLoaded(3);
                  onEnsureWaveLoaded(4);
                }}
                className="inline-flex min-h-[34px] items-center rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0B5D57]"
              >
                Tải chữ Chặng 3–4 (1.900 chữ)
              </button>
            )}
          </div>

          {expansionVocab.length > 0 && (() => {
            const needles = [leftPiece, rightPiece].filter((x): x is string => Boolean(x));
            const matches = expansionVocab
              .filter((e) =>
                needles.some(
                  (sym) =>
                    e.ids.includes(sym) ||
                    e.radical === sym ||
                    e.semantic_part === sym ||
                    e.phonetic_part === sym,
                ),
              )
              .slice(0, 12);
            if (matches.length === 0) {
              return (
                <p className="mt-2.5 text-xs text-[#766B60]">
                  Chọn các bộ kiện phổ biến như 氵, 讠, 亻, 木, 心, 扌, 青, 包 để khám phá thêm hàng chục chữ Chặng 3–4.
                </p>
              );
            }
            return (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {matches.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => onOpenStudio(item.char)}
                    className="flex min-w-0 items-center gap-2 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-2.5 text-left transition-colors hover:border-[#0F766E]"
                  >
                    <span className="shrink-0 font-hanzi text-2xl font-medium text-[#1C1917]">
                      {item.char}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-[#0F766E]">
                        {item.pinyin} · {item.han_viet}
                      </p>
                      <p className="truncate text-[11px] text-[#524A42]">{item.meaning_vi}</p>
                    </div>
                  </button>
                ))}
              </div>
            );
          })()}
        </section>
      )}
        </>
      )}
    </div>
  );
}

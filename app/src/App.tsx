import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { HomeView } from './components/HomeView';
import { Navbar } from './components/Navbar';
import { TabSceneBackdrop } from './components/TabSceneBackdrop';
import {
  type AppDatasetBundle,
  loadAppDatasets,
  loadExpansionWaveVocab,
} from './data/loader';
import { useAppVersionSync } from './hooks/useAppVersionSync';
import { useSrsProgress } from './hooks/useSrsProgress';
import { buildCompositionRecipes } from './lib/composition';
import { getDayForChar, getDueReviewChars } from './lib/curriculum';
import { buildAppUrl, parseAppLocation, parseDayParam } from './lib/routing';
import { stopSpeech } from './lib/tones';
import type {
  AppRoute,
  ExpansionVocabEntry,
  RoadmapStageNumber,
  StudioPillarTab,
} from './types/hanzi';

const FlashcardReviewPanel = lazy(() =>
  import('./components/FlashcardReviewPanel').then((mod) => ({
    default: mod.FlashcardReviewPanel,
  })),
);

const CharacterStudioView = lazy(() =>
  import('./components/CharacterStudioView').then((mod) => ({
    default: mod.CharacterStudioView,
  })),
);

const ComponentBuilderView = lazy(() =>
  import('./components/ComponentBuilderView').then((mod) => ({
    default: mod.ComponentBuilderView,
  })),
);

const BoostSentenceLabView = lazy(() =>
  import('./components/BoostSentenceLabView').then((mod) => ({
    default: mod.BoostSentenceLabView,
  })),
);

const PhoneticsLabView = lazy(() =>
  import('./components/PhoneticsLabView').then((mod) => ({
    default: mod.PhoneticsLabView,
  })),
);

const ComponentsAndSourcesView = lazy(() =>
  import('./components/ComponentsAndSourcesView').then((mod) => ({
    default: mod.ComponentsAndSourcesView,
  })),
);

const TypingLabView = lazy(() =>
  import('./components/TypingLabView').then((mod) => ({
    default: mod.TypingLabView,
  })),
);

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window === 'undefined'
      ? 'home'
      : parseAppLocation(window.location.pathname, window.location.search).route,
  );
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    typeof window === 'undefined'
      ? 1
      : parseDayParam(window.location.search) ?? 1,
  );
  const [activeStage, setActiveStage] = useState<RoadmapStageNumber>(1);
  const [selectedChar, setSelectedChar] = useState<string>(() =>
    typeof window === 'undefined'
      ? '日'
      : parseAppLocation(window.location.pathname, window.location.search).char ?? '日',
  );
  const [composerPiece, setComposerPiece] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : parseAppLocation(window.location.pathname, window.location.search).piece,
  );
  const [studioTab, setStudioTab] = useState<StudioPillarTab>('etymology');
  const [dataset, setDataset] = useState<AppDatasetBundle | null>(null);
  const [wave3Vocab, setWave3Vocab] = useState<ExpansionVocabEntry[]>([]);
  const [wave4Vocab, setWave4Vocab] = useState<ExpansionVocabEntry[]>([]);
  const [waveLoading, setWaveLoading] = useState<Record<3 | 4, boolean>>({
    3: false,
    4: false,
  });
  const [waveErrors, setWaveErrors] = useState<Record<3 | 4, string | null>>({
    3: null,
    4: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [flashcardsOpen, setFlashcardsOpen] = useState<boolean>(false);
  const { updateAvailable, dismissUpdate } = useAppVersionSync();

  const {
    progress,
    toggleMastered,
    markWritingCompleted,
    recordCompositionSuccess,
    recordReviewRating,
  } = useSrsProgress();

  const syncHistory = useCallback(
    (
      nextRoute: AppRoute,
      nextChar?: string | null,
      nextPiece?: string | null,
      nextDay?: number | null,
    ) => {
      if (typeof window === 'undefined') return;
      const urlDay = nextRoute === 'home' && nextDay && nextDay > 1 ? nextDay : null;
      const nextUrl = buildAppUrl(nextRoute, nextChar, nextPiece, urlDay);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        window.history.pushState(null, '', nextUrl);
      }
    },
    [],
  );

  const ensureWaveLoaded = useCallback(
    (wave: 3 | 4) => {
      const manifest = dataset?.expansion.manifest ?? null;
      if (!manifest) return;
      if ((wave === 3 && wave3Vocab.length > 0) || (wave === 4 && wave4Vocab.length > 0)) {
        return;
      }
      setWaveErrors((prev) => (prev[wave] === null ? prev : { ...prev, [wave]: null }));
      setWaveLoading((prev) => (prev[wave] ? prev : { ...prev, [wave]: true }));
      void loadExpansionWaveVocab(wave, manifest)
        .then((entries) => {
          if (wave === 3) setWave3Vocab(entries);
          else setWave4Vocab(entries);
          setWaveErrors((prev) => (prev[wave] === null ? prev : { ...prev, [wave]: null }));
        })
        .catch((err: unknown) => {
          setWaveErrors((prev) => ({
            ...prev,
            [wave]:
              err instanceof Error
                ? err.message
                : `Không thể tải kho chữ Chặng ${wave}. Vui lòng kiểm tra kết nối mạng và thử lại.`,
          }));
        })
        .finally(() => {
          setWaveLoading((prev) => ({ ...prev, [wave]: false }));
        });
    },
    [dataset?.expansion.manifest, wave3Vocab.length, wave4Vocab.length],
  );

  const handleNavigate = useCallback(
    (nextRoute: AppRoute) => {
      stopSpeech();
      setRoute(nextRoute);
      if (nextRoute !== 'composer') {
        setComposerPiece(null);
      }
      syncHistory(
        nextRoute,
        nextRoute === 'studio' ? selectedChar : null,
        null,
        nextRoute === 'home' ? selectedDay : null,
      );
    },
    [selectedChar, selectedDay, syncHistory],
  );

  const handleSelectDay = useCallback(
    (nextDay: number) => {
      const clamped = Math.min(30, Math.max(1, Math.round(nextDay)));
      stopSpeech();
      setSelectedDay(clamped);
      if (route === 'home') {
        syncHistory('home', null, null, clamped);
      }
    },
    [route, syncHistory],
  );

  const handleSelectChar = useCallback(
    (nextChar: string) => {
      stopSpeech();
      setSelectedChar(nextChar);
      if (dataset) {
        if (dataset.characters.some((c) => c.char === nextChar)) {
          setSelectedDay(getDayForChar(nextChar, dataset.curriculumDays, dataset.characters));
        } else {
          // Ensure Wave 3 or 4 is loaded if nextChar belongs to one of them
          const w3 = dataset.expansion.manifest?.waves.find((w) => w.wave === 3);
          const w4 = dataset.expansion.manifest?.waves.find((w) => w.wave === 4);
          if (w3?.topics.some((t) => t.chars.includes(nextChar))) {
            ensureWaveLoaded(3);
          } else if (w4?.topics.some((t) => t.chars.includes(nextChar))) {
            ensureWaveLoaded(4);
          }
        }
      }
      if (route === 'studio') {
        syncHistory('studio', nextChar);
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }
    },
    [dataset, ensureWaveLoaded, route, syncHistory],
  );

  const handleOpenStudio = useCallback(
    (char: string) => {
      stopSpeech();
      setSelectedChar(char);
      if (dataset) {
        if (dataset.characters.some((c) => c.char === char)) {
          setSelectedDay(getDayForChar(char, dataset.curriculumDays, dataset.characters));
        } else {
          const w3 = dataset.expansion.manifest?.waves.find((w) => w.wave === 3);
          const w4 = dataset.expansion.manifest?.waves.find((w) => w.wave === 4);
          if (w3?.topics.some((t) => t.chars.includes(char))) {
            ensureWaveLoaded(3);
          } else if (w4?.topics.some((t) => t.chars.includes(char))) {
            ensureWaveLoaded(4);
          }
        }
      }
      setRoute('studio');
      syncHistory('studio', char);
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [dataset, ensureWaveLoaded, syncHistory],
  );

  const handleTryComposeComponent = useCallback(
    (symbol: string) => {
      stopSpeech();
      setComposerPiece(symbol);
      setRoute('composer');
      syncHistory('composer', null, symbol);
    },
    [syncHistory],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      stopSpeech();
      const parsed = parseAppLocation(window.location.pathname, window.location.search);
      const parsedDay = parseDayParam(window.location.search);
      setRoute(parsed.route);
      if (parsed.char) {
        setSelectedChar(parsed.char);
      }
      if (parsedDay !== null) {
        setSelectedDay(parsedDay);
        setActiveStage(1);
      } else if (parsed.route === 'home') {
        setSelectedDay(1);
      }
      setComposerPiece(parsed.piece);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    loadAppDatasets()
      .then((loaded) => {
        if (!active) return;
        setDataset(loaded);
        if (loaded.expansion.wave3Vocab.length > 0) {
          setWave3Vocab(loaded.expansion.wave3Vocab);
        }
        if (loaded.expansion.wave4Vocab.length > 0) {
          setWave4Vocab(loaded.expansion.wave4Vocab);
        }
        if (loaded.characters.length > 0) {
          const allKnown = new Set<string>([
            ...loaded.characters.map((c) => c.char),
            ...loaded.boost.vocab.map((b) => b.char),
            ...(loaded.expansion.manifest?.waves.flatMap((w) => w.topics.flatMap((t) => t.chars)) ??
              []),
          ]);
          setSelectedChar((prev) => (allKnown.has(prev) ? prev : loaded.characters[0].char));
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu học tập.',
        );
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  useEffect(() => {
    if (route !== 'studio' || !dataset) return;
    if (dataset.characters.some((c) => c.char === selectedChar)) return;
    const w3 = dataset.expansion.manifest?.waves.find((w) => w.wave === 3);
    const w4 = dataset.expansion.manifest?.waves.find((w) => w.wave === 4);
    if (w3?.topics.some((t) => t.chars.includes(selectedChar))) {
      ensureWaveLoaded(3);
    } else if (w4?.topics.some((t) => t.chars.includes(selectedChar))) {
      ensureWaveLoaded(4);
    }
  }, [route, selectedChar, dataset, ensureWaveLoaded]);

  const mergedExpansion = useMemo(
    () => ({
      manifest: dataset?.expansion.manifest ?? null,
      practice: dataset?.expansion.practice ?? null,
      wave3Vocab,
      wave4Vocab,
    }),
    [dataset?.expansion.manifest, dataset?.expansion.practice, wave3Vocab, wave4Vocab],
  );

  const allLoadedExpansionVocab = useMemo(
    () => [...wave3Vocab, ...wave4Vocab],
    [wave3Vocab, wave4Vocab],
  );

  const allAvailableChars = useMemo(() => {
    const set = new Set<string>();
    if (!dataset) return set;
    for (const c of dataset.characters) set.add(c.char);
    for (const b of dataset.boost.vocab) set.add(b.char);
    for (const w of dataset.expansion.manifest?.waves ?? []) {
      for (const t of w.topics) {
        for (const ch of t.chars) set.add(ch);
      }
    }
    return set;
  }, [dataset]);

  const allAvailableCharsList = useMemo(
    () => Array.from(allAvailableChars),
    [allAvailableChars],
  );

  const writingCompletedSet = useMemo(() => {
    const set = new Set<string>();
    for (const [char, item] of Object.entries(progress)) {
      if (item?.writingCompleted) set.add(char);
    }
    return set;
  }, [progress]);

  const dueCharSymbols = useMemo(
    () => getDueReviewChars(allAvailableCharsList, progress),
    [allAvailableCharsList, progress],
  );
  const totalDueReviewCount = dueCharSymbols.length;

  const handleOpenFlashcards = useCallback(() => {
    stopSpeech();
    if (dataset?.expansion.manifest) {
      const dueSet = new Set(dueCharSymbols);
      const w3 = dataset.expansion.manifest.waves.find((w) => w.wave === 3);
      const w4 = dataset.expansion.manifest.waves.find((w) => w.wave === 4);
      if (w3?.topics.some((t) => t.chars.some((ch) => dueSet.has(ch)))) {
        ensureWaveLoaded(3);
      }
      if (w4?.topics.some((t) => t.chars.some((ch) => dueSet.has(ch)))) {
        ensureWaveLoaded(4);
      }
    }
    setFlashcardsOpen(true);
  }, [dataset?.expansion.manifest, dueCharSymbols, ensureWaveLoaded]);

  const activeMasteredCount = dataset
    ? dataset.characters.filter((c) => progress[c.char]?.mastered).length
    : 0;
  const totalMasteredAll = useMemo(() => {
    let count = 0;
    for (const ch of allAvailableChars) {
      if (progress[ch]?.mastered) count += 1;
    }
    return count;
  }, [allAvailableChars, progress]);

  const composableSymbols = useMemo(
    () =>
      dataset
        ? new Set(
            buildCompositionRecipes(dataset.characters).flatMap((r) => [
              r.leftSymbol,
              r.rightSymbol,
            ]),
          )
        : new Set<string>(),
    [dataset],
  );

  return (
    <div className="relative min-h-screen bg-[#FAF6EE] pb-[calc(5.25rem+env(safe-area-inset-bottom))] text-[#1C1917] md:pb-10">
      <TabSceneBackdrop activeRoute={route} activeStudioTab={studioTab} />

      <div className="relative z-10">
        <Navbar
          activeRoute={route}
          onNavigate={handleNavigate}
          masteredCount={activeMasteredCount}
          totalCount={dataset?.characters.length ?? 0}
          totalMasteredAll={totalMasteredAll}
          totalRoadmapCount={allAvailableChars.size}
          dueReviewCount={totalDueReviewCount}
          onOpenFlashcards={handleOpenFlashcards}
        />

        {updateAvailable && (
          <div
            role="status"
            data-testid="app-update-banner"
            className="border-b border-[#0F766E]/30 bg-[#E6F4F1] px-3 py-2 text-[#1C1917] sm:px-5"
          >
            <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <p className="font-medium text-[#0F766E]">
                Hán Tự Gốc vừa có bản cập nhật mới — đồng bộ ngay để khớp toàn bộ mẫu câu &amp; dữ liệu mới nhất.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-[34px] items-center rounded-lg bg-[#0F766E] px-3 py-1 text-xs font-semibold text-[#FFFFFF] hover:bg-[#115E59]"
                >
                  Cập nhật ngay
                </button>
                <button
                  type="button"
                  aria-label="Ẩn thông báo cập nhật"
                  onClick={dismissUpdate}
                  className="inline-flex min-h-[34px] items-center rounded-lg border border-[#0F766E]/30 bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#524A42] hover:bg-[#FAF6EE]"
                >
                  Để sau
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="mx-auto max-w-[1140px] px-3 py-3 sm:px-5 sm:py-5 lg:px-6 lg:py-6">
          {error ? (
            <div
              role="alert"
              className="ancient-card rounded-2xl border-[#B91C1C]/35 bg-[#FEF2F2]/95 p-6 text-center"
            >
              <p className="text-base font-bold text-[#B91C1C]">Đã xảy ra lỗi tải dữ liệu</p>
              <p className="mt-1 text-sm text-[#524A42]">{error}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#B91C1C] px-5 py-2 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B]"
              >
                Thử tải lại
              </button>
            </div>
          ) : !dataset ? (
            <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
              Đang mở cuộn giấy Hán Tự Gốc...
            </div>
          ) : (
            <>
              {route === 'home' && (
                <HomeView
                  characters={dataset.characters}
                  curriculumWeeks={dataset.curriculumWeeks}
                  curriculumDays={dataset.curriculumDays}
                  selectedDay={selectedDay}
                  onSelectDay={handleSelectDay}
                  activeStage={activeStage}
                  onSelectStage={setActiveStage}
                  boost={dataset.boost}
                  expansion={mergedExpansion}
                  waveLoading={waveLoading}
                  waveErrors={waveErrors}
                  onEnsureWaveLoaded={ensureWaveLoaded}
                  progress={progress}
                  onStartLesson={handleOpenStudio}
                  onToggleMastered={toggleMastered}
                  onWritingComplete={markWritingCompleted}
                  onOpenFlashcards={handleOpenFlashcards}
                  onNavigate={handleNavigate}
                />
              )}

              {route === 'studio' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Thẻ chữ 4 trụ cột...
                    </div>
                  }
                >
                  <CharacterStudioView
                    characters={dataset.characters}
                    boostVocab={dataset.boost.vocab}
                    expansionVocab={allLoadedExpansionVocab}
                    expansionManifest={dataset.expansion.manifest}
                    waveLoading={waveLoading}
                    waveErrors={waveErrors}
                    onEnsureWaveLoaded={ensureWaveLoaded}
                    phoneticManifest={dataset.phoneticSeriesManifest}
                    components={dataset.components}
                    curriculumDays={dataset.curriculumDays}
                    selectedChar={selectedChar}
                    onSelectChar={handleSelectChar}
                    activeTab={studioTab}
                    onTabChange={setStudioTab}
                    progressItem={progress[selectedChar]}
                    onToggleMastered={toggleMastered}
                    onWritingComplete={markWritingCompleted}
                    onRecordReviewRating={recordReviewRating}
                    onTryComposeComponent={handleTryComposeComponent}
                  />
                </Suspense>
              )}

              {route === 'composer' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Xưởng Ghép Chữ &amp; Mạng Họ Chữ...
                    </div>
                  }
                >
                  <ComponentBuilderView
                    characters={dataset.characters}
                    components={dataset.components}
                    boostVocab={dataset.boost.vocab}
                    expansionVocab={allLoadedExpansionVocab}
                    phoneticManifest={dataset.phoneticSeriesManifest}
                    onEnsureWaveLoaded={ensureWaveLoaded}
                    initialPiece={composerPiece}
                    onOpenStudio={handleOpenStudio}
                    onCompositionSuccess={recordCompositionSuccess}
                  />
                </Suspense>
              )}

              {route === 'boost' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Xưởng Ghép Câu...
                    </div>
                  }
                >
                  <BoostSentenceLabView
                    coreCharacters={dataset.characters}
                    boost={dataset.boost}
                    expansion={mergedExpansion}
                    progress={progress}
                    onOpenStudio={handleOpenStudio}
                    onToggleMastered={toggleMastered}
                    onWritingComplete={markWritingCompleted}
                  />
                </Suspense>
              )}

              {route === 'phonetics' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Phòng luyện Phát âm &amp; Hán-Việt...
                    </div>
                  }
                >
                  <PhoneticsLabView
                    characters={dataset.characters}
                    boostVocab={dataset.boost.vocab}
                    expansionVocab={allLoadedExpansionVocab}
                    onEnsureWaveLoaded={ensureWaveLoaded}
                    curriculum={dataset.phoneticsCurriculum}
                    onOpenStudio={handleOpenStudio}
                  />
                </Suspense>
              )}

              {route === 'components' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Thư viện Bộ kiện...
                    </div>
                  }
                >
                  <ComponentsAndSourcesView
                    components={dataset.components}
                    availableChars={allAvailableChars}
                    composableSymbols={composableSymbols}
                    onOpenStudio={handleOpenStudio}
                    onTryComposeComponent={handleTryComposeComponent}
                  />
                </Suspense>
              )}

              {route === 'typing' && (
                <Suspense
                  fallback={
                    <div className="ancient-card rounded-2xl p-10 text-center text-sm font-medium text-[#524A42]">
                      Đang mở Phòng Tập Gõ &amp; Vẽ chữ...
                    </div>
                  }
                >
                  <TypingLabView
                    characters={dataset.characters}
                    masteredSet={new Set<string>()}
                    writingCompletedSet={writingCompletedSet}
                    onOpenStudio={handleOpenStudio}
                    onRecordWriting={markWritingCompleted}
                  />
                </Suspense>
              )}
            </>
          )}
        </main>

        {flashcardsOpen && dataset && (
          <Suspense fallback={null}>
            <FlashcardReviewPanel
              characters={dataset.characters}
              boostVocab={dataset.boost.vocab}
              expansionVocab={allLoadedExpansionVocab}
              dueCharSymbols={dueCharSymbols}
              progress={progress}
              onRecordReviewRating={recordReviewRating}
              onOpenStudio={handleOpenStudio}
              onClose={() => setFlashcardsOpen(false)}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}

export default App;

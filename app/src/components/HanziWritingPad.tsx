import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import type { CharacterJson } from 'hanzi-writer';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  Eye,
  Gauge,
  Grid,
  Layers,
  PenTool,
  Play,
  RotateCcw,
} from 'lucide-react';
import { COMPONENT_ROLE_STYLES, resolvePracticeBaseChar } from '../lib/composition';
import {
  getAppliedWritingRules,
  SEVEN_STROKE_RULES,
} from '../lib/writingRules';
import type { ComponentEntry, HanziEntry } from '../types/hanzi';
import { loadLocalStrokeData, type StrokeJsonPayload } from '../lib/strokes';

interface HanziWritingPadProps {
  entry: HanziEntry;
  allCharacters?: HanziEntry[];
  components?: ComponentEntry[];
  writingCompleted?: boolean;
  onWritingComplete: (char: string) => void;
  onSelectChar?: (char: string) => void;
}

type WritingMode = 'animate' | 'trace' | 'blind';

export function HanziWritingPad({
  entry,
  allCharacters = [],
  components = [],
  writingCompleted = false,
  onWritingComplete,
  onSelectChar,
}: HanziWritingPadProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const sessionIdRef = useRef<number>(0);

  const [mode, setMode] = useState<WritingMode>('animate');
  const [animSpeed, setAnimSpeed] = useState<0.6 | 1.1>(1.1);
  const [retryTick, setRetryTick] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Bấm "Xem nét" để xem thứ tự viết chuẩn hoặc chọn "Tô theo" / "Tự viết".',
  );
  const [mistakes, setMistakes] = useState<number>(0);
  const [currentStrokeIdx, setCurrentStrokeIdx] = useState<number | null>(null);
  const [quizPassed, setQuizPassed] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showStepGrid, setShowStepGrid] = useState<boolean>(false);
  const [stepScriptVariant, setStepScriptVariant] = useState<'simplified' | 'traditional'>(
    'simplified',
  );
  const [stepStrokeData, setStepStrokeData] = useState<StrokeJsonPayload | null>(null);
  const [stepGridError, setStepGridError] = useState<string | null>(null);
  const [showAllRules, setShowAllRules] = useState<boolean>(false);

  const appliedRules = useMemo(() => getAppliedWritingRules(entry), [entry]);
  const availableCharSet = useMemo(
    () => new Set(allCharacters.map((c) => c.char)),
    [allCharacters],
  );
  const hasTraditionalDiff = entry.traditional !== entry.char;
  const activeStepChar =
    hasTraditionalDiff && stepScriptVariant === 'traditional' ? entry.traditional : entry.char;

  const activeComponentIndex = useMemo(() => {
    if (currentStrokeIdx === null) return null;
    const idx = entry.structure.components.findIndex((c) =>
      c.stroke_indices?.includes(currentStrokeIdx),
    );
    return idx >= 0 ? idx : null;
  }, [currentStrokeIdx, entry.structure.components]);

  const startMode = useCallback(
    (writer: HanziWriter, targetMode: WritingMode) => {
      if (writerRef.current !== writer) {
        return;
      }
      const sessionId = ++sessionIdRef.current;
      if (typeof writer.cancelQuiz === 'function') {
        writer.cancelQuiz();
      }
      setMistakes(0);
      setQuizPassed(false);
      if (targetMode === 'animate') {
        setCurrentStrokeIdx(null);
        writer.showOutline();
        writer.showCharacter();
        setStatusMessage(`Đang chiếu thứ tự ${entry.writing.stroke_count} nét chuẩn...`);
        void Promise.resolve(
          writer.animateCharacter({
            onComplete: () => {
              if (writerRef.current !== writer || sessionIdRef.current !== sessionId) return;
              setStatusMessage('Đã chiếu xong! Hãy chuyển sang "Tô theo" hoặc "Tự viết".');
            },
          }),
        ).catch(() => {
          // Ignore cancelled/failed animations safely
        });
        return;
      }

      setCurrentStrokeIdx(0);
      if (targetMode === 'trace') {
        writer.showOutline();
        writer.hideCharacter();
        setStatusMessage('Dùng chuột hoặc ngón tay tô theo đường nét mờ trên ô chữ điền 田.');
      } else {
        writer.hideOutline();
        writer.hideCharacter();
        setStatusMessage('Thử tự viết không cần nét mờ — hệ thống sẽ chấm từng nét!');
      }

      void Promise.resolve(
        writer.quiz({
          showHintAfterMisses: targetMode === 'trace' ? 1 : 3,
          highlightOnComplete: true,
          onMistake: (strokeData) => {
            if (writerRef.current !== writer || sessionIdRef.current !== sessionId) return;
            setMistakes(strokeData.totalMistakes);
            setCurrentStrokeIdx(strokeData.strokeNum);
            setStatusMessage(
              `Nét thứ ${strokeData.strokeNum + 1} chưa đúng hướng. Hãy thử lại theo quy tắc bút thuận bên dưới.`,
            );
          },
          onCorrectStroke: (strokeData) => {
            if (writerRef.current !== writer || sessionIdRef.current !== sessionId) return;
            const nextIdx =
              strokeData.strokesRemaining > 0 ? strokeData.strokeNum + 1 : strokeData.strokeNum;
            setCurrentStrokeIdx(nextIdx);
            setStatusMessage(
              `Chuẩn nét ${strokeData.strokeNum + 1}/${entry.writing.stroke_count}! Còn ${strokeData.strokesRemaining} nét.`,
            );
          },
          onComplete: (summary) => {
            if (writerRef.current !== writer || sessionIdRef.current !== sessionId) return;
            setMistakes(summary.totalMistakes);
            setQuizPassed(true);
            setCurrentStrokeIdx(null);
            setStatusMessage(
              summary.totalMistakes === 0
                ? `Xuất sắc! Bạn viết đúng cả ${entry.writing.stroke_count} nét chữ ${entry.char} không sai nét nào.`
                : `Hoàn thành chữ ${entry.char} (${summary.totalMistakes} lần chỉnh nét).`,
            );
            onWritingComplete(entry.char);
          },
        }),
      ).catch(() => {
        // Ignore cancelled/failed quiz promises safely
      });
    },
    [entry.char, entry.writing.stroke_count, onWritingComplete],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;
    container.innerHTML = '';
    setLoadError(null);
    setQuizPassed(false);
    setMistakes(0);
    setCurrentStrokeIdx(null);
    setMode('animate');

    const writer = HanziWriter.create(container, entry.char, {
      width: 248,
      height: 248,
      padding: 16,
      showOutline: true,
      strokeColor: '#1C1917',
      outlineColor: '#D6C7B2',
      radicalColor: '#0F766E',
      drawingColor: '#B91C1C',
      highlightColor: '#C2410C',
      strokeAnimationSpeed: animSpeed,
      delayBetweenStrokes: animSpeed < 1 ? 380 : 240,
      charDataLoader: async (charName: string): Promise<CharacterJson> => {
        const res = await fetch(`/data/strokes/${encodeURIComponent(charName)}.json`);
        if (!res.ok) {
          throw new Error(`Thiếu dữ liệu nét viết cục bộ cho chữ ${charName}`);
        }
        return (await res.json()) as CharacterJson;
      },
      onLoadCharDataError: () => {
        if (!cancelled) {
          setLoadError(`Chưa tải được dữ liệu nét viết cho chữ ${entry.char}.`);
          setStatusMessage(
            `Không thể tải dữ liệu nét chữ ${entry.char}. Bấm "Làm mới khung viết" để thử lại.`,
          );
        }
      },
    });

    writerRef.current = writer;
    setStatusMessage(
      `Sẵn sàng tập viết chữ ${entry.char} (${entry.writing.stroke_count} nét — dữ liệu Make Me a Hanzi cục bộ).`,
    );

    return () => {
      cancelled = true;
      sessionIdRef.current += 1;
      if (typeof writer.pauseAnimation === 'function') {
        writer.pauseAnimation();
      }
      if (typeof writer.cancelQuiz === 'function') {
        writer.cancelQuiz();
      }
      writerRef.current = null;
      container.innerHTML = '';
    };
  }, [entry.char, entry.writing.stroke_count, animSpeed, retryTick]);

  useEffect(() => {
    if (!showStepGrid) return;
    let active = true;
    setStepGridError(null);
    loadLocalStrokeData(activeStepChar)
      .then((data) => {
        if (active) setStepStrokeData(data);
      })
      .catch(() => {
        if (active) {
          setStepStrokeData(null);
          setStepGridError(`Chưa có dữ liệu từng nét cho chữ ${activeStepChar}.`);
        }
      });
    return () => {
      active = false;
    };
  }, [showStepGrid, activeStepChar]);

  const handleSelectMode = (nextMode: WritingMode) => {
    if (loadError) {
      setRetryTick((n) => n + 1);
      return;
    }
    setMode(nextMode);
    if (writerRef.current) {
      startMode(writerRef.current, nextMode);
    }
  };

  const handleReset = () => {
    if (loadError) {
      setRetryTick((n) => n + 1);
      return;
    }
    handleSelectMode(mode);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-6 md:grid-cols-[270px_minmax(0,1fr)] md:items-start">
        <div className="flex flex-col items-center">
          <div
            className="hanzi-grid-bg relative flex h-[252px] w-[252px] touch-none select-none items-center justify-center rounded-2xl border-2 border-[#C8AE86] shadow-xs"
            aria-label={`Khung ô chữ điền tập viết chữ ${entry.char}`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 left-1.5 h-3 w-3 border-t-2 border-l-2 border-[#B91C1C]/40"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1.5 bottom-1.5 h-3 w-3 border-r-2 border-b-2 border-[#B91C1C]/40"
            />
            <div ref={containerRef} data-testid="hanzi-writer-target" />
            {loadError && (
              <div
                role="alert"
                className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[#FAF6EE]/95 p-4 text-center text-xs font-medium text-[#B91C1C]"
              >
                {loadError}
              </div>
            )}
          </div>

          <div className="mt-3 grid w-full max-w-[264px] grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleSelectMode('animate')}
              className={`inline-flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-xs font-semibold leading-tight transition ${
                mode === 'animate'
                  ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FFFFFF]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Xem nét</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMode('trace')}
              className={`inline-flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-xs font-semibold leading-tight transition ${
                mode === 'trace'
                  ? 'border-[#0F766E] bg-[#0F766E] text-[#FFFFFF]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Tô theo</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMode('blind')}
              className={`inline-flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-xs font-semibold leading-tight transition ${
                mode === 'blind'
                  ? 'border-[#C2410C] bg-[#C2410C] text-[#FFFFFF]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Tự viết</span>
            </button>
          </div>

          {/* Active Recall Toggle — Hide outline completely to test memory */}
          <button
            type="button"
            aria-pressed={mode === 'blind'}
            onClick={() => handleSelectMode(mode === 'blind' ? 'trace' : 'blind')}
            className={`mt-2 inline-flex min-h-[38px] w-full max-w-[272px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'blind'
                ? 'border-[#C2410C] bg-[#FFF1E6] text-[#C2410C] ring-1 ring-[#C2410C]/40'
                : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
            }`}
          >
            <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Tập viết theo trí nhớ — Ẩn nét mờ</span>
          </button>

          {/* Speed toggle + Step Grid trigger */}
          <div className="mt-2.5 grid w-full max-w-[272px] grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAnimSpeed((s) => (s === 1.1 ? 0.6 : 1.1))}
              className="inline-flex min-h-[38px] min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-2 py-1 text-[11px] font-semibold text-[#524A42] hover:bg-[#F3EAD9] sm:text-xs"
            >
              <Gauge className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>{animSpeed === 0.6 ? 'Chậm 0.6x' : 'Chuẩn 1.1x'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowStepGrid((v) => !v)}
              aria-expanded={showStepGrid}
              className={`inline-flex min-h-[38px] min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2 py-1 text-[11px] font-semibold transition-colors sm:text-xs ${
                showStepGrid
                  ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <Grid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Từng nét 1→{entry.writing.stroke_count}</span>
            </button>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div
            className={`rounded-xl border p-4 ${
              quizPassed || writingCompleted
                ? 'border-[#0F766E]/40 bg-[#ECFDF5]'
                : 'border-[#DFD2BC] bg-[#FAF6EE]/90'
            }`}
            role="status"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#524A42]">
                {(quizPassed || writingCompleted) && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                )}
                <span>Trạng thái tập viết {writingCompleted ? '· Đã hoàn thành' : ''}</span>
              </span>
              <span className="font-formula text-xs font-semibold text-[#524A42]">
                {entry.writing.stroke_count} nét · Sai: {mistakes}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">{statusMessage}</p>
          </div>

          {/* Component-by-Component Writing Breakdown */}
          <div className="rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Học viết theo Bộ kiện (Nhớ theo khối thay vì nhớ nét rời)</span>
              </h4>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {entry.structure.components.map((comp, idx) => {
                const style = COMPONENT_ROLE_STYLES[comp.role];
                const indices = comp.stroke_indices ?? [];
                const rangeLabel =
                  indices.length > 0
                    ? `Nét ${indices[0] + 1}–${indices[indices.length - 1] + 1}`
                    : '';
                const isDrawingThis = activeComponentIndex === idx;
                const practiceBaseChar =
                  comp.role === 'corrupted' || !onSelectChar
                    ? null
                    : resolvePracticeBaseChar(
                        comp.symbol,
                        entry.char,
                        components,
                        availableCharSet,
                      );

                return (
                  <div
                    key={`${comp.symbol}-${idx}`}
                    className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 transition-all ${style.bgClass} ${style.borderClass} ${
                      isDrawingThis ? 'ring-2 ring-[#B91C1C]' : ''
                    }`}
                  >
                    <span className="font-hanzi text-2xl leading-none text-[#1C1917]">
                      {comp.symbol}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-xs font-bold leading-tight ${style.textClass}`}>
                        Khối {idx + 1} · {style.shortTag}
                      </p>
                      <p className="text-[11px] text-[#524A42]">
                        {rangeLabel ? `${rangeLabel} (${indices.length} nét)` : comp.role_label_vi}
                      </p>
                      {practiceBaseChar && (
                        <button
                          type="button"
                          onClick={() => onSelectChar?.(practiceBaseChar)}
                          className="mt-1.5 inline-flex min-h-[32px] items-center rounded-lg border border-[#B91C1C]/25 bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                        >
                          Tập trước chữ {practiceBaseChar}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7 Golden Stroke-Order Rules */}
          <div className="rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#524A42]">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                <span>7 Quy tắc Bút thuận Vàng áp dụng cho {entry.char}</span>
              </h4>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {appliedRules.map((rule) => (
                <span
                  key={rule.id}
                  title={rule.explanationVi}
                  className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-2.5 py-1 text-xs font-semibold leading-snug text-[#B91C1C]"
                >
                  <span>
                    {rule.order}. {rule.titleVi}
                  </span>
                  <span className="font-hanzi text-[11px] text-[#991B1B]">({rule.zhLabel})</span>
                </span>
              ))}
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[#1C1917]">
              {entry.writing.stroke_order_rules_vi}
            </p>

            <div className="mt-3 border-t border-[#EFE5D5] pt-2.5">
              <button
                type="button"
                onClick={() => setShowAllRules((v) => !v)}
                aria-expanded={showAllRules}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
              >
                <span>
                  {showAllRules
                    ? 'Thu gọn trọn bộ 7 Quy tắc bút thuận vàng'
                    : 'Xem trọn bộ 7 Quy tắc bút thuận vàng để thuộc lòng'}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showAllRules ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showAllRules && (
                <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                  {SEVEN_STROKE_RULES.map((rule) => {
                    const isActiveRule = appliedRules.some((r) => r.id === rule.id);
                    return (
                      <li
                        key={rule.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          isActiveRule
                            ? 'border-[#B91C1C]/40 bg-[#FEF2F2]/60'
                            : 'border-[#DFD2BC] bg-[#FAF6EE]/70'
                        }`}
                      >
                        <p className="font-bold text-[#1C1917]">
                          {rule.order}. {rule.titleVi}{' '}
                          <span className="font-hanzi font-normal text-[#766B60]">
                            ({rule.zhLabel})
                          </span>
                        </p>
                        <p className="mt-0.5 leading-relaxed text-[#524A42]">
                          {rule.explanationVi}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <span className="text-[11px] text-[#766B60]">Ví dụ:</span>
                          {rule.exampleChars.map((ex) =>
                            availableCharSet.has(ex) && onSelectChar ? (
                              <button
                                key={`${rule.id}-${ex}`}
                                type="button"
                                onClick={() => onSelectChar(ex)}
                                className="rounded border border-[#DFD2BC] bg-[#FFFDF9] px-1.5 py-0.5 font-hanzi text-sm text-[#1C1917] hover:border-[#B91C1C] hover:text-[#B91C1C]"
                              >
                                {ex}
                              </button>
                            ) : (
                              <span
                                key={`${rule.id}-${ex}`}
                                className="rounded border border-[#DFD2BC] bg-[#FFFDF9] px-1.5 py-0.5 font-hanzi text-sm text-[#1C1917]"
                              >
                                {ex}
                              </span>
                            ),
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#1C1917] transition hover:bg-[#F3EAD9] sm:w-auto"
          >
            <RotateCcw className="h-4 w-4 shrink-0 text-[#524A42]" aria-hidden="true" />
            <span>Làm mới khung viết</span>
          </button>
        </div>
      </div>

      {/* Step-by-Step 1 -> N SVG Grid (inspired by xue-hanzi StrokeBox) */}
      {showStepGrid && (
        <div
          role="region"
          aria-label={`Lưới từng bước nét chữ ${activeStepChar}`}
          className="rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#1C1917]">
                Lưới từng bước nét 1 → {stepStrokeData?.strokes.length ?? entry.writing.stroke_count}{' '}
                ({activeStepChar})
              </h4>
              <p className="text-xs text-[#524A42]">
                Đen: nét đã viết · Đỏ chu sa: nét đang viết ở bước đó · Xám nhạt: nét còn lại.
              </p>
            </div>

            {hasTraditionalDiff && (
              <div className="flex items-center gap-1 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-1">
                <button
                  type="button"
                  onClick={() => setStepScriptVariant('simplified')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    stepScriptVariant === 'simplified'
                      ? 'bg-[#B91C1C] text-[#FFFFFF]'
                      : 'text-[#524A42]'
                  }`}
                >
                  Giản ({entry.char})
                </button>
                <button
                  type="button"
                  onClick={() => setStepScriptVariant('traditional')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    stepScriptVariant === 'traditional'
                      ? 'bg-[#B91C1C] text-[#FFFFFF]'
                      : 'text-[#524A42]'
                  }`}
                >
                  Phồn ({entry.traditional})
                </button>
              </div>
            )}
          </div>

          {stepGridError ? (
            <p className="mt-3 text-xs font-medium text-[#B91C1C]">{stepGridError}</p>
          ) : !stepStrokeData ? (
            <p className="mt-3 text-xs text-[#524A42]">Đang tải lưới bước nét...</p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {stepStrokeData.strokes.map((_, stepIdx) => (
                <div
                  key={`${activeStepChar}-step-${stepIdx}`}
                  className="hanzi-grid-bg relative flex aspect-square flex-col items-center justify-center rounded-xl border border-[#DFD2BC] p-1.5"
                >
                  <span className="font-formula absolute top-1 left-1.5 text-[10px] font-bold text-[#766B60]">
                    {stepIdx + 1}
                  </span>
                  <svg viewBox="0 0 1024 1024" className="h-full w-full">
                    <g transform="translate(0, 900) scale(1, -1)">
                      {stepStrokeData.strokes.map((d, i) => {
                        const fill =
                          i < stepIdx ? '#1C1917' : i === stepIdx ? '#B91C1C' : '#E2D6C3';
                        return <path key={i} d={d} fill={fill} />;
                      })}
                    </g>
                  </svg>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

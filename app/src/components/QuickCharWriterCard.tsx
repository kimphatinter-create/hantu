import { useCallback, useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import type { CharacterJson } from 'hanzi-writer';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Eye,
  PenTool,
  Play,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { loadLocalStrokeData } from '../lib/strokes';
import { speakMandarin, stopSpeech, TONE_META } from '../lib/tones';
import type {
  BoostVocabEntry,
  ExpansionVocabEntry,
  HanziEntry,
  SrsProgressItem,
} from '../types/hanzi';

interface QuickCharWriterCardProps {
  char: string;
  sentenceChars?: string[];
  onSelectChar?: (char: string) => void;
  coreEntry?: HanziEntry;
  boostEntry?: BoostVocabEntry;
  expansionEntry?: ExpansionVocabEntry;
  progressItem?: SrsProgressItem;
  onWritingComplete: (char: string) => void;
  onToggleMastered: (char: string) => void;
  onOpenStudio?: (char: string) => void;
  onClose?: () => void;
}

type PadMode = 'animate' | 'trace' | 'blind';

const DEFAULT_STATUS_MSG =
  'Bấm "Xem nét" để xem thứ tự bút thuận hoặc chọn "Tô theo" / "Tự viết".';

export function QuickCharWriterCard({
  char,
  sentenceChars = [],
  onSelectChar,
  coreEntry,
  boostEntry,
  expansionEntry,
  progressItem,
  onWritingComplete,
  onToggleMastered,
  onOpenStudio,
  onClose,
}: QuickCharWriterCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const sessionRef = useRef<number>(0);

  const [mode, setMode] = useState<PadMode>('animate');
  const [statusMsg, setStatusMsg] = useState<string>(DEFAULT_STATUS_MSG);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState<number>(0);
  const [quizPassed, setQuizPassed] = useState<boolean>(false);
  const [audioMsg, setAudioMsg] = useState<string>('');

  const pinyin =
    coreEntry?.pronunciation.pinyin ?? boostEntry?.pinyin ?? expansionEntry?.pinyin ?? '';
  const hanViet =
    coreEntry?.pronunciation.han_viet ?? boostEntry?.han_viet ?? expansionEntry?.han_viet ?? '';
  const meaningVi =
    coreEntry?.meaning_vi_short ?? boostEntry?.meaning_vi ?? expansionEntry?.meaning_vi ?? '';
  const toneNum = coreEntry?.pronunciation.tone ?? boostEntry?.tone ?? expansionEntry?.tone ?? 5;
  const strokeCount =
    coreEntry?.writing.stroke_count ??
    boostEntry?.stroke_count ??
    expansionEntry?.stroke_count ??
    null;
  const toneMeta = TONE_META[toneNum];

  const startMode = useCallback(
    (writer: HanziWriter, targetMode: PadMode) => {
      if (writerRef.current !== writer) return;
      const sid = ++sessionRef.current;
      if (typeof writer.cancelQuiz === 'function') {
        writer.cancelQuiz();
      }
      setQuizPassed(false);
      if (targetMode === 'animate') {
        writer.showOutline();
        writer.showCharacter();
        setStatusMsg(`Đang chiếu thứ tự nét chuẩn của chữ ${char}...`);
        void Promise.resolve(
          writer.animateCharacter({
            onComplete: () => {
              if (writerRef.current !== writer || sessionRef.current !== sid) return;
              setStatusMsg('Đã chiếu xong! Chuyển sang "Tô theo" hoặc "Tự viết" để luyện tay.');
            },
          }),
        ).catch(() => {});
        return;
      }

      if (targetMode === 'trace') {
        writer.showOutline();
        writer.hideCharacter();
        setStatusMsg('Tô theo đường nét mờ trên ô chữ điền 田.');
      } else {
        writer.hideOutline();
        writer.hideCharacter();
        setStatusMsg('Thử tự viết chữ này không cần nét mờ!');
      }

      void Promise.resolve(
        writer.quiz({
          showHintAfterMisses: targetMode === 'trace' ? 1 : 3,
          highlightOnComplete: true,
          onMistake: (sd) => {
            if (writerRef.current !== writer || sessionRef.current !== sid) return;
            setStatusMsg(`Nét ${sd.strokeNum + 1} hơi lệch hướng — thử kéo lại nhé!`);
          },
          onCorrectStroke: (sd) => {
            if (writerRef.current !== writer || sessionRef.current !== sid) return;
            setStatusMsg(`Chuẩn nét ${sd.strokeNum + 1}! Còn ${sd.strokesRemaining} nét.`);
          },
          onComplete: (summary) => {
            if (writerRef.current !== writer || sessionRef.current !== sid) return;
            setQuizPassed(true);
            setStatusMsg(
              summary.totalMistakes === 0
                ? `Xuất sắc! Bạn viết chuẩn chữ ${char} không sai nét nào.`
                : `Hoàn thành chữ ${char} (${summary.totalMistakes} lần chỉnh nét).`,
            );
            onWritingComplete(char);
          },
        }),
      ).catch(() => {});
    },
    [char, onWritingComplete],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = '';
    stopSpeech();
    setLoadError(null);
    setQuizPassed(false);
    setMode('animate');
    setStatusMsg(DEFAULT_STATUS_MSG);
    setAudioMsg('');

    const writer = HanziWriter.create(el, char, {
      width: 196,
      height: 196,
      padding: 12,
      showOutline: true,
      showCharacter: true,
      strokeAnimationSpeed: 1.1,
      delayBetweenStrokes: 200,
      strokeColor: '#1C1917',
      radicalColor: '#B91C1C',
      outlineColor: '#D6C8B2',
      drawingColor: '#0F766E',
      drawingWidth: 16,
      highlightColor: '#B91C1C',
      charDataLoader: (targetChar, onLoad, onError) => {
        loadLocalStrokeData(targetChar)
          .then((data) => onLoad(data as unknown as CharacterJson))
          .catch((err) => {
            setLoadError(`Chưa có dữ liệu nét viết cục bộ cho chữ "${targetChar}".`);
            if (typeof onError === 'function') {
              onError(err);
            }
          });
      },
      onLoadCharDataError: () => {
        setLoadError(`Chưa có dữ liệu nét viết cục bộ cho chữ "${char}".`);
      },
    });
    writerRef.current = writer;

    return () => {
      sessionRef.current += 1;
      stopSpeech();
      if (typeof writer.cancelQuiz === 'function') {
        writer.cancelQuiz();
      }
      writerRef.current = null;
      el.innerHTML = '';
    };
  }, [char, retryTick]);

  const handleSelectMode = (nextMode: PadMode) => {
    setMode(nextMode);
    if (writerRef.current) {
      startMode(writerRef.current, nextMode);
    }
  };

  return (
    <section
      aria-label={`Luyện viết nhanh chữ ${char}`}
      data-testid="quick-char-writer"
      className="ancient-card rounded-2xl border-[#0F766E]/35 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Bảng Tập Viết Nhanh · Chuẩn Bút Thuận
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-hanzi text-3xl font-bold leading-none text-[#1C1917]">
              {char}
            </span>
            {pinyin && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${toneMeta.bgColorClass} ${toneMeta.borderColorClass} ${toneMeta.textColorClass}`}
              >
                {pinyin}
              </span>
            )}
            {hanViet && (
              <span className="text-xs font-semibold text-[#524A42]">
                Hán-Việt: <strong className="text-[#1C1917]">{hanViet}</strong>
              </span>
            )}
            {strokeCount !== null && (
              <span className="rounded-md border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-semibold text-[#524A42]">
                {strokeCount} nét
              </span>
            )}
          </div>
          {meaningVi && <p className="mt-1 text-xs text-[#524A42]">{meaningVi}</p>}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng tập viết nhanh"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Sentence character selector strip when practicing a whole built sentence */}
      {sentenceChars.length > 1 && onSelectChar && (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-semibold text-[#766B60]">
            Chạm từng chữ trong câu để tập viết lần lượt:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sentenceChars.map((sc, idx) => {
              const active = sc === char;
              return (
                <button
                  key={`${sc}-${idx}`}
                  type="button"
                  onClick={() => onSelectChar(sc)}
                  className={`inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg px-2 font-hanzi text-lg font-medium transition-colors ${
                    active
                      ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-2xs'
                      : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
                  }`}
                >
                  {sc}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="relative flex h-[204px] w-[204px] shrink-0 touch-none items-center justify-center rounded-2xl border-2 border-[#DFD2BC] bg-[#FFFDF9] shadow-inner">
          <svg
            aria-hidden="true"
            viewBox="0 0 200 200"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line x1="100" y1="0" x2="100" y2="200" stroke="#E7DCC8" strokeDasharray="5 5" />
            <line x1="0" y1="100" x2="200" y2="100" stroke="#E7DCC8" strokeDasharray="5 5" />
            <line x1="0" y1="0" x2="200" y2="200" stroke="#F0E7D8" strokeDasharray="4 6" />
            <line x1="200" y1="0" x2="0" y2="200" stroke="#F0E7D8" strokeDasharray="4 6" />
          </svg>
          <div ref={containerRef} className="relative z-10 h-[196px] w-[196px]" />
        </div>

        <div className="w-full min-w-0 flex-1 space-y-3">
          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap">
            <button
              type="button"
              onClick={() => handleSelectMode('animate')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'animate'
                  ? 'bg-[#B91C1C] text-[#FFFFFF]'
                  : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Xem nét</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectMode('trace')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'trace'
                  ? 'bg-[#0F766E] text-[#FFFFFF]'
                  : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tô theo</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectMode('blind')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'blind'
                  ? 'bg-[#1C1917] text-[#FFFFFF]'
                  : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tự viết</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectMode(mode)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#524A42] hover:bg-[#F3EAD9]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Viết lại</span>
            </button>
          </div>

          <button
            type="button"
            aria-pressed={mode === 'blind'}
            onClick={() => handleSelectMode(mode === 'blind' ? 'trace' : 'blind')}
            className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors sm:w-auto ${
              mode === 'blind'
                ? 'border-[#C2410C] bg-[#FFF1E6] text-[#C2410C] ring-1 ring-[#C2410C]/40'
                : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
            }`}
          >
            <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Tập viết theo trí nhớ — Ẩn nét mờ</span>
          </button>

          {loadError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#B91C1C]"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setRetryTick((n) => n + 1)}
                className="inline-flex min-h-[36px] items-center rounded-lg border border-[#B91C1C]/35 bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                Thử tải lại
              </button>
            </div>
          ) : (
            <p
              className={`rounded-xl border p-2.5 text-xs leading-relaxed ${
                quizPassed
                  ? 'border-[#0F766E]/35 bg-[#E6F4F1] font-semibold text-[#0F766E]'
                  : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42]'
              }`}
            >
              {statusMsg}
            </p>
          )}

          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
            <button
              type="button"
              onClick={() => {
                const res = speakMandarin(char, 0.9, () => setAudioMsg(''));
                setAudioMsg(res.messageVi);
              }}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
            >
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>Nghe chữ {char}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMastered(char)}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                progressItem?.mastered
                  ? 'border border-[#0F766E]/35 bg-[#E6F4F1] text-[#0F766E]'
                  : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{progressItem?.mastered ? 'Đã thuộc' : 'Đánh dấu thuộc'}</span>
            </button>

            {coreEntry && onOpenStudio && (
              <button
                type="button"
                onClick={() => onOpenStudio(char)}
                className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] sm:col-span-1"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Mở Thẻ chữ 4 trụ cột</span>
              </button>
            )}
          </div>

          {audioMsg && (
            <p role="status" className="text-[11px] font-medium text-[#766B60]">
              {audioMsg}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

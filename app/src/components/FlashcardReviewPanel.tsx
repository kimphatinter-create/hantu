import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  Layers,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { speakMandarin, stopSpeech, TONE_META } from '../lib/tones';
import type {
  BoostVocabEntry,
  ExpansionVocabEntry,
  HanziEntry,
  ReviewRating,
  SrsProgressMap,
} from '../types/hanzi';

interface FlashcardReviewPanelProps {
  characters: HanziEntry[];
  boostVocab: BoostVocabEntry[];
  expansionVocab: ExpansionVocabEntry[];
  dueCharSymbols: string[];
  progress: SrsProgressMap;
  onRecordReviewRating: (char: string, rating: ReviewRating) => void;
  onOpenStudio: (char: string) => void;
  onClose: () => void;
}

interface FlashcardCardData {
  char: string;
  traditional: string;
  pinyin: string;
  tone: 1 | 2 | 3 | 4 | 5;
  hanViet: string;
  meaningVi: string;
  semanticHint: string | null;
  phoneticHint: string | null;
  formulaVi: string | null;
  exampleZh: string | null;
  examplePinyin: string | null;
  exampleVi: string | null;
  stageBadge: string;
}

const SM2_RATING_BUTTONS: { id: ReviewRating; label: string; sub: string; cls: string }[] = [
  {
    id: 'again',
    label: 'Quên',
    sub: 'Ôn lại (1d)',
    cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]',
  },
  {
    id: 'hard',
    label: 'Khó',
    sub: 'Nhắc sớm',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]',
  },
  {
    id: 'good',
    label: 'Nhớ',
    sub: 'Đúng lịch',
    cls: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]',
  },
  {
    id: 'easy',
    label: 'Rất chắc',
    sub: 'Giãn lịch',
    cls: 'border-[#0F766E]/40 bg-[#E6F4F1] text-[#0F766E] hover:bg-[#D1ECE6]',
  },
];

export function FlashcardReviewPanel({
  characters,
  boostVocab,
  expansionVocab,
  dueCharSymbols,
  progress,
  onRecordReviewRating,
  onOpenStudio,
  onClose,
}: FlashcardReviewPanelProps) {
  const cardByChar = useMemo(() => {
    const map = new Map<string, FlashcardCardData>();
    for (const c of characters) {
      const sem = c.structure.components.find((p) => p.role === 'semantic');
      const phon = c.structure.components.find((p) => p.role === 'phonetic');
      const ex = c.usage?.example_sentences?.[0] ?? null;
      map.set(c.char, {
        char: c.char,
        traditional: c.traditional,
        pinyin: c.pronunciation.pinyin,
        tone: c.pronunciation.tone,
        hanViet: c.pronunciation.han_viet,
        meaningVi: c.meaning_vi_short,
        semanticHint: sem ? `${sem.symbol} (${sem.meaning_or_sound_vi})` : null,
        phoneticHint: phon ? `${phon.symbol} (${phon.meaning_or_sound_vi})` : null,
        formulaVi: c.structure.formula_short_vi ?? c.structure.composition_formula_vi ?? null,
        exampleZh: ex?.zh ?? null,
        examplePinyin: ex?.pinyin ?? null,
        exampleVi: ex?.meaning_vi ?? null,
        stageBadge: `Chặng 1 · HSK ${c.hsk_level}`,
      });
    }
    for (const b of boostVocab) {
      if (map.has(b.char)) continue;
      map.set(b.char, {
        char: b.char,
        traditional: b.traditional,
        pinyin: b.pinyin,
        tone: b.tone,
        hanViet: b.han_viet,
        meaningVi: b.meaning_vi,
        semanticHint: b.semantic_part ? `Nghĩa phù ${b.semantic_part}` : null,
        phoneticHint: b.phonetic_part ? `Thanh phù ${b.phonetic_part}` : null,
        formulaVi: b.ids && b.ids !== b.char ? `IDS: ${b.ids}` : null,
        exampleZh: b.example?.zh ?? null,
        examplePinyin: b.example?.pinyin ?? null,
        exampleVi: b.example?.meaning_vi ?? null,
        stageBadge: `Chặng 2 · HSK ${b.hsk_level}`,
      });
    }
    for (const e of expansionVocab) {
      if (map.has(e.char)) continue;
      map.set(e.char, {
        char: e.char,
        traditional: e.traditional,
        pinyin: e.pinyin,
        tone: e.tone,
        hanViet: e.han_viet,
        meaningVi: e.meaning_vi,
        semanticHint: e.semantic_part ? `Nghĩa phù ${e.semantic_part}` : null,
        phoneticHint: e.phonetic_part ? `Thanh phù ${e.phonetic_part}` : null,
        formulaVi: e.ids && e.ids !== e.char ? `IDS: ${e.ids}` : null,
        exampleZh: e.example?.zh ?? null,
        examplePinyin: e.example?.pinyin ?? null,
        exampleVi: e.example?.meaning_vi ?? null,
        stageBadge: `Chặng ${e.wave} · HSK ${e.hsk_level}`,
      });
    }
    return map;
  }, [characters, boostVocab, expansionVocab]);

  // Freeze initial session deck so rating cards doesn't shift indices mid-session
  const [deckMode] = useState<'due' | 'learned' | 'starter'>(() => {
    if (dueCharSymbols.length > 0) return 'due';
    if (Object.keys(progress).length > 0) return 'learned';
    return 'starter';
  });

  const [sessionChars, setSessionChars] = useState<string[]>(() => {
    if (dueCharSymbols.length > 0) {
      return dueCharSymbols.slice(0, 25);
    }
    const studied = Object.values(progress)
      .sort((a, b) => Date.parse(a.lastStudiedAt) - Date.parse(b.lastStudiedAt))
      .map((item) => item.char)
      .filter((ch) => cardByChar.has(ch));
    if (studied.length > 0) {
      return studied.slice(0, 15);
    }
    return characters.slice(0, 10).map((c) => c.char);
  });

  const resolvedDeck = useMemo(
    () =>
      sessionChars
        .map((ch) => cardByChar.get(ch))
        .filter((item): item is FlashcardCardData => Boolean(item)),
    [sessionChars, cardByChar],
  );

  const [cardIndex, setCardIndex] = useState<number>(0);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [stats, setStats] = useState<{ reviewed: number; goodOrEasy: number; againOrHard: number }>({
    reviewed: 0,
    goodOrEasy: 0,
    againOrHard: 0,
  });

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const isDone = resolvedDeck.length > 0 && cardIndex >= resolvedDeck.length;
  const activeCard = !isDone ? resolvedDeck[cardIndex] ?? null : null;
  const activeTone = activeCard ? TONE_META[activeCard.tone] ?? TONE_META[5] : TONE_META[5];

  const handleRate = (rating: ReviewRating) => {
    if (!activeCard) return;
    stopSpeech();
    setAudioNotice('');
    onRecordReviewRating(activeCard.char, rating);
    setStats((prev) => ({
      reviewed: prev.reviewed + 1,
      goodOrEasy: prev.goodOrEasy + (rating === 'good' || rating === 'easy' ? 1 : 0),
      againOrHard: prev.againOrHard + (rating === 'again' || rating === 'hard' ? 1 : 0),
    }));
    setFlipped(false);
    setShowHint(false);
    setCardIndex((prev) => prev + 1);
  };

  const handleRestart = () => {
    stopSpeech();
    setAudioNotice('');
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setStats({ reviewed: 0, goodOrEasy: 0, againOrHard: 0 });
    if (sessionChars.length === 0) {
      setSessionChars(characters.slice(0, 10).map((c) => c.char));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Phiên ôn tập Flashcard 2 mặt SM-2"
      data-testid="flashcard-review-panel"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/55 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="ancient-card relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl border-[#C8AE86] bg-[#FFFDF9] p-4 shadow-xl sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#B91C1C] via-[#C8AE86] to-[#0F766E]"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#EFE5D5] pb-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#B91C1C]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {deckMode === 'due'
                  ? 'Ôn Flashcard SM-2 · Đến hạn'
                  : deckMode === 'learned'
                    ? 'Ôn Flashcard SM-2 · Chữ đã học'
                    : 'Ôn Flashcard nhanh · 10 chữ khởi động'}
              </span>
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#524A42] tabular-nums">
              {isDone
                ? `Hoàn thành ${stats.reviewed} thẻ`
                : `Thẻ ${Math.min(cardIndex + 1, resolvedDeck.length)} / ${resolvedDeck.length}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            aria-label="Đóng phiên ôn Flashcard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Progress rail */}
        {resolvedDeck.length > 0 && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5D5]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#B91C1C] to-[#0F766E] transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.round((cardIndex / resolvedDeck.length) * 100))}%`,
              }}
            />
          </div>
        )}

        {/* Body */}
        {isDone ? (
          <div className="py-6 text-center" data-testid="flashcard-review-complete">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] text-[#0F766E]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-lg font-bold text-[#1C1917]">
              Hoàn thành phiên ôn Flashcard!
            </h2>
            <p className="mt-1 text-sm text-[#524A42]">
              Bạn đã chấm <strong>{stats.reviewed}</strong> chữ theo lịch ngắt quãng SM-2.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#0F766E]/30 bg-[#E6F4F1] p-3">
                <p className="font-bold text-[#0F766E] text-lg tabular-nums">{stats.goodOrEasy}</p>
                <p className="font-semibold text-[#1C1917]">Nhớ / Rất chắc</p>
              </div>
              <div className="rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] p-3">
                <p className="font-bold text-[#B45309] text-lg tabular-nums">{stats.againOrHard}</p>
                <p className="font-semibold text-[#1C1917]">Quên / Khó (nhắc sớm)</p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ôn lại lượt này</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  onClose();
                }}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#B91C1C] px-5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
              >
                Đóng phiên ôn
              </button>
            </div>
          </div>
        ) : !activeCard ? (
          <div className="py-8 text-center text-sm text-[#524A42]">
            Chưa có thẻ nào sẵn sàng để ôn. Hãy học thêm chữ mới trước nhé.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Front Side */}
            <div className="flex flex-col items-center rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/80 px-4 py-5 text-center">
              <span className="rounded-full border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-semibold text-[#524A42]">
                {activeCard.stageBadge}
              </span>
              <span className="mt-3 font-hanzi text-7xl font-medium leading-none text-[#1C1917] sm:text-8xl">
                {activeCard.char}
              </span>
              {activeCard.traditional !== activeCard.char && (
                <span className="mt-1.5 text-xs text-[#766B60]">
                  Phồn thể: <strong className="font-hanzi text-sm text-[#1C1917]">{activeCard.traditional}</strong>
                </span>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = speakMandarin(activeCard.char, 0.9, () => setAudioNotice(''));
                    setAudioNotice(res.messageVi);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#FEF2F2]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                  <span>Nghe phát âm</span>
                </button>

                {!flipped && (activeCard.semanticHint || activeCard.phoneticHint || activeCard.formulaVi) && (
                  <button
                    type="button"
                    aria-pressed={showHint}
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#E6F4F1] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#D5ECE7]"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showHint ? 'Ẩn gợi ý' : 'Gợi ý bộ kiện'}</span>
                  </button>
                )}
              </div>

              {!flipped && showHint && (
                <div className="mt-3 w-full rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-2 text-left text-xs text-[#524A42]">
                  {activeCard.semanticHint && <p>• {activeCard.semanticHint}</p>}
                  {activeCard.phoneticHint && <p>• {activeCard.phoneticHint}</p>}
                  {!activeCard.semanticHint && !activeCard.phoneticHint && activeCard.formulaVi && (
                    <p>{activeCard.formulaVi}</p>
                  )}
                </div>
              )}

              {audioNotice && (
                <p role="status" className="mt-2 text-[11px] font-medium text-[#766B60]">
                  {audioNotice}
                </p>
              )}
            </div>

            {/* Flip Button OR Back Side */}
            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2.5 text-sm font-bold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#991B1B]"
              >
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Lật thẻ xem đáp án</span>
              </button>
            ) : (
              <div className="space-y-3.5" data-testid="flashcard-back-side">
                <div className="rounded-2xl border border-[#DFD2BC] bg-[#FFFDF9] p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-bold ${activeTone.bgColorClass} ${activeTone.borderColorClass} ${activeTone.textColorClass}`}
                    >
                      {activeCard.pinyin}
                    </span>
                    <span className="text-xs font-semibold text-[#524A42]">
                      Hán-Việt: <strong className="text-[#B91C1C]">{activeCard.hanViet}</strong>
                    </span>
                  </div>

                  <p className="mt-2 text-base font-bold leading-snug text-[#1C1917]">
                    {activeCard.meaningVi}
                  </p>

                  {(activeCard.semanticHint || activeCard.phoneticHint || activeCard.formulaVi) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                      {activeCard.semanticHint && (
                        <span className="rounded-lg border border-[#0F766E]/30 bg-[#E6F4F1] px-2 py-0.5 font-semibold text-[#0F766E]">
                          {activeCard.semanticHint}
                        </span>
                      )}
                      {activeCard.phoneticHint && (
                        <span className="rounded-lg border border-[#C2410C]/30 bg-[#FFF1E6] px-2 py-0.5 font-semibold text-[#C2410C]">
                          {activeCard.phoneticHint}
                        </span>
                      )}
                      {!activeCard.semanticHint && !activeCard.phoneticHint && activeCard.formulaVi && (
                        <span className="rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 font-medium text-[#524A42]">
                          {activeCard.formulaVi}
                        </span>
                      )}
                    </div>
                  )}

                  {activeCard.exampleZh && (
                    <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-[#EFE5D5] bg-[#FAF6EE]/80 p-2.5">
                      <div className="min-w-0">
                        <p className="font-hanzi text-sm font-medium text-[#1C1917]">
                          {activeCard.exampleZh}
                        </p>
                        {activeCard.examplePinyin && (
                          <p className="font-formula text-[11px] font-semibold text-[#0F766E]">
                            {activeCard.examplePinyin}
                          </p>
                        )}
                        {activeCard.exampleVi && (
                          <p className="text-[11px] text-[#524A42]">{activeCard.exampleVi}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Nghe câu ví dụ ${activeCard.exampleZh}`}
                        onClick={() => {
                          const res = speakMandarin(activeCard.exampleZh!, 0.9, () =>
                            setAudioNotice(''),
                          );
                          setAudioNotice(res.messageVi);
                        }}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeech();
                        onClose();
                        onOpenStudio(activeCard.char);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#E6F4F1]"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mở Thẻ chữ chi tiết</span>
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-center text-xs font-bold text-[#524A42]">
                    Bạn nhớ chữ này ở mức nào?
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SM2_RATING_BUTTONS.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleRate(btn.id)}
                        className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-colors ${btn.cls}`}
                      >
                        <span className="text-xs font-bold leading-tight">{btn.label}</span>
                        <span className="mt-0.5 text-[10px] opacity-85">{btn.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Keyboard,
  Loader2,
  PenTool,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { loadHandwritingIndex, loadTypingIndex } from '../data/loader';
import { recognizeHandwriting } from '../lib/handwritingRecognizer';
import {
  filterByPhoneticColor,
  findVietnameseSynonyms,
  lookupCandidates,
} from '../lib/pinyinIme';
import { speakMandarin } from '../lib/tones';
import type {
  HandwritingIndexDataset,
  HanziEntry,
  TypingCharEntry,
  TypingIndexDataset,
  TypingScheme,
} from '../types/hanzi';
import { HandwritingPad } from './HandwritingPad';
import { ShuangpinKeyboard } from './ShuangpinKeyboard';

interface TypingLabViewProps {
  characters: HanziEntry[];
  masteredSet: Set<string>;
  writingCompletedSet: Set<string>;
  onOpenStudio: (char: string) => void;
  onRecordWriting: (char: string) => void;
}

type LabMode = 'draw' | 'type';
type PhoneticFilterMode = 'same_pinyin' | 'same_initial' | 'same_final';
type TypingLevel = 'v_warmup' | 'single' | 'compound' | 'sentence';

function toHanziEntryAdapter(
  tChar: TypingCharEntry,
  wave1Map: Map<string, HanziEntry>,
): HanziEntry {
  const existing = wave1Map.get(tChar.c);
  if (existing) return existing;
  return {
    char: tChar.c,
    traditional: tChar.c,
    hsk_level: tChar.w,
    meaning_vi_short: tChar.m,
    pronunciation: {
      pinyin: tChar.p,
      pinyin_numbered: `${tChar.k}${tChar.t}`,
      tone: (tChar.t >= 1 && tChar.t <= 5 ? tChar.t : 5) as 1 | 2 | 3 | 4 | 5,
      initial: tChar.i,
      final: tChar.f,
      han_viet: tChar.hv,
      han_viet_example_vi: '',
      vietnamese_pronunciation_tip: '',
      ytenx_sound_bridge: '',
    },
    etymology: {
      luc_thu: 'hinh_thanh',
      luc_thu_label_vi: 'Hình thanh',
      original_meaning_vi: tChar.m,
      meaning_evolution_vi: tChar.m,
      story_vi: tChar.m,
      mnemonic_vi: null,
      evolution_stages: [],
      sources: [],
      verification_status: 'cross_checked',
    },
    structure: {
      ids: '',
      layout_vi: '',
      radical_kangxi: { symbol: '', index: 0, name_vi: '' },
      components: [],
      phonetic_series_id: null,
      phonetic_family_examples: [],
      composition_formula_vi: '',
      compound_words: [],
      confusable_chars: [],
    },
    writing: {
      stroke_count: tChar.s || 4,
      stroke_order_rules_vi: '',
      hanzi_writer_compatible: true,
      makemeahanzi_source: true,
    },
  };
}

function ColorCodedPinyin({
  initial,
  final,
  pinyin,
  size = 'sm',
}: {
  initial: string;
  final: string;
  pinyin: string;
  size?: 'sm' | 'lg';
}) {
  const cls = size === 'lg' ? 'text-base sm:text-lg font-bold' : 'text-xs font-bold';
  if (!initial) {
    return <span className={`${cls} text-[#0F766E]`}>{pinyin}</span>;
  }
  const lower = pinyin.toLowerCase();
  const splitIdx = lower.startsWith(initial) ? initial.length : 0;
  if (splitIdx === 0) {
    return <span className={`${cls} text-[#0F766E]`}>{pinyin}</span>;
  }
  return (
    <span className={cls} title={`Thanh mẫu: ${initial} · Vận mẫu: ${final}`}>
      <span className="text-[#B91C1C]">{pinyin.slice(0, splitIdx)}</span>
      <span className="text-[#0F766E]">{pinyin.slice(splitIdx)}</span>
    </span>
  );
}

export function TypingLabView({
  characters,
  writingCompletedSet,
  onOpenStudio,
  onRecordWriting,
}: TypingLabViewProps) {
  const [typingIndex, setTypingIndex] = useState<TypingIndexDataset | null>(null);
  const [hwIndex, setHwIndex] = useState<HandwritingIndexDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [labMode, setLabMode] = useState<LabMode>('draw');
  const [scheme, setScheme] = useState<TypingScheme>('xiaohe');

  // Draw & lookup state
  const [drawMatches, setDrawMatches] = useState<Array<{ char: string; score: number }>>([]);
  const [selectedChar, setSelectedChar] = useState<string>('明');
  const [phoneticFilter, setPhoneticFilter] = useState<PhoneticFilterMode>('same_initial');

  // Typing drill state
  const [typingLevel, setTypingLevel] = useState<TypingLevel>('v_warmup');
  const [waveFilter, setWaveFilter] = useState<1 | 2 | 3 | 4>(1);
  const [useWebIme, setUseWebIme] = useState(true);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [dictationMode, setDictationMode] = useState(false);
  const [drillIdx, setDrillIdx] = useState(0);
  const [rawInput, setRawInput] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [stats, setStats] = useState({ correct: 0, attempts: 0, streak: 0 });
  const sessionStartRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([loadTypingIndex(), loadHandwritingIndex()])
      .then(([tIdx, hIdx]) => {
        if (cancelled) return;
        setTypingIndex(tIdx);
        setHwIndex(hIdx);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu gõ phím.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const wave1Map = useMemo(() => {
    const map = new Map<string, HanziEntry>();
    for (const c of characters) map.set(c.char, c);
    return map;
  }, [characters]);

  const charMap = useMemo(() => {
    const map = new Map<string, TypingCharEntry>();
    if (!typingIndex) return map;
    for (const entry of typingIndex.chars) {
      map.set(entry.c, entry);
    }
    return map;
  }, [typingIndex]);

  const selectedTypingChar = useMemo(() => {
    return charMap.get(selectedChar) ?? typingIndex?.chars[0] ?? null;
  }, [charMap, selectedChar, typingIndex]);

  const selectedHanziAdapter = useMemo(() => {
    if (!selectedTypingChar) return null;
    return toHanziEntryAdapter(selectedTypingChar, wave1Map);
  }, [selectedTypingChar, wave1Map]);

  const synonymData = useMemo(() => {
    if (!typingIndex || !selectedTypingChar) {
      return { keywords: [], related: [] as TypingCharEntry[] };
    }
    return findVietnameseSynonyms(selectedTypingChar.c, typingIndex, 12);
  }, [typingIndex, selectedTypingChar]);

  const phoneticBank = useMemo(() => {
    if (!typingIndex || !selectedTypingChar) return [];
    return filterByPhoneticColor(selectedTypingChar, phoneticFilter, typingIndex.chars, 18);
  }, [typingIndex, selectedTypingChar, phoneticFilter]);

  const handleStrokesChange = (strokes: Array<Array<[number, number]>>) => {
    if (!hwIndex || strokes.length === 0) {
      setDrawMatches([]);
      return;
    }
    const matches = recognizeHandwriting(strokes, hwIndex, 8);
    setDrawMatches(matches);
    if (matches.length > 0) {
      setSelectedChar(matches[0].char);
    }
  };

  // Build current typing drill queue
  const drillItems = useMemo(() => {
    if (!typingIndex) return [];
    if (typingLevel === 'v_warmup') {
      return typingIndex.v_warmup
        .map((c) => charMap.get(c))
        .filter((x): x is TypingCharEntry => Boolean(x))
        .map((x) => ({
          zh: x.c,
          pinyin: x.p,
          plain: x.k,
          xiaohe: x.x,
          meaningVi: `${x.hv ? `${x.hv} · ` : ''}${x.m}`,
          charEntry: x,
        }));
    }
    if (typingLevel === 'single') {
      return typingIndex.chars
        .filter((c) => c.w === waveFilter)
        .slice(0, 60)
        .map((x) => ({
          zh: x.c,
          pinyin: x.p,
          plain: x.k,
          xiaohe: x.x,
          meaningVi: `${x.hv ? `${x.hv} · ` : ''}${x.m}`,
          charEntry: x,
        }));
    }
    if (typingLevel === 'compound') {
      return typingIndex.compounds.slice(0, 60).map(([zh, plain, xiaohe, pinyin, meaningVi]) => ({
        zh,
        pinyin,
        plain,
        xiaohe,
        meaningVi,
        charEntry: undefined,
      }));
    }
    return typingIndex.sentences.map(([zh, plain, xiaohe, pinyin, meaningVi]) => ({
      zh,
      pinyin,
      plain,
      xiaohe,
      meaningVi,
      charEntry: undefined,
    }));
  }, [typingIndex, typingLevel, waveFilter, charMap]);

  const currentDrill = drillItems.length > 0 ? drillItems[drillIdx % drillItems.length] : null;

  const imeCandidates = useMemo(() => {
    if (!typingIndex || !useWebIme || labMode !== 'type') return [];
    return lookupCandidates(rawInput, scheme, typingIndex.chars, typingIndex.compounds, 5);
  }, [typingIndex, useWebIme, labMode, rawInput, scheme]);

  const highlightKeys = useMemo(() => {
    if (labMode === 'draw') {
      if (!selectedTypingChar) return [];
      const code = scheme === 'xiaohe' ? selectedTypingChar.x : selectedTypingChar.k;
      return Array.from(new Set(code.split('')));
    }
    if (!currentDrill) return [];
    const targetCode = scheme === 'xiaohe' ? currentDrill.xiaohe : currentDrill.plain;
    const typedClean = rawInput.toLowerCase().replace(/[^a-z]/g, '');
    if (typedClean.length < targetCode.length) {
      return [targetCode[typedClean.length]];
    }
    return [];
  }, [labMode, selectedTypingChar, scheme, currentDrill, rawInput]);

  const commitTypedText = (text: string) => {
    if (!currentDrill) return;
    if (sessionStartRef.current === null) {
      sessionStartRef.current = Date.now();
    }
    const cleanTarget = currentDrill.zh.replace(/[，。！？、,.!? ]/g, '');
    const cleanText = text.replace(/[，。！？、,.!? ]/g, '');
    const isMatch = cleanText === cleanTarget || text === currentDrill.zh;
    setStats((prev) => ({
      correct: prev.correct + (isMatch ? 1 : 0),
      attempts: prev.attempts + 1,
      streak: isMatch ? prev.streak + 1 : 0,
    }));
    if (isMatch) {
      setFeedbackMsg(`Chính xác: ${currentDrill.zh} (${currentDrill.pinyin})`);
      void speakMandarin(currentDrill.zh);
      setRawInput('');
      setDrillIdx((idx) => (idx + 1) % Math.max(1, drillItems.length));
    } else {
      setFeedbackMsg(`Bạn vừa chọn "${text}", mục tiêu là "${currentDrill.zh}". Thử lại nhé!`);
      setRawInput('');
    }
  };

  const handleTypingKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!useWebIme || isComposing) return;
    if (imeCandidates.length > 0) {
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (imeCandidates[idx]) {
          e.preventDefault();
          commitTypedText(imeCandidates[idx].text);
          return;
        }
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        commitTypedText(imeCandidates[0].text);
        return;
      }
    }
    if (e.key === 'Tab' && currentDrill) {
      e.preventDefault();
      void speakMandarin(currentDrill.zh);
    }
  };

  const handleTypingInputChange = (val: string) => {
    setRawInput(val);
    if (!useWebIme && !isComposing && currentDrill) {
      const cleanVal = val.trim();
      const cleanTarget = currentDrill.zh.replace(/[，。！？、,.!? ]/g, '');
      if (cleanVal === currentDrill.zh || cleanVal === cleanTarget) {
        commitTypedText(cleanVal);
      }
    }
  };

  const elapsedMinutes =
    sessionStartRef.current !== null
      ? Math.max(0.25, (Date.now() - sessionStartRef.current) / 60000)
      : 1;
  const speedCpm = Math.round(stats.correct / elapsedMinutes);
  const accuracyPct =
    stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : 100;

  if (loading) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-8 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#B91C1C]" />
        <p className="text-sm font-medium text-[#524A42]">
          Đang tải chỉ mục vẽ nét & bộ gõ 2.500 chữ Hán…
        </p>
      </div>
    );
  }

  if (loadError || !typingIndex) {
    return (
      <div className="rounded-3xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-6 text-center text-sm text-[#B91C1C]">
        {loadError ?? 'Không thể tải dữ liệu tập gõ.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B91C1C]/30 bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>2.500 chữ · Nhận dạng nét + Song bính</span>
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#1C1917] sm:text-2xl">
              Vẽ chữ tra nghĩa, chọn Thanh–Vận & Tập gõ phím tiếng Trung
            </h1>
            <p className="mt-1 text-xs text-[#524A42] sm:text-sm">
              Vẽ tay để tìm chữ cùng nghĩa tiếng Việt, xem kho chữ tô màu{' '}
              <strong className="text-[#B91C1C]">Thanh mẫu</strong> –{' '}
              <strong className="text-[#0F766E]">Vận mẫu</strong>, rồi luyện viết nét và gõ Toàn bính / Song bính Tiểu Hạc.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Tabs */}
            <div
              role="tablist"
              aria-label="Chế độ học gõ phím"
              className="inline-flex rounded-xl border border-[#DFD2BC] bg-[#F3EAD9]/80 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={labMode === 'draw'}
                onClick={() => setLabMode('draw')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  labMode === 'draw'
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-xs ring-1 ring-[#C8AE86]/70'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                <span>1. Vẽ chữ & Nghĩa Việt</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={labMode === 'type'}
                onClick={() => setLabMode('type')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  labMode === 'type'
                    ? 'bg-[#FFFDF9] text-[#0F766E] shadow-xs ring-1 ring-[#C8AE86]/70'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>2. Luyện gõ phím</span>
              </button>
            </div>

            {/* Pinyin Scheme Toggle */}
            <div
              role="group"
              aria-label="Chọn kiểu gõ Pinyin"
              className="inline-flex rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] p-1"
            >
              <button
                type="button"
                onClick={() => setScheme('quanpin')}
                aria-pressed={scheme === 'quanpin'}
                className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  scheme === 'quanpin'
                    ? 'bg-[#1C1917] text-[#FAF6EE]'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                Toàn bính
              </button>
              <button
                type="button"
                onClick={() => setScheme('xiaohe')}
                aria-pressed={scheme === 'xiaohe'}
                className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  scheme === 'xiaohe'
                    ? 'bg-[#B91C1C] text-[#FAF6EE]'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                Song bính Tiểu Hạc
              </button>
            </div>
          </div>
        </div>
      </section>

      {labMode === 'draw' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Handwriting + Hanzi Writer Pad */}
            <div className="lg:col-span-5">
              <HandwritingPad
                selectedEntry={selectedHanziAdapter}
                writingCompleted={
                  selectedTypingChar ? writingCompletedSet.has(selectedTypingChar.c) : false
                }
                onStrokesChange={handleStrokesChange}
                onWritingComplete={onRecordWriting}
              />
            </div>

            {/* Right: Recognition + Selected Card + Vietnamese Synonyms + Color-Coded Bank */}
            <div className="space-y-4 lg:col-span-7">
              {/* Row 1: Handwriting Recognition Candidates */}
              <section className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-5">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                    <Sparkles className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                    <span>Kết quả nhận dạng nét vẽ</span>
                  </h2>
                  <span className="text-[11px] font-medium text-[#766B60]">
                    {drawMatches.length > 0
                      ? `Tìm thấy ${drawMatches.length} chữ khớp nhất`
                      : 'Vẽ vào ô bên trái để nhận dạng'}
                  </span>
                </div>
                {drawMatches.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {drawMatches.map((m) => {
                      const entry = charMap.get(m.char);
                      const isSel = selectedChar === m.char;
                      return (
                        <button
                          key={m.char}
                          type="button"
                          onClick={() => {
                            setSelectedChar(m.char);
                            void speakMandarin(m.char);
                          }}
                          className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition-all ${
                            isSel
                              ? 'border-[#B91C1C] bg-[#FEF2F2] ring-1 ring-[#B91C1C]/40'
                              : 'border-[#DFD2BC] bg-[#FAF6EE] hover:border-[#C8AE86]'
                          }`}
                        >
                          <span className="font-hanzi text-xl font-bold text-[#1C1917]">
                            {m.char}
                          </span>
                          {entry && (
                            <span className="flex flex-col leading-tight">
                              <ColorCodedPinyin
                                initial={entry.i}
                                final={entry.f}
                                pinyin={entry.p}
                              />
                              <span className="text-[10px] font-semibold text-[#B45309]">
                                {entry.x} · {m.score}%
                              </span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#766B60]">
                    Mẹo: Có thể vẽ chữ đơn giản như <strong>日, 月, 明, 木, 水, 人, 大, 看</strong> hoặc bấm vào bất kỳ chữ nào bên dưới để tra nghĩa & luyện gõ.
                  </p>
                )}
              </section>

              {/* Selected Character Strip */}
              {selectedTypingChar && (
                <section
                  data-testid="typing-selected-char-card"
                  className="rounded-3xl border border-[#C8AE86] bg-[#FFFDF9] p-4 shadow-xs sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE] font-hanzi text-4xl font-bold text-[#1C1917]">
                        {selectedTypingChar.c}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <ColorCodedPinyin
                            initial={selectedTypingChar.i}
                            final={selectedTypingChar.f}
                            pinyin={selectedTypingChar.p}
                            size="lg"
                          />
                          <span className="rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-2 py-0.5 text-xs font-bold text-[#B45309]">
                            Song bính: {selectedTypingChar.x.split('').join(' + ')}
                          </span>
                          {selectedTypingChar.hv && (
                            <span className="rounded-full border border-[#DFD2BC] bg-[#FAF6EE] px-2 py-0.5 text-xs font-semibold text-[#524A42]">
                              Hán-Việt: {selectedTypingChar.hv}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-medium text-[#1C1917]">
                          {selectedTypingChar.m}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void speakMandarin(selectedTypingChar.c)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Nghe</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStudio(selectedTypingChar.c)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mở Thẻ chữ</span>
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Row 2: Vietnamese Synonym Group */}
              <section
                data-testid="vietnamese-synonyms-panel"
                className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-5"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#1C1917]">
                    Chữ cùng / gần nghĩa tiếng Việt
                  </h2>
                  {synonymData.keywords.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {synonymData.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full border border-[#0F766E]/25 bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {synonymData.related.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {synonymData.related.map((item) => (
                      <button
                        key={item.c}
                        type="button"
                        onClick={() => {
                          setSelectedChar(item.c);
                          void speakMandarin(item.c);
                        }}
                        className={`flex min-h-[48px] items-center gap-2 rounded-xl border p-2 text-left transition-all ${
                          selectedChar === item.c
                            ? 'border-[#B91C1C] bg-[#FEF2F2]'
                            : 'border-[#DFD2BC] bg-[#FAF6EE]/80 hover:border-[#C8AE86]'
                        }`}
                      >
                        <span className="font-hanzi text-2xl font-bold text-[#1C1917]">
                          {item.c}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <ColorCodedPinyin
                              initial={item.i}
                              final={item.f}
                              pinyin={item.p}
                            />
                            <span className="text-[10px] font-bold text-[#B45309]">
                              {item.x}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-[#524A42]">{item.m}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#766B60]">
                    Chữ này có nghĩa khá riêng biệt trong kho 2.500 chữ. Xem thêm các chữ cùng âm ở bảng dưới.
                  </p>
                )}
              </section>

              {/* Row 3: Color-Coded Initial / Final Character Bank */}
              <section
                data-testid="phonetic-color-bank"
                className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#1C1917]">
                    Kho chữ cùng màu{' '}
                    <span className="text-[#B91C1C]">Thanh mẫu</span> /{' '}
                    <span className="text-[#0F766E]">Vận mẫu</span>
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['same_pinyin', 'Cùng âm Pinyin'],
                        ['same_initial', 'Cùng Thanh mẫu'],
                        ['same_final', 'Cùng Vận mẫu'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPhoneticFilter(id)}
                        className={`min-h-[34px] rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          phoneticFilter === id
                            ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF6EE]'
                            : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {phoneticBank.map((item) => (
                    <button
                      key={item.c}
                      type="button"
                      onClick={() => {
                        setSelectedChar(item.c);
                        void speakMandarin(item.c);
                      }}
                      className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border p-1.5 text-center transition-all ${
                        selectedChar === item.c
                          ? 'border-[#B91C1C] bg-[#FEF2F2] ring-1 ring-[#B91C1C]/40'
                          : 'border-[#DFD2BC] bg-[#FAF6EE]/80 hover:border-[#C8AE86]'
                      }`}
                    >
                      <span className="font-hanzi text-xl font-bold text-[#1C1917]">
                        {item.c}
                      </span>
                      <ColorCodedPinyin initial={item.i} final={item.f} pinyin={item.p} />
                      <span className="mt-0.5 text-[10px] font-bold text-[#B45309]">
                        {item.x}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>

          <ShuangpinKeyboard
            scheme={scheme}
            highlightKeys={highlightKeys}
          />
        </div>
      ) : (
        /* Mode 2: Typing Practice (Quanpin & Xiaohe Shuangpin) */
        <div className="space-y-5">
          {/* Level & Options Bar */}
          <section className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0">
                {(
                  [
                    ['v_warmup', '1. Phím v & Song bính'],
                    ['single', '2. Chữ đơn'],
                    ['compound', '3. Từ ghép'],
                    ['sentence', '4. Câu đời sống'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTypingLevel(id);
                      setDrillIdx(0);
                      setRawInput('');
                      setFeedbackMsg(null);
                    }}
                    className={`min-h-[38px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      typingLevel === id
                        ? 'border-[#B91C1C] bg-[#B91C1C] text-[#FAF6EE]'
                        : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {typingLevel === 'single' && (
                  <div className="flex items-center gap-1">
                    {([1, 2, 3, 4] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => {
                          setWaveFilter(w);
                          setDrillIdx(0);
                        }}
                        className={`min-h-[34px] rounded-lg border px-2 py-1 text-xs font-semibold ${
                          waveFilter === w
                            ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                            : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42]'
                        }`}
                      >
                        Chặng {w}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setUseWebIme((v) => !v)}
                  className="min-h-[36px] rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 font-semibold text-[#524A42]"
                >
                  {useWebIme ? 'Bộ gõ Web (1–5)' : 'Bộ gõ máy (IME thật)'}
                </button>
                <button
                  type="button"
                  onClick={() => setHidePinyin((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 font-semibold text-[#524A42]"
                >
                  {hidePinyin ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDictationMode((v) => !v);
                    if (currentDrill) void speakMandarin(currentDrill.zh);
                  }}
                  className={`min-h-[36px] rounded-xl border px-2.5 py-1 font-semibold ${
                    dictationMode
                      ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                      : 'border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42]'
                  }`}
                >
                  {dictationMode ? 'Đang bật Nghe–Gõ' : 'Nghe – Gõ'}
                </button>
              </div>
            </div>

            {/* Live Stats */}
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EFE5D5] pt-3 text-xs text-[#524A42]">
              <span>
                Tốc độ: <strong className="text-[#1C1917] tabular-nums">{speedCpm}</strong> chữ/phút
              </span>
              <span>
                Chính xác: <strong className="text-[#0F766E] tabular-nums">{accuracyPct}%</strong>
              </span>
              <span>
                Chuỗi đúng: <strong className="text-[#B91C1C] tabular-nums">{stats.streak}</strong>
              </span>
            </div>
          </section>

          {/* Active Prompt + Input + Candidates */}
          {currentDrill && (
            <section className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-5 shadow-xs sm:p-6">
              <div className="flex flex-col items-center text-center">
                {!dictationMode ? (
                  <p className="font-hanzi text-4xl font-bold tracking-wide text-[#1C1917] sm:text-5xl">
                    {currentDrill.zh}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => void speakMandarin(currentDrill.zh)}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#0F766E] bg-[#F0FDFA] px-5 py-2.5 text-sm font-bold text-[#0F766E]"
                  >
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    <span>Bấm để nghe lại câu / chữ cần gõ</span>
                  </button>
                )}

                {!hidePinyin && (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <span className="text-base font-bold text-[#0F766E]">
                      {currentDrill.pinyin}
                    </span>
                    <span className="rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-bold text-[#B45309]">
                      {scheme === 'xiaohe'
                        ? `Song bính: ${currentDrill.xiaohe}`
                        : `Gõ phím: ${currentDrill.plain}`}
                    </span>
                  </div>
                )}

                <p className="mt-1.5 text-sm text-[#524A42]">{currentDrill.meaningVi}</p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void speakMandarin(currentDrill.zh)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1 text-xs font-semibold text-[#0F766E]"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Nghe mẫu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrillIdx((i) => (i + 1) % Math.max(1, drillItems.length));
                      setRawInput('');
                      setFeedbackMsg(null);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1 text-xs font-semibold text-[#524A42]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Chữ tiếp</span>
                  </button>
                </div>

                {/* Input Field */}
                <div className="mt-5 w-full max-w-md">
                  <input
                    ref={inputRef}
                    type="text"
                    data-testid="typing-practice-input"
                    value={rawInput}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder={
                      useWebIme
                        ? scheme === 'xiaohe'
                          ? `Gõ mã Song bính (vd: ${currentDrill.xiaohe}) rồi bấm 1–5 hoặc Space…`
                          : `Gõ Pinyin không dấu (vd: ${currentDrill.plain}) rồi bấm 1–5 hoặc Space…`
                        : 'Bật bộ gõ tiếng Trung trên máy và gõ trực tiếp…'
                    }
                    onChange={(e) => handleTypingInputChange(e.target.value)}
                    onKeyDown={handleTypingKeyDown}
                    onCompositionStart={() => setIsComposing(true)}
                    onCompositionEnd={(e) => {
                      setIsComposing(false);
                      handleTypingInputChange(e.currentTarget.value);
                    }}
                    className="w-full rounded-2xl border-2 border-[#C8AE86] bg-[#FFFDF9] px-4 py-3 text-center text-base font-semibold text-[#1C1917] placeholder:text-xs placeholder:font-normal placeholder:text-[#766B60] focus:border-[#B91C1C] focus:outline-none"
                  />
                </div>

                {/* Web IME Candidate Bar 1-5 */}
                {useWebIme && imeCandidates.length > 0 && (
                  <div
                    data-testid="ime-candidate-bar"
                    className="mt-3 flex flex-wrap items-center justify-center gap-2"
                  >
                    {imeCandidates.map((cand, idx) => (
                      <button
                        key={`${cand.text}-${idx}`}
                        type="button"
                        onClick={() => commitTypedText(cand.text)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-sm font-bold text-[#1C1917] shadow-2xs transition-colors hover:border-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <span className="text-xs font-bold text-[#B91C1C]">{idx + 1}.</span>
                        <span className="font-hanzi text-lg">{cand.text}</span>
                        <span className="text-[11px] font-medium text-[#524A42]">
                          {cand.pinyin}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {feedbackMsg && (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#0F766E]/25 bg-[#F0FDFA] px-3 py-1 text-xs font-semibold text-[#0F766E]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{feedbackMsg}</span>
                  </p>
                )}
              </div>
            </section>
          )}

          <ShuangpinKeyboard
            scheme={scheme}
            highlightKeys={highlightKeys}
            onKeyPress={(key) => {
              if (!useWebIme) return;
              setRawInput((prev) => `${prev}${key}`);
              inputRef.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}

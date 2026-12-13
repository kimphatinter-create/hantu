import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  Eye,
  Layers,
  Mic,
  Music,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  playToneContourSound,
  speakMandarin,
  TONE_META,
} from '../lib/tones';
import type {
  BoostVocabEntry,
  ExpansionVocabEntry,
  HanziEntry,
  PhoneticsCurriculum,
} from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';

interface PhoneticsLabViewProps {
  characters: HanziEntry[];
  boostVocab?: BoostVocabEntry[];
  expansionVocab?: ExpansionVocabEntry[];
  onEnsureWaveLoaded?: (wave: 3 | 4) => void;
  curriculum: PhoneticsCurriculum;
  onOpenStudio?: (char: string) => void;
}

type PhoneticsStageTab = 'tones' | 'initials' | 'finals' | 'ytenx' | 'sight';

const STAGE_TABS: { id: PhoneticsStageTab; label: string }[] = [
  { id: 'tones', label: '1. Thanh & Biến điệu' },
  { id: 'initials', label: '2. 21 Thanh mẫu' },
  { id: 'finals', label: '3. 36 Vận mẫu' },
  { id: 'ytenx', label: '4. Cầu nối Hán-Việt' },
  { id: 'sight', label: '5. Nhìn chữ đoán âm' },
];

const ALL_TONES: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

export function PhoneticsLabView({
  characters,
  boostVocab = [],
  expansionVocab = [],
  onEnsureWaveLoaded,
  curriculum,
  onOpenStudio,
}: PhoneticsLabViewProps) {
  const [stageTab, setStageTab] = useState<PhoneticsStageTab>('tones');
  const [quizScope, setQuizScope] = useState<'core' | 'extended'>('core');
  const [quizIndex, setQuizIndex] = useState<number>(0);
  const [selectedTone, setSelectedTone] = useState<number | null>(null);

  const [sightQuizIndex, setSightQuizIndex] = useState<number>(0);
  const [sightChoice, setSightChoice] = useState<string | null>(null);

  const [speechNotice, setSpeechNotice] = useState<string>('');

  const availableChars = new Set(characters.map((c) => c.char));
  const quizPool = useMemo(() => {
    const coreItems = characters.map((c) => ({
      char: c.char,
      pinyin: c.pronunciation.pinyin,
      tone: c.pronunciation.tone,
      han_viet: c.pronunciation.han_viet,
      meaning_vi: c.meaning_vi_short,
    }));
    if (quizScope === 'core') return coreItems;
    const extItems = [
      ...boostVocab.map((b) => ({
        char: b.char,
        pinyin: b.pinyin,
        tone: b.tone,
        han_viet: b.han_viet,
        meaning_vi: b.meaning_vi,
      })),
      ...expansionVocab.map((e) => ({
        char: e.char,
        pinyin: e.pinyin,
        tone: e.tone,
        han_viet: e.han_viet,
        meaning_vi: e.meaning_vi,
      })),
    ];
    return extItems.length > 0 ? extItems : coreItems;
  }, [characters, boostVocab, expansionVocab, quizScope]);

  const quizChar = quizPool[quizIndex % Math.max(1, quizPool.length)];
  const isCorrectToneSelection =
    selectedTone !== null && quizChar ? selectedTone === quizChar.tone : false;

  const sightQuizItems = curriculum.sight_to_sound.guess_quiz;
  const activeSightQuiz = sightQuizItems[sightQuizIndex % Math.max(1, sightQuizItems.length)];
  const isSightCorrect =
    sightChoice !== null && activeSightQuiz
      ? sightChoice === activeSightQuiz.correct_pinyin
      : false;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header + 5-Stage Curriculum Switcher */}
      <section className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#B91C1C] via-[#C2410C] to-[#0F766E]"
        />
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#B91C1C] sm:text-xs">
          Giáo trình Phát âm 5 Chặng · Chuẩn cho người Việt
        </p>
        <h1 className="mt-1 text-lg font-bold leading-snug text-[#1C1917] sm:text-2xl">
          Làm chủ Thanh điệu, 21 Thanh mẫu, 36 Vận mẫu &amp; Nhìn chữ đoán âm
        </h1>
        <p className="mt-1 max-w-[68ch] text-xs leading-relaxed text-[#524A42] sm:mt-1.5 sm:text-sm">
          Mỗi âm vị đều gắn với 1 chữ Hán đại diện chuẩn để bạn nghe phát âm trực tiếp, kết hợp
          bẫy khẩu hình Việt–Trung và phương pháp đọc mặt chữ Hình thanh.
        </p>

        <div
          role="tablist"
          aria-label="5 chặng học phát âm"
          className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-[#DFD2BC] bg-[#F3EAD9]/75 p-1 sm:mt-4 sm:flex sm:flex-wrap sm:gap-1.5 sm:p-1.5"
        >
          {STAGE_TABS.map((tab, idx) => {
            const active = stageTab === tab.id;
            const spanLast = idx === 4 ? 'col-span-2 sm:col-span-1' : '';
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStageTab(tab.id);
                  setSpeechNotice('');
                }}
                className={`min-h-[38px] min-w-0 rounded-lg px-2 py-1.5 text-center text-[11px] font-semibold leading-snug transition-colors sm:shrink-0 sm:px-3 sm:text-xs ${spanLast} ${
                  active
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/70'
                    : 'text-[#524A42] hover:bg-[#FFFDF9]/60 hover:text-[#1C1917]'
                }`}
              >
                <span className="block truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AudioStatusBanner
          message={speechNotice}
          onDismiss={() => setSpeechNotice('')}
        />
      </section>

      {/* STAGE 1: Tones, Tone Pairs & Sandhi */}
      {stageTab === 'tones' && (
        <div className="space-y-4 sm:space-y-6">
          <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
            <h2 className="text-lg font-bold text-[#1C1917]">
              Chặng 1A · 4 Thanh điệu + Thanh nhẹ (Nghe cao độ &amp; đọc mô tả tiếng Việt)
            </h2>
            <p className="mt-1 text-sm text-[#524A42]">
              Ghi nhớ thực tế: trong từ ghép tiếng Trung, Thanh 3 thường đọc{' '}
              <strong className="text-[#1C1917]">nửa thanh 3 (21)</strong> — hạ trầm rồi nối luôn
              sang chữ sau.
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-3 lg:grid-cols-5">
              {ALL_TONES.map((toneNum, idx) => {
                const meta = TONE_META[toneNum];
                const spanLast = idx === 4 ? 'col-span-2 lg:col-span-1' : '';
                return (
                  <div
                    key={toneNum}
                    className={`flex min-w-0 flex-col justify-between rounded-2xl border p-3 sm:p-4 ${spanLast} ${meta.bgColorClass} ${meta.borderColorClass}`}
                  >
                    <div>
                      <p className={`text-xs font-bold uppercase leading-snug ${meta.textColorClass}`}>
                        {meta.labelVi}
                      </p>
                      <svg viewBox="0 0 80 60" className="my-2 h-14 w-full" aria-hidden="true">
                        <line x1="6" y1="14" x2="74" y2="14" stroke="#E5DCCD" strokeDasharray="3 3" />
                        <line x1="6" y1="32" x2="74" y2="32" stroke="#E5DCCD" strokeDasharray="3 3" />
                        <line x1="6" y1="50" x2="74" y2="50" stroke="#E5DCCD" strokeDasharray="3 3" />
                        <path
                          d={meta.svgPath}
                          fill="none"
                          stroke={meta.hexColor}
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </svg>
                      <p className="text-xs font-semibold leading-snug text-[#1C1917]">
                        {meta.descriptionVi}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#524A42]">
                        {meta.vietnameseAnalogy}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-black/5 pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const res = playToneContourSound(toneNum);
                          setSpeechNotice(res.messageVi);
                        }}
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9]/90 px-2 py-1 text-[11px] font-semibold text-[#1C1917] transition hover:bg-[#FFFDF9]"
                      >
                        <Music className="h-3 w-3 shrink-0 text-[#C2410C]" aria-hidden="true" />
                        <span>Nghe cao độ</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tone Recognition Quiz */}
          {quizChar && (
            <section className="ancient-card rounded-2xl p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h2 className="text-base font-bold text-[#1C1917] sm:text-lg">
                    Bài tập nhanh: Nhận diện thanh điệu ({(quizIndex % quizPool.length) + 1}/{quizPool.length})
                  </h2>
                  <p className="text-xs text-[#524A42] sm:text-sm">
                    Bấm nghe chữ dưới đây rồi chọn đúng thanh điệu của nó.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      aria-pressed={quizScope === 'core'}
                      onClick={() => {
                        setQuizScope('core');
                        setQuizIndex(0);
                        setSelectedTone(null);
                      }}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 transition-colors ${
                        quizScope === 'core'
                          ? 'bg-[#B91C1C] text-[#FFFFFF]'
                          : 'text-[#524A42] hover:text-[#1C1917]'
                      }`}
                    >
                      Chặng 1 ({characters.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={quizScope === 'extended'}
                      onClick={() => {
                        setQuizScope('extended');
                        setQuizIndex(0);
                        setSelectedTone(null);
                        onEnsureWaveLoaded?.(3);
                      }}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 transition-colors ${
                        quizScope === 'extended'
                          ? 'bg-[#0F766E] text-[#FFFFFF]'
                          : 'text-[#524A42] hover:text-[#1C1917]'
                      }`}
                    >
                      Mở rộng (Chặng 2–4)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizIndex((prev) => (prev + 1) % quizPool.length);
                      setSelectedTone(null);
                      setSpeechNotice('');
                    }}
                    className="min-h-[38px] shrink-0 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F3EAD9] sm:text-sm"
                  >
                    Đổi chữ khác
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-3.5 sm:p-4">
                <span className="hanzi-grid-bg flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#C8AE86] font-hanzi text-4xl leading-none text-[#1C1917]">
                  {quizChar.char}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-sm font-semibold leading-snug text-[#1C1917]">
                    Nghĩa: {quizChar.meaning_vi} · Hán-Việt: {quizChar.han_viet}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = speakMandarin(quizChar.char, 0.65, () => setSpeechNotice(''));
                        setSpeechNotice(res.messageVi);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B]"
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Nghe phát âm chậm</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ALL_TONES.map((toneOption, idx) => {
                  const meta = TONE_META[toneOption];
                  const isChosen = selectedTone === toneOption;
                  const isCorrect = toneOption === quizChar.tone;
                  const spanLast = idx === 4 ? 'col-span-2 sm:col-span-1' : '';
                  return (
                    <button
                      key={toneOption}
                      type="button"
                      onClick={() => setSelectedTone(toneOption)}
                      className={`min-h-[46px] rounded-xl border px-3 py-2 text-sm font-semibold leading-snug transition-colors ${spanLast} ${
                        isChosen
                          ? isCorrect
                            ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E]'
                            : 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                          : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
                      }`}
                    >
                      {meta.shortLabelVi} ({meta.contourCode})
                    </button>
                  );
                })}
              </div>

              {selectedTone !== null && (
                <p
                  className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#1C1917]"
                  role="status"
                >
                  {isCorrectToneSelection ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  )}
                  <span>
                    {isCorrectToneSelection
                      ? `Chính xác! ${quizChar.char} đọc là ${quizChar.pinyin} (${TONE_META[quizChar.tone].labelVi.split('·')[0].trim()}).`
                      : `Chưa đúng rồi — ${quizChar.char} đọc là ${quizChar.pinyin} (${TONE_META[quizChar.tone].labelVi.split('·')[0].trim()}).`}
                  </span>
                </p>
              )}
            </section>
          )}

          {/* 20 Tone Pairs + 3 Sandhi Rules (collapsible for mobile compactness) */}
          <details className="ancient-card group rounded-2xl p-3.5 sm:p-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#1C1917] sm:text-lg">
                  Chặng 1B · {curriculum.tone_pairs.length} Cặp Thanh điệu thực tế (Chạm để nghe nhịp đôi)
                </h2>
                <p className="mt-0.5 text-xs text-[#524A42] sm:text-sm">
                  Luyện tai theo cặp 2 âm tiết giúp bắt nhịp cao độ nhanh hơn nhiều so với nghe chữ rời.
                </p>
              </div>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[#524A42] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-3.5 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-2.5 lg:grid-cols-4">
              {curriculum.tone_pairs.map((tp) => (
                <button
                  key={tp.pair_code}
                  type="button"
                  onClick={() => {
                    const res = speakMandarin(tp.word, 0.85, () => setSpeechNotice(''));
                    setSpeechNotice(res.messageVi);
                  }}
                  className="flex min-w-0 flex-col justify-between rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-2.5 text-left transition-colors hover:border-[#B91C1C]/45 hover:bg-[#FFFDF9] sm:p-3"
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="font-formula rounded bg-[#FFFDF9] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C] ring-1 ring-[#DFD2BC] sm:text-[11px]">
                      {tp.pair_code}
                    </span>
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:mt-2">
                    <span className="font-hanzi text-xl text-[#1C1917] sm:text-2xl">{tp.word}</span>
                    <span className="font-formula text-[11px] font-bold text-[#0F766E] sm:text-xs">
                      {tp.pinyin}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold leading-snug text-[#1C1917]">
                    {tp.meaning_vi}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-[#524A42]">{tp.tip_vi}</p>
                </button>
              ))}
            </div>
          </details>

          <details className="ancient-card group rounded-2xl p-3.5 sm:p-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#1C1917] sm:text-lg">
                  Chặng 1C · 3 Quy tắc Biến điệu bắt buộc khi giao tiếp
                </h2>
                <p className="mt-0.5 text-xs text-[#524A42] sm:text-sm">
                  Biến điệu Thanh 3, chữ 一 (yī) và chữ 不 (bù) trong lời nói tự nhiên.
                </p>
              </div>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[#524A42] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {curriculum.sandhi_rules.map((sr) => (
                <div
                  key={sr.id}
                  className="min-w-0 rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-4"
                >
                  <h3 className="text-sm font-bold text-[#B91C1C]">{sr.title_vi}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#524A42]">{sr.rule_vi}</p>
                  <div className="mt-3 space-y-2">
                    {sr.examples.map((ex) => (
                      <button
                        key={ex.word}
                        type="button"
                        onClick={() => {
                          const res = speakMandarin(ex.word, 0.85, () => setSpeechNotice(''));
                          setSpeechNotice(res.messageVi);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-2 text-left hover:border-[#B91C1C]/45"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-hanzi text-lg text-[#1C1917]">{ex.word}</span>
                            <span className="font-formula text-xs font-bold text-[#0F766E]">
                              {ex.spoken_pinyin}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#766B60]">
                            Gốc: {ex.written_pinyin} · {ex.meaning_vi}
                          </p>
                        </div>
                        <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}

      {/* STAGE 2: 21 Initials */}
      {stageTab === 'initials' && (
        <section className="space-y-4 sm:space-y-5">
          {curriculum.initials_groups.map((grp) => (
            <div key={grp.id} className="ancient-card rounded-2xl p-3.5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#1C1917]">
                    <Mic className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                    <span>{grp.title_vi}</span>
                  </h2>
                  <p className="mt-1 text-sm text-[#524A42]">{grp.summary_vi}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {grp.items.map((item) => (
                  <div
                    key={item.symbol}
                    className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-formula rounded-xl bg-[#FFFDF9] px-3 py-1 text-xl font-bold text-[#B91C1C] ring-1 ring-[#DFD2BC]">
                            {item.symbol}
                          </span>
                          <span className="font-hanzi text-2xl text-[#1C1917]">
                            {item.sample_char}
                          </span>
                          <span className="font-formula text-xs font-semibold text-[#524A42]">
                            {item.sample_pinyin}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const res = speakMandarin(item.sample_char, 0.75, () =>
                                setSpeechNotice(''),
                              );
                              setSpeechNotice(res.messageVi);
                            }}
                            aria-label={`Nghe thanh mẫu ${item.symbol} qua chữ ${item.sample_char}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#1C1917]">
                        <strong>Khẩu hình:</strong> {item.mouth_tip_vi}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#B91C1C]">
                        <strong>Bẫy Việt:</strong> {item.vn_trap_vi}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* STAGE 3: 36 Finals & Spelling Traps */}
      {stageTab === 'finals' && (
        <section className="space-y-4 sm:space-y-5">
          <div className="ancient-card rounded-2xl p-3.5 sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#1C1917]">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span>3 Bẫy Chính tả Pinyin người Việt hay đọc nhầm nhất</span>
            </h2>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {curriculum.spelling_traps.map((trap) => (
                <div
                  key={trap.id}
                  className="rounded-xl border border-[#F59E0B]/35 bg-[#FFFBEB]/85 p-3.5"
                >
                  <h3 className="text-xs font-bold uppercase text-[#92400E]">{trap.title_vi}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#1C1917]">{trap.rule_vi}</p>
                </div>
              ))}
            </div>
          </div>

          {curriculum.finals_groups.map((grp) => (
            <div key={grp.id} className="ancient-card rounded-2xl p-3.5 sm:p-6">
              <h2 className="text-base font-bold text-[#1C1917] sm:text-lg">{grp.title_vi}</h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {grp.items.map((item) => (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => {
                      const res = speakMandarin(item.sample_char, 0.8, () => setSpeechNotice(''));
                      setSpeechNotice(res.messageVi);
                    }}
                    className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3 text-left transition-colors hover:border-[#0F766E]/55 hover:bg-[#FFFDF9]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-formula text-base font-bold text-[#0F766E]">
                          -{item.symbol}
                        </span>
                        <span className="font-hanzi text-xl text-[#1C1917]">{item.sample_char}</span>
                        <span className="font-formula text-xs text-[#524A42]">
                          {item.sample_pinyin}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#524A42]">{item.tip_vi}</p>
                    </div>
                    <Volume2 className="mt-1 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* STAGE 4: 12 Ytenx Han-Viet Bridges — Card layout on mobile (zero sideways scroll) + Table on desktop */}
      {stageTab === 'ytenx' && (
        <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
          <h2 className="flex items-start gap-2 text-base font-bold leading-snug text-[#1C1917] sm:items-center sm:text-lg">
            <BookMarked className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E] sm:mt-0" aria-hidden="true" />
            <span>
              {curriculum.ytenx_bridges.length} Quy luật chuyển âm Ytenx (Quảng Vận) ↔ Hán-Việt ↔
              Phổ thông
            </span>
          </h2>
          <p className="mt-1 text-xs text-[#524A42] sm:text-sm">
            Tận dụng vốn âm Hán-Việt sẵn có để suy ra phụ âm đầu, vần mũi và thanh điệu tiếng Trung
            hiện đại.
          </p>

          {/* Mobile responsive cards (zero horizontal scroll) */}
          <div className="mt-3.5 space-y-2.5 md:hidden">
            {curriculum.ytenx_bridges.map((row) => (
              <article
                key={row.ytenx}
                className="rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3"
              >
                <p className="text-xs font-bold leading-snug text-[#1C1917]">{row.ytenx}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#C2410C]/25 bg-[#FFF1E6]/70 px-2.5 py-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#766B60]">
                      Phổ thông
                    </span>
                    <span className="font-formula mt-0.5 block break-words text-xs font-bold text-[#C2410C]">
                      {row.mandarin}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[#0F766E]/25 bg-[#E6F4F1]/70 px-2.5 py-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#766B60]">
                      Hán-Việt
                    </span>
                    <span className="font-formula mt-0.5 block break-words text-xs font-bold text-[#0F766E]">
                      {row.han_viet}
                    </span>
                  </div>
                </div>
                <p className="mt-2 border-t border-[#EFE5D5] pt-1.5 text-xs leading-relaxed text-[#524A42]">
                  <strong className="text-[#1C1917]">Ví dụ:</strong> {row.examples}
                </p>
              </article>
            ))}
          </div>

          {/* Desktop 4-column table */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DFD2BC] text-xs uppercase text-[#766B60]">
                  <th className="py-2.5 pr-4">Âm cổ (Ytenx Quảng Vận)</th>
                  <th className="py-2.5 pr-4">Phổ thông (Pinyin)</th>
                  <th className="py-2.5 pr-4">Hán-Việt</th>
                  <th className="py-2.5">Ví dụ đối chiếu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5D5]">
                {curriculum.ytenx_bridges.map((row) => (
                  <tr key={row.ytenx} className="hover:bg-[#FAF6EE]/60">
                    <td className="py-3 pr-4 font-medium text-[#1C1917]">{row.ytenx}</td>
                    <td className="font-formula py-3 pr-4 text-xs font-semibold text-[#C2410C]">
                      {row.mandarin}
                    </td>
                    <td className="font-formula py-3 pr-4 text-xs font-semibold text-[#0F766E]">
                      {row.han_viet}
                    </td>
                    <td className="py-3 text-[#524A42]">{row.examples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* STAGE 5: Sight-to-Sound ("Nhìn Chữ Đoán Âm") */}
      {stageTab === 'sight' && (
        <div className="space-y-4 sm:space-y-6">
          <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#1C1917]">
              <Eye className="h-5 w-5 shrink-0 text-[#C2410C]" aria-hidden="true" />
              <span>Bước 1 · Quét vị trí tìm mảnh gợi âm (Thanh phù) theo hình học IDS</span>
            </h2>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {curriculum.sight_to_sound.position_rules.map((pr) => (
                <div
                  key={pr.ids_pattern}
                  className="rounded-2xl border border-[#C2410C]/30 bg-[#FFF1E6]/65 p-4"
                >
                  <p className="font-formula text-sm font-bold text-[#C2410C]">{pr.ids_pattern}</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#1C1917]">{pr.label_vi}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#524A42]">{pr.rule_vi}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {pr.examples.map((ex) => (
                      <span
                        key={ex}
                        className="rounded-md border border-[#DFD2BC] bg-[#FFFDF9] px-2 py-0.5 font-hanzi text-xs text-[#1C1917]"
                      >
                        {ex}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#1C1917] sm:text-lg">
              <Layers className="h-5 w-5 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span>Bước 2 · Thang 3 Mức Tin Cậy khi đoán âm từ Thanh phù</span>
            </h2>
            <div className="mt-3.5 space-y-2.5 sm:mt-4 sm:space-y-3">
              {curriculum.sight_to_sound.reliability_tiers.map((tier) => (
                <div
                  key={tier.tier}
                  className={`rounded-xl border p-3.5 sm:p-4 ${
                    tier.tier === 1
                      ? 'border-[#0F766E]/35 bg-[#E6F4F1]/65'
                      : tier.tier === 2
                        ? 'border-[#C2410C]/35 bg-[#FFF1E6]/65'
                        : 'border-[#F59E0B]/40 bg-[#FFFBEB]/80'
                  }`}
                >
                  <p className="text-xs font-bold uppercase text-[#1C1917]">{tier.badge_vi}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#524A42] sm:text-sm">
                    {tier.rule_vi}
                  </p>
                  <p className="mt-1.5 font-hanzi text-sm font-medium text-[#1C1917]">
                    {tier.examples_vi}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/85 p-3.5 sm:p-4">
              <h3 className="text-sm font-bold text-[#1C1917]">
                {curriculum.sight_to_sound.non_phonetic_guide.title_vi}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#524A42]">
                {curriculum.sight_to_sound.non_phonetic_guide.description_vi}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {curriculum.sight_to_sound.non_phonetic_guide.examples.map((ex) => (
                  <button
                    key={ex.char}
                    type="button"
                    onClick={() =>
                      availableChars.has(ex.char) && onOpenStudio
                        ? onOpenStudio(ex.char)
                        : speakMandarin(ex.char, 0.85)
                    }
                    className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-2 text-left transition-colors hover:border-[#B91C1C]"
                  >
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-hanzi text-lg text-[#1C1917]">{ex.char}</span>
                      <span className="font-formula text-xs font-bold text-[#B91C1C]">
                        {ex.pinyin}
                      </span>
                      <span className="text-[11px] text-[#524A42]">({ex.han_viet})</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#766B60]">{ex.bridge_vi}</p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Interactive Sight-to-Sound Guess Quiz */}
          {activeSightQuiz && (
            <section className="ancient-card rounded-2xl p-3.5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#1C1917]">
                    <Sparkles className="h-5 w-5 shrink-0 text-[#C2410C]" aria-hidden="true" />
                    <span>
                      Thực hành: Nhìn chữ lạ đoán cách đọc ({(sightQuizIndex % sightQuizItems.length) + 1}/{sightQuizItems.length})
                    </span>
                  </h2>
                  <p className="text-sm text-[#524A42]">
                    Dựa vào Thanh phù màu cam + âm Hán-Việt để chọn đúng Pinyin trước khi bấm nghe!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSightQuizIndex((prev) => (prev + 1) % sightQuizItems.length);
                    setSightChoice(null);
                    setSpeechNotice('');
                  }}
                  className="min-h-[40px] shrink-0 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
                >
                  Thử chữ khác
                </button>
              </div>

              <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-3.5 min-[360px]:flex-row min-[360px]:items-center sm:gap-4 sm:p-4">
                <span className="hanzi-grid-bg flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#C8AE86] font-hanzi text-5xl text-[#1C1917]">
                  {activeSightQuiz.char}
                </span>
                <div className="w-full min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-[#0F766E]/35 bg-[#E6F4F1] px-2.5 py-0.5 font-semibold text-[#0F766E]">
                      ◆ Nghĩa phù: {activeSightQuiz.semantic_component}
                    </span>
                    <span className="rounded-full border border-[#C2410C]/35 bg-[#FFF1E6] px-2.5 py-0.5 font-semibold text-[#C2410C]">
                      ♪ Thanh phù: {activeSightQuiz.phonetic_component}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#1C1917]">
                    Nghĩa: {activeSightQuiz.meaning_vi} · Hán-Việt: {activeSightQuiz.han_viet}
                  </p>
                  <p className="text-xs text-[#524A42]">Gợi ý: {activeSightQuiz.phonetic_hint_vi}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-2.5">
                {activeSightQuiz.options.map((opt) => {
                  const chosen = sightChoice === opt;
                  const right = opt === activeSightQuiz.correct_pinyin;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setSightChoice(opt);
                        const res = speakMandarin(activeSightQuiz.char, 0.85, () =>
                          setSpeechNotice(''),
                        );
                        setSpeechNotice(res.messageVi);
                      }}
                      className={`min-h-[46px] min-w-0 rounded-xl border px-2 py-2 text-sm font-bold transition-colors sm:px-3 sm:text-base ${
                        chosen
                          ? right
                            ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E]'
                            : 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                          : 'border-[#DFD2BC] bg-[#FFFDF9] text-[#1C1917] hover:bg-[#F3EAD9]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {sightChoice !== null && (
                <div
                  role="status"
                  className={`mt-3 rounded-xl border p-3.5 text-sm ${
                    isSightCorrect
                      ? 'border-[#0F766E]/35 bg-[#ECFDF5] text-[#1C1917]'
                      : 'border-[#B91C1C]/35 bg-[#FEF2F2] text-[#1C1917]'
                  }`}
                >
                  <p className="flex items-center gap-2 font-bold">
                    {isSightCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                    )}
                    <span>
                      {isSightCorrect
                        ? `Chính xác! ${activeSightQuiz.char} đọc là ${activeSightQuiz.correct_pinyin}.`
                        : `Đáp án đúng là ${activeSightQuiz.correct_pinyin}.`}
                    </span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#524A42]">
                    {activeSightQuiz.explanation_vi}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

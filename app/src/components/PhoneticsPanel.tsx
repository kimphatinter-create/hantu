import { useState } from 'react';
import { AudioLines, Eye, Music2, Turtle, Volume2 } from 'lucide-react';
import {
  playToneContourSound,
  speakMandarin,
  TONE_META,
} from '../lib/tones';
import type { HanziEntry } from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';

interface PhoneticsPanelProps {
  entry: HanziEntry;
  allCharacters?: HanziEntry[];
}

const ALL_TONES: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

function getSightToSoundCard(entry: HanziEntry, allCharacters: HanziEntry[]) {
  const phoneticComp = entry.structure.components.find((c) => c.role === 'phonetic');
  if (entry.etymology.luc_thu === 'hinh_thanh' && phoneticComp) {
    const motherEntry = allCharacters.find((c) => c.char === phoneticComp.symbol);
    const sameInitial = motherEntry
      ? motherEntry.pronunciation.initial === entry.pronunciation.initial
      : entry.char !== '精' && entry.char !== '跑' && entry.char !== '泡';
    const sameFinal = motherEntry
      ? motherEntry.pronunciation.final === entry.pronunciation.final
      : true;

    if (sameInitial && sameFinal) {
      return {
        isPhonetic: true,
        badgeVi: 'Mức 1 · Độ tin cậy cao (Trùng vần & phụ âm đầu)',
        phoneticSymbol: phoneticComp.symbol,
        detailVi: `Nhìn thấy mảnh "${phoneticComp.symbol}" (${phoneticComp.meaning_or_sound_vi}) → đọc cùng vần và giữ nguyên phụ âm đầu (${entry.pronunciation.pinyin}), chỉ đổi hoặc giữ thanh điệu.`,
      };
    }
    if (sameFinal) {
      return {
        isPhonetic: true,
        badgeVi: 'Mức 2 · Độ tin cậy khá (Giữ nguyên vần, đổi thanh mẫu gần vị trí)',
        phoneticSymbol: phoneticComp.symbol,
        detailVi: `Nhìn thấy mảnh "${phoneticComp.symbol}" (${phoneticComp.meaning_or_sound_vi}) → giữ nguyên vần -${entry.pronunciation.final}, chỉ chuyển thanh mẫu cùng vùng khẩu hình sang "${entry.pronunciation.initial || '∅'}-".`,
      };
    }
    return {
      isPhonetic: true,
      badgeVi: 'Mức 3 · Thanh phù cổ (Âm đã biến đổi qua lịch sử)',
      phoneticSymbol: phoneticComp.symbol,
      detailVi: `Mảnh "${phoneticComp.symbol}" (${phoneticComp.meaning_or_sound_vi}) vốn là Thanh phù thời Thượng cổ, nay âm đọc chuyển sang "${entry.pronunciation.pinyin}". Hãy kết hợp cầu nối Hán-Việt "${entry.pronunciation.han_viet}" để nhớ chắc!`,
    };
  }

  if (entry.structure.phonetic_series_id && entry.structure.phonetic_family_examples.length > 0) {
    return {
      isPhonetic: true,
      badgeVi: 'Chữ mẹ dẫn âm (Thanh phù gốc) · Mở khóa cả họ chữ',
      phoneticSymbol: entry.char,
      detailVi: `Chính chữ "${entry.char}" (${entry.pronunciation.pinyin}) là Chữ mẹ dẫn âm cho cả họ ${entry.structure.phonetic_family_examples.join(', ')}! Bản thân "${entry.char}" không mượn thanh phù khác — hãy neo âm qua Hán-Việt "${entry.pronunciation.han_viet}" (${entry.pronunciation.ytenx_sound_bridge}), rồi dùng chính nó để đoán âm cả họ chữ.`,
    };
  }

  return {
    isPhonetic: false,
    badgeVi: 'Nhóm ~20% chữ Tượng hình / Hội ý (Không có Thanh phù)',
    phoneticSymbol: null,
    detailVi: `Chữ "${entry.char}" không chứa mảnh gợi âm. Đừng đoán âm từ nét vẽ — hãy neo thẳng qua âm Hán-Việt "${entry.pronunciation.han_viet}" và quy luật Ytenx (${entry.pronunciation.ytenx_sound_bridge}).`,
  };
}

export function PhoneticsPanel({ entry, allCharacters = [] }: PhoneticsPanelProps) {
  const { pronunciation } = entry;
  const activeTone = TONE_META[pronunciation.tone];
  const [speechNotice, setSpeechNotice] = useState<string>('');
  const sightCard = getSightToSoundCard(entry, allCharacters);

  const handleSpeak = (rate: 1 | 0.65) => {
    const res = speakMandarin(entry.char, rate, () => setSpeechNotice(''));
    setSpeechNotice(res.messageVi);
  };

  return (
    <div className="space-y-5">
      {/* Audio & Active Tone Summary */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-3xl font-bold leading-none ${activeTone.textColorClass}`}>
                {pronunciation.pinyin}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-snug ${activeTone.bgColorClass} ${activeTone.borderColorClass} ${activeTone.textColorClass}`}
              >
                {activeTone.labelVi} ({activeTone.contourCode})
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#524A42]">
              Thanh mẫu:{' '}
              <strong className="font-formula text-[#1C1917]">
                {pronunciation.initial || '∅'}
              </strong>{' '}
              · Vần:{' '}
              <strong className="font-formula text-[#1C1917]">{pronunciation.final}</strong> ·
              Mã số:{' '}
              <strong className="font-formula text-[#1C1917]">
                {pronunciation.pinyin_numbered}
              </strong>
            </p>
          </div>
        </div>

        <div className="grid w-full grid-cols-1 gap-2 min-[350px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap">
          <button
            type="button"
            onClick={() => handleSpeak(1)}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] transition hover:bg-[#991B1B] min-[350px]:col-span-2 sm:col-span-1 sm:text-sm"
          >
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nghe chuẩn (1.0x)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSpeak(0.65)}
            className="inline-flex min-h-[42px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-2 text-center text-xs font-semibold leading-tight text-[#1C1917] transition hover:bg-[#F3EAD9] sm:px-3.5 sm:text-sm"
          >
            <Turtle className="h-3.5 w-3.5 shrink-0 text-[#0F766E] sm:h-4 sm:w-4" aria-hidden="true" />
            <span>Nghe chậm (0.65x)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const res = playToneContourSound(pronunciation.tone);
              setSpeechNotice(res.messageVi);
            }}
            className="inline-flex min-h-[42px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-2 text-center text-xs font-semibold leading-tight text-[#1C1917] transition hover:bg-[#F3EAD9] sm:px-3.5 sm:text-sm"
          >
            <Music2 className="h-3.5 w-3.5 shrink-0 text-[#C2410C] sm:h-4 sm:w-4" aria-hidden="true" />
            <span>Nghe cao độ thanh</span>
          </button>
        </div>
      </div>

      <AudioStatusBanner
        message={speechNotice}
        onDismiss={() => setSpeechNotice('')}
        className="mt-0"
      />

      {/* Sight-to-Sound Hint Card */}
      <div
        className={`rounded-xl border p-4 ${
          sightCard.isPhonetic
            ? 'border-[#C2410C]/35 bg-[#FFF1E6]/75'
            : 'border-[#DFD2BC] bg-[#FFFDF9]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#C2410C]">
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Cách nhìn chữ {entry.char} để biết phát âm</span>
          </p>
          <span className="max-w-full break-words rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-semibold leading-snug text-[#524A42]">
            {sightCard.badgeVi}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">{sightCard.detailVi}</p>
      </div>

      {/* 5-Tone Interactive Pitch Contour Strip */}
      <div>
        <h3 className="mb-2.5 text-base font-bold text-[#1C1917]">
          Đường nét thanh điệu (chạm từng thanh để nghe cao độ)
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {ALL_TONES.map((t, idx) => {
            const meta = TONE_META[t];
            const isSelected = t === pronunciation.tone;
            const spanLast = idx === 4 ? 'col-span-2 sm:col-span-1' : '';
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  const res = playToneContourSound(t);
                  setSpeechNotice(res.messageVi);
                }}
                className={`min-w-0 rounded-xl border p-2.5 text-center transition ${spanLast} ${
                  isSelected
                    ? `${meta.bgColorClass} ${meta.borderColorClass} ring-2 ring-[#1C1917]/15 ring-offset-1`
                    : 'border-[#DFD2BC] bg-[#FFFDF9] opacity-80 hover:opacity-100'
                }`}
              >
                <div className={`text-xs font-bold ${meta.textColorClass}`}>
                  {meta.shortLabelVi}
                </div>
                <svg
                  viewBox="0 0 80 60"
                  className="mx-auto my-1.5 h-10 w-16"
                  aria-label={meta.labelVi}
                >
                  <line x1="8" y1="14" x2="72" y2="14" stroke="#E5DCCD" strokeDasharray="3 3" />
                  <line x1="8" y1="32" x2="72" y2="32" stroke="#E5DCCD" strokeDasharray="3 3" />
                  <line x1="8" y1="50" x2="72" y2="50" stroke="#E5DCCD" strokeDasharray="3 3" />
                  <path
                    d={meta.svgPath}
                    fill="none"
                    stroke={meta.hexColor}
                    strokeWidth={isSelected ? '4' : '2.5'}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="text-[11px] font-medium text-[#524A42]">{meta.contourCode}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vietnamese Mouth Tip + Ytenx Han-Viet Bridge */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
            <AudioLines className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mẹo đặt lưỡi cho người Việt</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
            {pronunciation.vietnamese_pronunciation_tip}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-[#0F766E]/30 bg-[#E6F4F1]/60 p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Cầu nối Hán-Việt ({pronunciation.han_viet}) · Quy luật Ytenx
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#524A42]">
            Từ quen thuộc:{' '}
            <strong className="text-[#1C1917]">{pronunciation.han_viet_example_vi}</strong>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
            {pronunciation.ytenx_sound_bridge}
          </p>
        </div>
      </div>
    </div>
  );
}

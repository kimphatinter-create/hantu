import { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  MessageSquareQuote,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { speakMandarin } from '../lib/tones';
import type { EvolutionStage, HanziEntry } from '../types/hanzi';
import { AudioStatusBanner } from './AudioStatusBanner';
import {
  buildPaleographyLookupLinks,
  HistoricalGlyphSvg,
  isAncientStage,
  useAncientGlyphAsset,
} from './HistoricalGlyphSvg';

interface EtymologyTimelineProps {
  entry: HanziEntry;
}

const STAGE_VISUAL_STYLE: Record<EvolutionStage['stage'], { badge: string }> = {
  giap_cot: { badge: 'Khắc xương / mai rùa' },
  kim_van: { badge: 'Đúc trên đỉnh đồng' },
  tieu_trien: { badge: 'Nét tròn đối xứng' },
  le_thu: { badge: 'Vuông hóa nét ngang' },
  khai_thu: { badge: 'Chuẩn hiện đại' },
};

const SIMPLIFIED_MERGE_NOTES: Record<string, string> = {
  后: 'Lưu ý chữ giản thể gộp: 后 hiện đại gộp hai chữ cổ khác gốc — 后 (vua, hoàng hậu) và 後 (phía sau, sau này). Tư liệu cổ tự ở trên tra theo chữ 後.',
  面: 'Lưu ý chữ giản thể gộp: 面 hiện đại gộp 面 (khuôn mặt, bề mặt) và 麵 (mì, bột mì). Tư liệu cổ tự ở trên thuộc nghĩa gốc 面 (khuôn mặt).',
};

function getVerificationBadgeMeta(
  status: HanziEntry['etymology']['verification_status'] | 'ai_drafted' | string,
): { label: string; className: string; icon: 'verified' | 'cross_checked' | 'draft' } {
  if (status === 'verified') {
    return {
      label: 'Đã đối chiếu học thuật',
      className: 'border-[#0F766E]/25 bg-[#ECFDF5] text-[#0F766E]',
      icon: 'verified',
    };
  }
  if (status === 'cross_checked') {
    return {
      label: 'Đã đối chiếu nguồn mở',
      className: 'border-[#1D4ED8]/25 bg-[#EFF6FF] text-[#1D4ED8]',
      icon: 'cross_checked',
    };
  }
  if (status === 'ai_drafted') {
    return {
      label: 'Gợi ý cấu tạo tự động · Đang chờ đối chiếu',
      className: 'border-[#B45309]/30 bg-[#FFFBEB] text-[#B45309]',
      icon: 'draft',
    };
  }
  return {
    label: 'Bản nháp từ nguyên · Đang chờ đối chiếu',
    className: 'border-[#B45309]/30 bg-[#FFFBEB] text-[#B45309]',
    icon: 'draft',
  };
}

export function EtymologyTimeline({ entry }: EtymologyTimelineProps) {
  const stages = entry.etymology.evolution_stages;
  const firstAvailableIdx = Math.max(
    0,
    stages.findIndex((st) => st.available),
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(firstAvailableIdx);
  const [audioNotice, setAudioNotice] = useState<string>('');
  const activeStage = stages[selectedIndex] ?? stages[stages.length - 1];
  const badgeMeta = getVerificationBadgeMeta(entry.etymology.verification_status);
  const activeAncientAsset = useAncientGlyphAsset(
    entry.char,
    entry.traditional,
    activeStage?.stage ?? 'khai_thu',
  );
  const soGianFallbackAsset = useAncientGlyphAsset(
    entry.char,
    entry.traditional,
    'so_gian',
  );
  const lookupLinks = buildPaleographyLookupLinks(entry.char, entry.traditional);
  const simplifiedMergeNote = SIMPLIFIED_MERGE_NOTES[entry.char] ?? null;

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold leading-snug text-[#1C1917]">
              Tiến hóa tự hình qua 5 thời kỳ
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-snug ${badgeMeta.className}`}
              data-testid="etymology-verification-badge"
            >
              {badgeMeta.icon === 'verified' ? (
                <BookOpenCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : badgeMeta.icon === 'cross_checked' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{badgeMeta.label}</span>
            </span>
          </div>
        </div>

        <AudioStatusBanner
          message={audioNotice}
          onDismiss={() => setAudioNotice('')}
          className="mb-3"
        />

        <div
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
          role="tablist"
          aria-label="5 thời kỳ tiến hóa chữ Hán"
        >
          {stages.map((stage, idx) => {
            const isActive = idx === selectedIndex;
            const spanLastOnMobile = idx === 4 ? 'col-span-2 sm:col-span-1' : '';
            return (
              <button
                key={stage.stage}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedIndex(idx)}
                className={`flex min-h-[108px] min-w-0 flex-col items-center justify-between gap-1.5 rounded-xl border p-2.5 text-center transition-all ${spanLastOnMobile} ${
                  isActive
                    ? 'border-[#B91C1C] bg-[#FFF8F6] shadow-xs ring-1 ring-[#B91C1C]/20'
                    : stage.available
                      ? 'border-[#DFD2BC] bg-[#FFFDF9] hover:border-[#C8AE86] hover:bg-[#FAF6EE]'
                      : 'border-dashed border-[#D6C7B2] bg-[#FAF6EE]/80 text-[#766B60]'
                }`}
              >
                <span className="max-w-full text-[11px] font-semibold leading-tight text-[#524A42]">
                  {stage.label_vi}
                </span>
                {stage.available ? (
                  <HistoricalGlyphSvg
                    char={entry.char}
                    traditional={entry.traditional}
                    stage={stage.stage}
                    labelVi={stage.label_vi}
                  />
                ) : (
                  <span className="rounded-md bg-[#EFE5D5] px-2 py-1 text-[11px] font-medium leading-none text-[#766B60]">
                    Chưa có
                  </span>
                )}
                <span className="max-w-full line-clamp-1 text-[10px] leading-tight text-[#766B60] sm:text-[11px]">
                  {stage.dynasty_vi}
                </span>
              </button>
            );
          })}
        </div>

        {activeStage && (
          <div className="mt-3 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE]/90 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#524A42]">
              <span className="rounded-md border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-0.5 text-[#1C1917]">
                {activeStage.label_vi} · {activeStage.dynasty_vi}
              </span>
              <span>{STAGE_VISUAL_STYLE[activeStage.stage].badge}</span>
              {!activeStage.available && (
                <span className="text-[#B45309]">(Chưa tìm thấy mẫu khắc ở thời kỳ này)</span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">{activeStage.note_vi}</p>

            {isAncientStage(activeStage.stage) && activeStage.available && (
              <div className="mt-3">
                {activeAncientAsset ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3">
                    <HistoricalGlyphSvg
                      char={entry.char}
                      traditional={entry.traditional}
                      stage={activeStage.stage}
                      labelVi={activeStage.label_vi}
                      variant="detail"
                      assetOverride={activeAncientAsset}
                    />
                    <div className="min-w-0 flex-1 space-y-1 text-xs text-[#524A42]">
                      <p className="font-semibold text-[#1C1917]">
                        Tư liệu tự hình nguồn mở: {activeAncientAsset.artifact_ref}
                      </p>
                      <p className="text-[11px] text-[#766B60]">
                        Giấy phép: {activeAncientAsset.license} · Đối chiếu: {activeAncientAsset.verified_at}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1.5">
                        <a
                          href={lookupLinks.xiaoxueUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
                        >
                          <span>Đối chiếu Tiểu Học Đường</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                        <a
                          href={lookupLinks.cuhkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
                        >
                          <span>Tra cứu CUHK</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                ) : activeStage.stage === 'le_thu' && soGianFallbackAsset ? (
                  <div
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-[#B45309]/35 bg-[#FFFBEB]/85 p-3"
                    data-testid="so-gian-pre-clerical-box"
                  >
                    <HistoricalGlyphSvg
                      char={entry.char}
                      traditional={entry.traditional}
                      stage="so_gian"
                      labelVi="Chữ Sở giản bạch (Chiến Quốc · Tiền Lệ thư)"
                      variant="detail"
                      assetOverride={soGianFallbackAsset}
                    />
                    <div className="min-w-0 flex-1 space-y-1 text-xs text-[#524A42]">
                      <p className="font-bold text-[#B45309]">
                        Chữ Sở giản bạch (Chiến Quốc · Thế kỷ 5–3 TCN · Tiền Lệ thư)
                      </p>
                      <p className="text-xs leading-relaxed text-[#524A42]">
                        Chưa có mẫu Lệ thư thời Hán đối chiếu trong kho cục bộ; hiển thị trung thực tư
                        liệu tiền Lệ thư gần nhất ({soGianFallbackAsset.artifact_ref} ·{' '}
                        {soGianFallbackAsset.license}).
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <a
                          href={lookupLinks.xiaoxueUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
                        >
                          <span>Đối chiếu Tiểu Học Đường</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                        <a
                          href={lookupLinks.cuhkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
                        >
                          <span>Tra cứu CUHK</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <HistoricalGlyphSvg
                    char={entry.char}
                    traditional={entry.traditional}
                    stage={activeStage.stage}
                    labelVi={activeStage.label_vi}
                    variant="detail"
                    assetOverride={null}
                  />
                )}
              </div>
            )}

            {simplifiedMergeNote && (
              <p className="mt-2.5 rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] px-3 py-2 text-xs leading-relaxed text-[#92400E]">
                {simplifiedMergeNote}
              </p>
            )}

            {activeStage.available && activeStage.glyph_ref && (
              <p className="mt-2 break-all text-[11px] text-[#766B60]">
                Mã hồ sơ tham chiếu:{' '}
                <span className="font-formula text-[#524A42]">{activeStage.glyph_ref}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* Separated Historical Meaning vs Meaning Evolution (Rule 02) */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5]/70 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            <BookOpenCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nghĩa gốc ban đầu (Lịch sử thật)</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
            {entry.etymology.original_meaning_vi}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#524A42]">
            <Sparkles className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            <span>Vì sao mở rộng đến nghĩa hôm nay?</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
            {entry.etymology.meaning_evolution_vi}
          </p>
        </div>
      </div>

      {/* Explicit Visual Mnemonic Separation when present (Rule 02) */}
      {entry.etymology.mnemonic_vi && (
        <div
          className="rounded-xl border border-[#B45309]/35 bg-[#FFFBEB] p-4"
          data-testid="mnemonic-callout"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#B45309]">
            <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mẹo nhớ nhanh (Không phải lịch sử gốc)</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-[#1C1917]">
            {entry.etymology.mnemonic_vi}
          </p>
        </div>
      )}

      {/* Practical Usage & Real-Life Context Guide */}
      {entry.usage && (
        <div
          className="rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-4 shadow-2xs"
          data-testid="usage-guide-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
              <MessageSquareQuote className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Cách dùng chính xác &amp; Ví dụ giao tiếp</span>
            </div>
            <span className="max-w-full break-words rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-0.5 text-[11px] font-semibold leading-snug text-[#524A42] sm:rounded-full">
              {entry.usage.part_of_speech_vi}
            </span>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-[#1C1917]">
            {entry.usage.usage_notes_vi}
          </p>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {entry.usage.example_sentences.map((ex, idx) => (
              <div
                key={`${entry.char}-ex-${idx}`}
                className="min-w-0 rounded-xl border border-[#DFD2BC]/85 bg-[#FAF6EE]/80 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-hanzi text-lg font-medium leading-snug text-[#1C1917]">
                      {ex.zh}
                    </p>
                    <p className="font-formula mt-0.5 text-xs font-semibold text-[#0F766E]">
                      {ex.pinyin}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = speakMandarin(ex.zh, 0.9, () => setAudioNotice(''));
                      setAudioNotice(res.messageVi);
                    }}
                    aria-label={`Nghe câu ví dụ ${idx + 1} của chữ ${entry.char}`}
                    title="Nghe câu ví dụ"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DFD2BC] bg-[#FFFDF9] text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-[#1C1917]">{ex.meaning_vi}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#524A42]">
                  {ex.grammar_note_vi}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Compass,
  Network,
  Volume2,
} from 'lucide-react';
import { loadPhoneticSeriesChunk, withDataVersion } from '../data/loader';
import { speakMandarin } from '../lib/tones';
import type {
  ComponentPosition,
  PhoneticSeriesEntry,
  PhoneticSeriesManifest,
  PhoneticSeriesMember,
  SoundSimilarity,
} from '../types/hanzi';

const TEAL_SEMANTIC = '#0F766E';
const TERRA_PHONETIC = '#C2410C';

let cachedManifest: PhoneticSeriesManifest | null = null;
let inflightManifest: Promise<PhoneticSeriesManifest | null> | null = null;

export function setPhoneticManifestCacheForTests(manifest: PhoneticSeriesManifest | null): void {
  cachedManifest = manifest;
  inflightManifest = null;
}

export function hasPhoneticFamilyMatch(
  manifest: PhoneticSeriesManifest | null | undefined,
  char: string,
): boolean {
  const active = manifest ?? cachedManifest;
  if (!active || !char) return false;
  if (active.char_to_series?.[char]) return true;
  return active.series_index.some((s) => s.phonetic_stem === char);
}

export function usePhoneticSeriesManifest(
  externalManifest?: PhoneticSeriesManifest | null,
): { manifest: PhoneticSeriesManifest | null; loading: boolean; error: string } {
  const [manifest, setManifest] = useState<PhoneticSeriesManifest | null>(
    () => externalManifest ?? cachedManifest,
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (externalManifest) {
      cachedManifest = externalManifest;
      setManifest(externalManifest);
      return;
    }
    if (cachedManifest) {
      setManifest(cachedManifest);
      return;
    }
    if (typeof fetch !== 'function') return;

    let cancelled = false;
    setLoading(true);
    setError('');

    if (!inflightManifest) {
      inflightManifest = fetch(withDataVersion('/data/phonetic_series_manifest.json'))
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json() as Promise<PhoneticSeriesManifest>;
        })
        .then((data) => {
          if (data && Array.isArray(data.series_index)) {
            cachedManifest = data;
            return data;
          }
          return null;
        })
        .catch(() => null)
        .finally(() => {
          inflightManifest = null;
        });
    }

    void inflightManifest.then((data) => {
      if (cancelled) return;
      if (data) {
        setManifest(data);
      } else {
        setError('Chưa tải được dữ liệu Mạng Họ Chữ Thanh Phù.');
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [externalManifest]);

  return { manifest: externalManifest ?? manifest, loading, error };
}

export function usePhoneticSeriesEntry(
  seriesId: string | null,
  chunkIndex: number | null,
  manifest?: PhoneticSeriesManifest | null,
): { series: PhoneticSeriesEntry | null; loading: boolean; error: string } {
  const [seriesMap, setSeriesMap] = useState<Record<number, PhoneticSeriesEntry[]>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!seriesId || !chunkIndex) return;
    if (seriesMap[chunkIndex]) return;

    let cancelled = false;
    setLoading(true);
    setError('');

    void loadPhoneticSeriesChunk(chunkIndex, manifest)
      .then((list) => {
        if (cancelled) return;
        setSeriesMap((prev) => ({ ...prev, [chunkIndex]: list }));
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError('Không thể tải chi tiết họ thanh phù này.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [seriesId, chunkIndex, manifest, seriesMap]);

  const chunkSeries = chunkIndex ? seriesMap[chunkIndex] : undefined;
  const series = useMemo(() => {
    if (!seriesId || !chunkSeries) return null;
    return chunkSeries.find((s) => s.series_id === seriesId) ?? null;
  }, [seriesId, chunkSeries]);

  return { series, loading: loading && !series, error };
}

export const SOUND_SIMILARITY_META: Record<
  SoundSimilarity,
  { label: string; shortLabel: string; className: string; hintVi: string }
> = {
  exact: {
    label: 'Giống hệt',
    shortLabel: 'Giống hệt',
    className: 'border-[#0F766E]/35 bg-[#ECFDF5] text-[#0F766E]',
    hintVi: 'Đọc giống hệt thanh phù gốc (cả âm lẫn thanh điệu)',
  },
  tone_diff: {
    label: 'Đổi thanh',
    shortLabel: 'Đổi thanh',
    className: 'border-[#0369A1]/30 bg-[#F0F9FF] text-[#0369A1]',
    hintVi: 'Cùng âm tiết với thanh phù gốc, chỉ đổi thanh điệu',
  },
  near_sound: {
    label: 'Gần âm',
    shortLabel: 'Gần âm',
    className: 'border-[#B45309]/35 bg-[#FFFBEB] text-[#B45309]',
    hintVi: 'Giữ vần hoặc thanh mẫu gần với thanh phù gốc',
  },
  drifted: {
    label: 'Biến âm cổ',
    shortLabel: 'Biến âm cổ',
    className: 'border-[#78716C]/35 bg-[#F5F5F4] text-[#57534E]',
    hintVi: 'Âm hiện đại đã biến đổi xa — xem cầu nối Hán-Việt để nhớ nhanh',
  },
};

export const POSITION_SHORT_VI: Record<ComponentPosition, string> = {
  left: 'Nghĩa Trái',
  right: 'Nghĩa Phải (đảo)',
  top: 'Nghĩa Trên',
  bottom: 'Nghĩa Dưới',
  enclosing: 'Nghĩa Bao quanh',
  inside: 'Nghĩa Bên trong',
  mixed: 'Cấu trúc ghép',
};

interface PositionMiniDiagramProps {
  semanticPosition?: ComponentPosition;
  phoneticPosition?: ComponentPosition;
  idsLayout?: string;
  size?: 'sm' | 'md';
}

export function PositionMiniDiagram({
  semanticPosition = 'left',
  phoneticPosition = 'right',
  idsLayout = '',
  size = 'sm',
}: PositionMiniDiagramProps) {
  const px = size === 'md' ? 30 : 24;
  const op = idsLayout ? idsLayout[0] : '';
  const semColor = TEAL_SEMANTIC;
  const phonColor = TERRA_PHONETIC;
  const ariaLabel = `Sơ đồ vị trí: Nghĩa phù (xanh ngọc) ${POSITION_SHORT_VI[semanticPosition]}, Thanh phù (cam đất)`;

  // Enclosing layouts (⿸ ⿺ ⿹ ⿴ ⿵ ⿶ ⿷)
  if (semanticPosition === 'enclosing' || phoneticPosition === 'enclosing') {
    const outerColor = semanticPosition === 'enclosing' ? semColor : phonColor;
    const innerColor = semanticPosition === 'enclosing' ? phonColor : semColor;

    let innerX = 7;
    let innerY = 7;
    let innerW = 10;
    let innerH = 10;
    if (op === '⿸') {
      innerX = 9;
      innerY = 9;
      innerW = 13;
      innerH = 13;
    } else if (op === '⿺') {
      innerX = 9;
      innerY = 2;
      innerW = 13;
      innerH = 13;
    } else if (op === '⿹') {
      innerX = 2;
      innerY = 9;
      innerW = 13;
      innerH = 13;
    } else if (op === '⿵') {
      innerX = 6;
      innerY = 9;
      innerW = 12;
      innerH = 13;
    } else if (op === '⿶') {
      innerX = 6;
      innerY = 2;
      innerW = 12;
      innerH = 13;
    }

    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        role="img"
        aria-label={ariaLabel}
        className="shrink-0 rounded-md"
        data-testid="position-mini-diagram"
      >
        <rect x="1" y="1" width="22" height="22" rx="4" fill={outerColor} fillOpacity="0.88" />
        <rect
          x={innerX}
          y={innerY}
          width={innerW}
          height={innerH}
          rx="2.5"
          fill={innerColor}
          stroke="#FFFDF9"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  // Top / Bottom layouts
  if (semanticPosition === 'top' || semanticPosition === 'bottom') {
    const topColor = semanticPosition === 'top' ? semColor : phonColor;
    const bottomColor = semanticPosition === 'bottom' ? semColor : phonColor;
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        role="img"
        aria-label={ariaLabel}
        className="shrink-0 rounded-md"
        data-testid="position-mini-diagram"
      >
        <rect x="1" y="1" width="22" height="10" rx="3" fill={topColor} fillOpacity="0.9" />
        <rect x="1" y="13" width="22" height="10" rx="3" fill={bottomColor} fillOpacity="0.9" />
      </svg>
    );
  }

  // Left / Right layouts (including reversed Right-semantic / Left-phonetic)
  if (semanticPosition === 'left' || semanticPosition === 'right') {
    const leftColor = semanticPosition === 'left' ? semColor : phonColor;
    const rightColor = semanticPosition === 'right' ? semColor : phonColor;
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        role="img"
        aria-label={ariaLabel}
        className="shrink-0 rounded-md"
        data-testid="position-mini-diagram"
      >
        <rect x="1" y="1" width="10" height="22" rx="3" fill={leftColor} fillOpacity="0.9" />
        <rect x="13" y="1" width="10" height="22" rx="3" fill={rightColor} fillOpacity="0.9" />
      </svg>
    );
  }

  // Mixed / 3-part fallback
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      role="img"
      aria-label={ariaLabel}
      className="shrink-0 rounded-md"
      data-testid="position-mini-diagram"
    >
      <rect x="1" y="1" width="10" height="10" rx="2.5" fill={semColor} fillOpacity="0.9" />
      <rect x="13" y="1" width="10" height="10" rx="2.5" fill={phonColor} fillOpacity="0.9" />
      <rect x="1" y="13" width="22" height="10" rx="2.5" fill={phonColor} fillOpacity="0.45" />
    </svg>
  );
}

export function SoundSimilarityBadge({
  similarity,
  compact = false,
}: {
  similarity?: SoundSimilarity;
  compact?: boolean;
}) {
  if (!similarity) return null;
  const meta = SOUND_SIMILARITY_META[similarity];
  return (
    <span
      title={meta.hintVi}
      className={`inline-flex items-center rounded-full border font-semibold leading-none ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${meta.className}`}
      data-testid={`sound-similarity-${similarity}`}
    >
      {meta.shortLabel}
    </span>
  );
}

const POSITION_MEANING_ROWS = [
  {
    pos: 'left' as ComponentPosition,
    label: 'Nghĩa bên TRÁI (Âm bên phải)',
    pct: '65,8%',
    radicals: '扌 tay · 氵 nước · 口 miệng · 木 cây · 讠 lời · 纟 sợi · 亻 người · 忄 tâm · 钅 kim · 女 nữ',
    examples: '清 抱 访',
  },
  {
    pos: 'bottom' as ComponentPosition,
    label: 'Nghĩa bên DƯỚI (Âm bên trên)',
    pct: '9,8%',
    radicals: '心 tình cảm · 贝 tiền · 灬 lửa nấu · 皿 đồ đựng',
    examples: '忠 货 煮 盆',
  },
  {
    pos: 'top' as ComponentPosition,
    label: 'Nghĩa bên TRÊN (Âm bên dưới)',
    pct: '8,7%',
    radicals: '艹 cỏ cây · 宀 mái nhà · ⺮ tre · 雨 mưa',
    examples: '苹 客 等 零',
  },
  {
    pos: 'right' as ComponentPosition,
    label: 'Nghĩa bên PHẢI (Âm bên trái — đảo)',
    pct: '7,9%',
    radicals: '刂 dao · 攵 đánh/thả · 页 đầu · 力 sức · 戈 binh khí',
    examples: '放 顶 功 战',
  },
  {
    pos: 'enclosing' as ComponentPosition,
    label: 'Nghĩa BAO QUANH (Âm bên trong)',
    pct: '7,9%',
    radicals: '辶 bước đi · 疒 bệnh · 广/厂/户 nhà · 囗/门 vây/cửa',
    examples: '退 病 店 问',
  },
];

export function PositionMeaningGuideAccordion({
  defaultOpen = false,
  compact = false,
}: {
  defaultOpen?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState<boolean>(defaultOpen);

  return (
    <div
      className="rounded-xl border border-[#DFD2BC] bg-[#FFFDF9]"
      data-testid="position-meaning-guide"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`flex w-full min-h-[42px] items-center justify-between gap-2 text-left transition-colors hover:bg-[#FAF6EE] ${
          compact ? 'rounded-xl px-3 py-2' : 'rounded-xl px-3.5 py-2.5'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Compass className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
          <span className="text-xs font-bold leading-snug text-[#1C1917] sm:text-sm">
            Bí kíp nhìn vị trí đoán Nghĩa phù (66% nằm bên trái) &amp; 3 bẫy hay gặp
          </span>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#766B60] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[#EFE5D5] px-3.5 py-3 text-xs text-[#524A42]">
          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#0F766E]">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" />
              Ô xanh ngọc = Nghĩa phù (gợi ý nghĩa)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#C2410C]">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#C2410C]" />
              Ô cam đất = Thanh phù (gợi âm đọc)
            </span>
          </div>

          {/* 5-Position Table */}
          <div className="space-y-1.5">
            {POSITION_MEANING_ROWS.map((row) => (
              <div
                key={row.pos}
                className="flex items-start gap-2.5 rounded-lg border border-[#EFE5D5] bg-[#FAF6EE]/60 p-2"
              >
                <PositionMiniDiagram
                  semanticPosition={row.pos}
                  phoneticPosition={
                    row.pos === 'left'
                      ? 'right'
                      : row.pos === 'right'
                        ? 'left'
                        : row.pos === 'top'
                          ? 'bottom'
                          : row.pos === 'bottom'
                            ? 'top'
                            : 'inside'
                  }
                  idsLayout={row.pos === 'enclosing' ? '⿸' : ''}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold text-[#1C1917]">{row.label}</span>
                    <span className="font-formula rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                      {row.pct}
                    </span>
                  </div>
                  <p className="mt-0.5 leading-relaxed text-[#524A42]">{row.radicals}</p>
                  <p className="mt-0.5 font-hanzi text-xs font-semibold text-[#1C1917]">
                    VD: {row.examples}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* 3 Mandatory Traps for Vietnamese Learners */}
          <div className="rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>3 bẫy vị trí người Việt bắt buộc phải nhớ:</span>
            </p>
            <ul className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#1C1917]">
              <li>
                <strong>1. Bẫy 阝 Trái ≠ 阝 Phải:</strong>{' '}
                <span className="font-hanzi font-semibold text-[#0F766E]">阝 trái</span> ={' '}
                <strong>阜</strong> (đồi đất, bậc thang: <span className="font-hanzi">防 限 阶</span>) ·{' '}
                <span className="font-hanzi font-semibold text-[#C2410C]">阝 phải</span> ={' '}
                <strong>邑</strong> (thành ấp, địa danh: <span className="font-hanzi">都 邻 郊</span>).
              </li>
              <li>
                <strong>2. Bẫy 月 Trái ≠ 月 Phải:</strong>{' '}
                <span className="font-hanzi font-semibold text-[#0F766E]">月 trái</span> phần lớn ={' '}
                <strong>肉</strong> (thịt, cơ thể: <span className="font-hanzi">脸 肝 胞</span>) ·{' '}
                <span className="font-hanzi font-semibold text-[#C2410C]">月 phải</span> ={' '}
                mặt trăng / thời gian (<span className="font-hanzi">明 期 朗</span>).
              </li>
              <li>
                <strong>3. Bẫy đảo chiều (Âm nằm bên TRÁI):</strong> Khi bên phải là{' '}
                <span className="font-hanzi font-semibold">刂 攵 页 力 欠 戈 鸟</span> → phần gợi âm
                nằm bên <strong>TRÁI</strong> (<span className="font-hanzi">放 = 方+攵</span>,{' '}
                <span className="font-hanzi">顶 = 丁+页</span>,{' '}
                <span className="font-hanzi">功 = 工+力</span>).
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

interface StudioPhoneticFamilyCardProps {
  char: string;
  phoneticManifest?: PhoneticSeriesManifest | null;
  onSelectChar: (char: string) => void;
  onEnsureWaveLoaded?: (wave: 3 | 4) => void;
}

export function StudioPhoneticFamilyCard({
  char,
  phoneticManifest = null,
  onSelectChar,
  onEnsureWaveLoaded,
}: StudioPhoneticFamilyCardProps) {
  const { manifest } = usePhoneticSeriesManifest(phoneticManifest);

  const lookup = useMemo<{
    seriesId: string;
    chunkIndex: number;
    isStemItself: boolean;
  } | null>(() => {
    if (!manifest || !char) return null;
    const mapped = manifest.char_to_series?.[char];
    if (mapped) {
      const idxItem = manifest.series_index.find((s) => s.series_id === mapped.series_id);
      const isStem = Boolean(idxItem && idxItem.phonetic_stem === char && !idxItem.member_chars.includes(char));
      return {
        seriesId: mapped.series_id,
        chunkIndex: mapped.chunk_index,
        isStemItself: isStem,
      };
    }
    const asStem = manifest.series_index.find((s) => s.phonetic_stem === char);
    if (asStem) {
      return {
        seriesId: asStem.series_id,
        chunkIndex: asStem.chunk_index,
        isStemItself: true,
      };
    }
    return null;
  }, [manifest, char]);

  const { series, loading } = usePhoneticSeriesEntry(
    lookup?.seriesId ?? null,
    lookup?.chunkIndex ?? null,
    manifest,
  );

  if (!lookup) return null;

  if (loading || !series) {
    return (
      <div
        className="rounded-xl border border-[#C2410C]/35 bg-[#FFF7F1]/80 p-3.5 text-xs text-[#524A42]"
        data-testid={`studio-phonetic-family-${char}`}
      >
        Đang mở sơ đồ Họ chữ Thanh phù cho <span className="font-hanzi font-bold">{char}</span>…
      </div>
    );
  }

  const currentMember = series.members.find((m) => m.char === char) ?? null;
  const isStemItself = lookup.isStemItself && !currentMember;
  const simCounts = series.similarity_counts ?? {
    exact: series.members.filter((m) => m.sound_similarity === 'exact').length,
    tone_diff: series.members.filter((m) => m.sound_similarity === 'tone_diff').length,
    near_sound: series.members.filter((m) => m.sound_similarity === 'near_sound').length,
    drifted: series.members.filter((m) => m.sound_similarity === 'drifted').length,
  };
  const closeCount = simCounts.exact + simCounts.tone_diff;

  const handleOpenSibling = (m: PhoneticSeriesMember) => {
    if ((m.wave === 3 || m.wave === 4) && onEnsureWaveLoaded) {
      onEnsureWaveLoaded(m.wave);
    }
    onSelectChar(m.char);
  };

  return (
    <div
      className="space-y-3 rounded-xl border border-[#C2410C]/35 bg-[#FFF7F1]/80 p-3.5 sm:p-4"
      data-testid={`studio-phonetic-family-${char}`}
    >
      {/* Header: Family Hub */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Network className="h-4 w-4 shrink-0 text-[#C2410C]" aria-hidden="true" />
            <h4 className="text-sm font-bold text-[#C2410C]">
              Họ chữ Thanh phù{' '}
              <span className="font-hanzi text-base text-[#1C1917]">{series.phonetic_stem}</span> (
              {series.stem_pinyin} · {series.stem_han_viet})
            </h4>
            {isStemItself && (
              <span className="rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-bold text-[#FFFFFF]">
                Thanh phù gốc
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#524A42]">
            <strong className="text-[#1C1917]">{series.members.length} chữ cùng họ</strong> ·{' '}
            <span className="font-semibold text-[#0F766E]">{closeCount} giữ âm sát</span> ·{' '}
            <span className="font-semibold text-[#B45309]">{simCounts.near_sound} gần âm</span> ·{' '}
            <span className="font-semibold text-[#57534E]">{simCounts.drifted} biến âm cổ</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => speakMandarin(series.phonetic_stem, 0.9)}
          aria-label={`Nghe thanh phù gốc ${series.phonetic_stem}`}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#C2410C]/35 bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#C2410C] hover:bg-[#FFF1E6]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Nghe gốc {series.phonetic_stem}</span>
        </button>
      </div>

      {/* Current Character Position Breakdown */}
      {currentMember && (
        <div className="flex items-start gap-3 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] p-3">
          <PositionMiniDiagram
            semanticPosition={currentMember.semantic_position}
            phoneticPosition={currentMember.phonetic_position}
            idsLayout={currentMember.ids_layout}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#1C1917]">
                Vị trí trong chữ <span className="font-hanzi text-sm">{currentMember.char}</span>:
              </span>
              {currentMember.semantic_position && (
                <span className="rounded-md bg-[#E6F4F1] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                  {POSITION_SHORT_VI[currentMember.semantic_position]}
                </span>
              )}
              <SoundSimilarityBadge similarity={currentMember.sound_similarity} />
            </div>
            {currentMember.semantic_role_vi && (
              <p className="text-xs leading-relaxed text-[#1C1917]">
                {currentMember.semantic_role_vi}
              </p>
            )}
            {currentMember.note_vi && (
              <p className="text-[11px] italic text-[#92400E]">{currentMember.note_vi}</p>
            )}
          </div>
        </div>
      )}

      {/* Sound Pattern Summary */}
      <p className="text-xs leading-relaxed text-[#524A42]">{series.sound_pattern_vi}</p>

      {/* Sibling Cards — Horizontal Scroll on Mobile, Grid on Desktop */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
        {series.members.map((m) => {
          const isCurrent = m.char === char;
          return (
            <button
              key={`${series.series_id}-${m.char}`}
              type="button"
              onClick={() => !isCurrent && handleOpenSibling(m)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex w-[232px] shrink-0 items-start gap-2.5 overflow-hidden rounded-xl border p-2.5 text-left transition-colors sm:w-auto sm:min-w-0 ${
                isCurrent
                  ? 'border-[#C2410C] bg-[#FFF1E6] ring-1 ring-[#C2410C]/30'
                  : 'border-[#DFD2BC] bg-[#FFFDF9] hover:border-[#C2410C] hover:bg-[#FFF8F3]'
              }`}
            >
              <div className="flex flex-col items-center gap-1">
                <span className="font-hanzi text-2xl leading-none text-[#1C1917]">{m.char}</span>
                <PositionMiniDiagram
                  semanticPosition={m.semantic_position}
                  phoneticPosition={m.phonetic_position}
                  idsLayout={m.ids_layout}
                  size="sm"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-formula text-xs font-bold text-[#C2410C]">{m.pinyin}</span>
                  <span className="text-[11px] font-semibold text-[#524A42]">· {m.han_viet}</span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-[#1C1917]">
                  {m.meaning_vi}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="rounded bg-[#E6F4F1] px-1.5 py-0.5 font-hanzi text-[10px] font-semibold text-[#0F766E]">
                    {m.semantic_radical}
                  </span>
                  <SoundSimilarityBadge similarity={m.sound_similarity} compact />
                </div>
              </div>
              {!isCurrent && (
                <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[#C2410C]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* Collapsible Position → Meaning Guide & 3 Traps right inside Thẻ chữ */}
      <PositionMeaningGuideAccordion compact />
    </div>
  );
}

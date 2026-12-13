/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from 'react';
import { ExternalLink, ScrollText } from 'lucide-react';
import { withDataVersion } from '../data/loader';
import type { EvolutionStage } from '../types/hanzi';

export type AncientStageKey = 'giap_cot' | 'kim_van' | 'tieu_trien' | 'le_thu' | 'so_gian';

export interface AncientGlyphStageAsset {
  asset_type: 'archaeological_tracing_svg' | 'historical_script_svg' | 'open_historical_font';
  asset_url: string;
  source_id: string;
  artifact_ref: string;
  license: string;
  verified_at: string;
}

export interface AncientGlyphManifest {
  schema_version: string;
  generated_at_utc: string;
  source_summary_vi: string;
  total_characters: number;
  total_stage_assets: number;
  glyphs: Record<string, Partial<Record<AncientStageKey, AncientGlyphStageAsset>>>;
}

let cachedManifest: AncientGlyphManifest | null = null;
let cachedWave2Loaded = false;
let cachedWave3Loaded = false;
let inflightManifest: Promise<AncientGlyphManifest | null> | null = null;
let inflightWave2: Promise<AncientGlyphManifest | null> | null = null;
let inflightWave3: Promise<AncientGlyphManifest | null> | null = null;
const manifestListeners = new Set<(manifest: AncientGlyphManifest | null) => void>();

export function setAncientGlyphManifest(manifest: AncientGlyphManifest | null): void {
  cachedManifest = manifest;
  cachedWave2Loaded = false;
  cachedWave3Loaded = false;
  inflightManifest = null;
  inflightWave2 = null;
  inflightWave3 = null;
  for (const listener of manifestListeners) {
    listener(manifest);
  }
}

export function resetAncientGlyphManifestForTests(): void {
  cachedManifest = null;
  cachedWave2Loaded = false;
  cachedWave3Loaded = false;
  inflightManifest = null;
  inflightWave2 = null;
  inflightWave3 = null;
}

async function loadAncientGlyphManifestOnce(): Promise<AncientGlyphManifest | null> {
  if (cachedManifest) {
    return cachedManifest;
  }
  if (!inflightManifest) {
    inflightManifest = (async () => {
      try {
        if (typeof fetch !== 'function') {
          return null;
        }
        const resp = await fetch(withDataVersion('/data/ancient_glyph_manifest.json'));
        if (!resp.ok) {
          return null;
        }
        const parsed = (await resp.json()) as Partial<AncientGlyphManifest>;
        if (!parsed || typeof parsed.glyphs !== 'object' || parsed.glyphs === null) {
          return null;
        }
        const valid: AncientGlyphManifest = {
          schema_version: parsed.schema_version ?? '1.0.0',
          generated_at_utc: parsed.generated_at_utc ?? '',
          source_summary_vi: parsed.source_summary_vi ?? '',
          total_characters: parsed.total_characters ?? Object.keys(parsed.glyphs).length,
          total_stage_assets: parsed.total_stage_assets ?? 0,
          glyphs: { ...parsed.glyphs },
        };
        cachedManifest = valid;
        for (const listener of manifestListeners) {
          listener(valid);
        }
        return valid;
      } catch {
        return null;
      } finally {
        inflightManifest = null;
      }
    })();
  }
  return inflightManifest;
}

async function loadWave2AncientGlyphsOnce(): Promise<AncientGlyphManifest | null> {
  if (cachedWave2Loaded && cachedManifest) {
    return cachedManifest;
  }
  if (!inflightWave2) {
    inflightWave2 = (async () => {
      try {
        if (typeof fetch !== 'function') {
          return null;
        }
        const base = cachedManifest ?? (await loadAncientGlyphManifestOnce());
        const resp = await fetch(withDataVersion('/data/ancient_glyph_wave2.json'));
        if (!resp.ok) {
          cachedWave2Loaded = true;
          return base;
        }
        const parsed = (await resp.json()) as Partial<AncientGlyphManifest>;
        if (!parsed || typeof parsed.glyphs !== 'object' || parsed.glyphs === null) {
          cachedWave2Loaded = true;
          return base;
        }
        const merged: AncientGlyphManifest = {
          schema_version: base?.schema_version ?? parsed.schema_version ?? '1.0.0',
          generated_at_utc: base?.generated_at_utc ?? parsed.generated_at_utc ?? '',
          source_summary_vi: base?.source_summary_vi ?? parsed.source_summary_vi ?? '',
          total_characters: (base?.total_characters ?? 0) + (parsed.total_characters ?? 0),
          total_stage_assets: (base?.total_stage_assets ?? 0) + (parsed.total_stage_assets ?? 0),
          glyphs: { ...(base?.glyphs ?? {}), ...parsed.glyphs },
        };
        cachedManifest = merged;
        cachedWave2Loaded = true;
        for (const listener of manifestListeners) {
          listener(merged);
        }
        return merged;
      } catch {
        return cachedManifest;
      } finally {
        inflightWave2 = null;
      }
    })();
  }
  return inflightWave2;
}

async function loadWave3AncientGlyphsOnce(): Promise<AncientGlyphManifest | null> {
  if (cachedWave3Loaded && cachedManifest) {
    return cachedManifest;
  }
  if (!inflightWave3) {
    inflightWave3 = (async () => {
      try {
        if (typeof fetch !== 'function') {
          return null;
        }
        const base = cachedManifest ?? (await loadAncientGlyphManifestOnce());
        const resp = await fetch(withDataVersion('/data/ancient_glyph_wave3.json'));
        if (!resp.ok) {
          cachedWave3Loaded = true;
          return base;
        }
        const parsed = (await resp.json()) as Partial<AncientGlyphManifest>;
        if (!parsed || typeof parsed.glyphs !== 'object' || parsed.glyphs === null) {
          cachedWave3Loaded = true;
          return base;
        }
        const merged: AncientGlyphManifest = {
          schema_version: base?.schema_version ?? parsed.schema_version ?? '1.0.0',
          generated_at_utc: base?.generated_at_utc ?? parsed.generated_at_utc ?? '',
          source_summary_vi: base?.source_summary_vi ?? parsed.source_summary_vi ?? '',
          total_characters: (base?.total_characters ?? 0) + (parsed.total_characters ?? 0),
          total_stage_assets: (base?.total_stage_assets ?? 0) + (parsed.total_stage_assets ?? 0),
          glyphs: { ...(base?.glyphs ?? {}), ...parsed.glyphs },
        };
        cachedManifest = merged;
        cachedWave3Loaded = true;
        for (const listener of manifestListeners) {
          listener(merged);
        }
        return merged;
      } catch {
        return cachedManifest;
      } finally {
        inflightWave3 = null;
      }
    })();
  }
  return inflightWave3;
}

export function isAncientStage(
  stage: EvolutionStage['stage'] | AncientStageKey,
): stage is AncientStageKey {
  return (
    stage === 'giap_cot' ||
    stage === 'kim_van' ||
    stage === 'tieu_trien' ||
    stage === 'le_thu' ||
    stage === 'so_gian'
  );
}

export function getAncientGlyphAsset(
  manifest: AncientGlyphManifest | null,
  char: string,
  traditional: string | undefined,
  stage: EvolutionStage['stage'] | AncientStageKey,
): AncientGlyphStageAsset | null {
  if (!manifest || !isAncientStage(stage)) {
    return null;
  }
  const bySimp = manifest.glyphs[char]?.[stage];
  if (bySimp) {
    return bySimp;
  }
  if (traditional && traditional !== char) {
    return manifest.glyphs[traditional]?.[stage] ?? null;
  }
  return null;
}

export function useAncientGlyphAsset(
  char: string,
  traditional: string | undefined,
  stage: EvolutionStage['stage'] | AncientStageKey,
  includeWave2 = false,
  includeWave3 = false,
): AncientGlyphStageAsset | null {
  const [manifest, setManifest] = useState<AncientGlyphManifest | null>(() => cachedManifest);

  useEffect(() => {
    if (!isAncientStage(stage)) {
      return;
    }
    const listener = (next: AncientGlyphManifest | null) => setManifest(next);
    manifestListeners.add(listener);
    if (includeWave3 && !cachedWave3Loaded) {
      void loadWave3AncientGlyphsOnce().then((merged) => {
        if (merged) {
          setManifest(merged);
        }
      });
    } else if (includeWave2 && !cachedWave2Loaded) {
      void loadWave2AncientGlyphsOnce().then((merged) => {
        if (merged) {
          setManifest(merged);
        }
      });
    } else if (!cachedManifest) {
      void loadAncientGlyphManifestOnce().then((loaded) => {
        if (loaded) {
          setManifest(loaded);
        }
      });
    } else {
      setManifest(cachedManifest);
    }
    return () => {
      manifestListeners.delete(listener);
    };
  }, [stage, includeWave2, includeWave3]);

  return getAncientGlyphAsset(manifest, char, traditional, stage);
}

export function buildPaleographyLookupLinks(char: string, traditional?: string) {
  const lookupChar = traditional && traditional !== char ? traditional : char;
  const encoded = encodeURIComponent(lookupChar);
  return {
    lookupChar,
    xiaoxueUrl: 'https://xiaoxue.iis.sinica.edu.tw/',
    cuhkUrl: `https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=${encoded}`,
  };
}

interface HistoricalGlyphSvgProps {
  char: string;
  traditional?: string;
  stage: EvolutionStage['stage'] | AncientStageKey;
  labelVi: string;
  variant?: 'compact' | 'detail';
  includeWave2?: boolean;
  includeWave3?: boolean;
  assetOverride?: AncientGlyphStageAsset | null;
}

const STAGE_FRAME_CLASS: Record<AncientStageKey, string> = {
  giap_cot: 'border-[#C8B9A6] bg-[#F7F1E6]',
  kim_van: 'border-[#B9A48B] bg-[#F3EADF]',
  tieu_trien: 'border-[#B91C1C]/30 bg-[#FEF7F5]',
  le_thu: 'border-[#D5C3AA] bg-[#FAF6EE]',
  so_gian: 'border-[#B45309]/35 bg-[#FFFBEB]',
};

export function HistoricalGlyphSvg({
  char,
  traditional,
  stage,
  labelVi,
  variant = 'compact',
  includeWave2 = false,
  includeWave3 = false,
  assetOverride,
}: HistoricalGlyphSvgProps) {
  const manifestAsset = useAncientGlyphAsset(char, traditional, stage, includeWave2, includeWave3);
  const asset = assetOverride !== undefined ? assetOverride : manifestAsset;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [asset?.asset_url, char, stage]);

  if (stage === 'khai_thu') {
    return (
      <span
        className={`font-hanzi font-semibold leading-none text-[#B91C1C] ${
          variant === 'detail' ? 'text-5xl' : 'text-3xl'
        }`}
        aria-label={`${labelVi} của chữ ${char}`}
      >
        {char}
      </span>
    );
  }

  const frameClass = STAGE_FRAME_CLASS[stage];

  if (asset && !imgFailed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg border p-1 ${frameClass} ${
          variant === 'detail' ? 'h-20 w-20 p-2' : 'h-11 w-11'
        }`}
        title={`${labelVi} · ${asset.artifact_ref} (${asset.license})`}
      >
        <img
          src={asset.asset_url}
          alt={`Tự hình ${labelVi} chuẩn khảo cổ của chữ ${char} (${asset.artifact_ref})`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
          data-testid={`historical-svg-${stage}`}
        />
      </span>
    );
  }

  // Honest classical empty-state: NEVER draw synthetic SVG or fall back to modern Kaiti/Songti fonts.
  if (variant === 'detail') {
    const links = buildPaleographyLookupLinks(char, traditional);
    return (
      <div
        className="flex flex-col gap-2 rounded-xl border border-dashed border-[#C8AE86] bg-[#FFFDF9] p-3 text-left"
        data-testid={`historical-empty-${stage}`}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#524A42]">
          <ScrollText className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
          <span>Chưa có tư liệu khảo cổ đối chiếu</span>
        </div>
        <p className="text-xs leading-relaxed text-[#766B60]">
          Ứng dụng không vẽ mô phỏng hay dùng phông hiện đại thay thế cho{' '}
          <strong className="font-semibold text-[#524A42]">{labelVi}</strong>. Tra cứu trực tiếp tự
          hình chữ <strong className="font-hanzi text-sm text-[#1C1917]">{links.lookupChar}</strong>{' '}
          tại kho học thuật gốc:
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={links.xiaoxueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
          >
            <span>Tiểu Học Đường (小學堂)</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
          <a
            href={links.cuhkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]"
          >
            <span>CUHK Tự Khố (漢語多功能字庫)</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <span
      className="inline-flex h-11 w-full max-w-[84px] flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-[#C8AE86] bg-[#FAF6EE] px-1 text-center text-[#766B60]"
      role="img"
      aria-label={`Chưa có tư liệu khảo cổ đối chiếu cho ${labelVi} của chữ ${char}`}
      title="Chưa có tư liệu khảo cổ đối chiếu"
      data-testid={`historical-svg-${stage}`}
    >
      <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#A8947A]" aria-hidden="true" />
      <span className="text-[9px] font-medium leading-tight text-[#766B60]">Chưa có tư liệu</span>
    </span>
  );
}

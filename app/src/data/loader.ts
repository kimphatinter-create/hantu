import { setAudioManifest } from '../lib/tones';
import type {
  AncientGlyphManifest,
  AudioManifest,
  BoostDatasetBundle,
  BoostManifest,
  BoostVocabEntry,
  ComponentEntry,
  CurriculumDay,
  CurriculumWeek,
  ExpansionDatasetBundle,
  ExpansionManifest,
  ExpansionPracticeDataset,
  ExpansionVocabEntry,
  HandwritingIndexDataset,
  HanziEntry,
  HanziManifest,
  PhoneticSeriesChunk,
  PhoneticSeriesEntry,
  PhoneticSeriesManifest,
  PhoneticsCurriculum,
  SentenceBuilderDataset,
  TypingIndexDataset,
} from '../types/hanzi';

export interface AppDatasetBundle {
  characters: HanziEntry[];
  components: ComponentEntry[];
  phoneticsCurriculum: PhoneticsCurriculum;
  audioManifest: AudioManifest;
  curriculumWeeks: CurriculumWeek[];
  curriculumDays: CurriculumDay[];
  boost: BoostDatasetBundle;
  expansion: ExpansionDatasetBundle;
  ancientGlyphManifest: AncientGlyphManifest | null;
  phoneticSeriesManifest: PhoneticSeriesManifest | null;
}

const EMPTY_BOOST_BUNDLE: BoostDatasetBundle = {
  manifest: null,
  vocab: [],
  topics: [],
  sentenceBuilder: null,
};

const EMPTY_EXPANSION_BUNDLE: ExpansionDatasetBundle = {
  manifest: null,
  practice: null,
  wave3Vocab: [],
  wave4Vocab: [],
};

const EMPTY_AUDIO_MANIFEST: AudioManifest = {
  schema_version: '2.0.0',
  voices: { vi: '', zh: '' },
  vi: {},
  zh: {},
};

const waveCache = new Map<3 | 4, ExpansionVocabEntry[]>();
const waveInflight = new Map<3 | 4, Promise<ExpansionVocabEntry[]>>();
const phoneticChunkCache = new Map<number, PhoneticSeriesEntry[]>();
const phoneticChunkInflight = new Map<number, Promise<PhoneticSeriesEntry[]>>();
let typingIndexCache: TypingIndexDataset | null = null;
let typingIndexInflight: Promise<TypingIndexDataset> | null = null;
let handwritingIndexCache: HandwritingIndexDataset | null = null;
let handwritingIndexInflight: Promise<HandwritingIndexDataset> | null = null;

export function resetTypingCacheForTests(): void {
  typingIndexCache = null;
  typingIndexInflight = null;
  handwritingIndexCache = null;
  handwritingIndexInflight = null;
}

export async function loadTypingIndex(): Promise<TypingIndexDataset> {
  if (typingIndexCache) return typingIndexCache;
  if (typingIndexInflight) return typingIndexInflight;
  typingIndexInflight = fetchJson<TypingIndexDataset>('/data/typing_index.json')
    .then((data) => {
      typingIndexCache = data;
      typingIndexInflight = null;
      return data;
    })
    .catch((err) => {
      typingIndexInflight = null;
      throw err;
    });
  return typingIndexInflight;
}

export async function loadHandwritingIndex(): Promise<HandwritingIndexDataset> {
  if (handwritingIndexCache) return handwritingIndexCache;
  if (handwritingIndexInflight) return handwritingIndexInflight;
  handwritingIndexInflight = fetchJson<HandwritingIndexDataset>('/data/handwriting_index.json')
    .then((data) => {
      handwritingIndexCache = data;
      handwritingIndexInflight = null;
      return data;
    })
    .catch((err) => {
      handwritingIndexInflight = null;
      throw err;
    });
  return handwritingIndexInflight;
}

export function resetExpansionWaveCacheForTests(): void {
  waveCache.clear();
  waveInflight.clear();
}

export function resetPhoneticSeriesCacheForTests(): void {
  phoneticChunkCache.clear();
  phoneticChunkInflight.clear();
}

export function getDataVersion(): string {
  return typeof __APP_DATA_VERSION__ === 'string' ? __APP_DATA_VERSION__ : '';
}

export function withDataVersion(url: string): string {
  const version = getDataVersion();
  if (
    !version ||
    !url.startsWith('/data/') ||
    url.startsWith('/data/strokes/') ||
    /[?&]v=/.test(url)
  ) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(version)}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(withDataVersion(url));
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu (${response.status}): ${url}`);
  }
  return (await response.json()) as T;
}

async function fetchAudioManifestSafe(): Promise<AudioManifest> {
  try {
    const response = await fetch(withDataVersion('/data/audio_manifest.json'));
    if (!response.ok) {
      return EMPTY_AUDIO_MANIFEST;
    }
    const parsed = (await response.json()) as Partial<AudioManifest>;
    return {
      schema_version: parsed.schema_version ?? '2.0.0',
      voices: parsed.voices ?? { vi: '', zh: '' },
      vi: parsed.vi ?? {},
      zh: parsed.zh ?? {},
      syllables: parsed.syllables ?? {},
    };
  } catch {
    return EMPTY_AUDIO_MANIFEST;
  }
}

async function fetchHanziCurriculum(): Promise<{
  characters: HanziEntry[];
  weeks: CurriculumWeek[];
  days: CurriculumDay[];
}> {
  const manifestResp = await fetch(withDataVersion('/data/hanzi_manifest.json'));
  if (manifestResp.ok) {
    const manifest = (await manifestResp.json()) as Partial<HanziManifest>;
    if (Array.isArray(manifest.chunks) && manifest.chunks.length > 0) {
      const chunkPayloads = await Promise.all(
        manifest.chunks.map((chunkUrl) => fetchJson<{ entries: HanziEntry[] }>(chunkUrl)),
      );
      const characters = chunkPayloads.flatMap((p) => p.entries ?? []);
      return {
        characters,
        weeks: manifest.weeks ?? [],
        days: manifest.days ?? [],
      };
    }
  } else if (manifestResp.status >= 500) {
    throw new Error(`Không thể tải dữ liệu (${manifestResp.status}): /data/hanzi_manifest.json`);
  }

  // Fallback for single-chunk environments
  const singleChunk = await fetchJson<{ entries: HanziEntry[] }>('/data/hanzi_chunk_01.json');
  return {
    characters: singleChunk.entries ?? [],
    weeks: [],
    days: [],
  };
}

async function fetchBoostDatasetSafe(): Promise<BoostDatasetBundle> {
  try {
    const manifestResp = await fetch(withDataVersion('/data/boost_manifest.json'));
    if (!manifestResp.ok) {
      return EMPTY_BOOST_BUNDLE;
    }
    const manifest = (await manifestResp.json()) as Partial<BoostManifest>;
    if (!Array.isArray(manifest.vocab_chunks) || manifest.vocab_chunks.length === 0) {
      return EMPTY_BOOST_BUNDLE;
    }

    const [chunkPayloads, sentenceResp] = await Promise.all([
      Promise.all(
        manifest.vocab_chunks.map((chunkUrl) => fetchJson<{ entries: BoostVocabEntry[] }>(chunkUrl)),
      ),
      manifest.sentence_builder_data
        ? fetch(withDataVersion(manifest.sentence_builder_data))
        : Promise.resolve(null),
    ]);

    const vocab = chunkPayloads.flatMap((p) => p.entries ?? []);
    let sentenceBuilder: SentenceBuilderDataset | null = null;
    if (sentenceResp && sentenceResp.ok) {
      const parsedSb = (await sentenceResp.json()) as Partial<SentenceBuilderDataset>;
      if (Array.isArray(parsedSb.formulas) && parsedSb.roadmap) {
        sentenceBuilder = parsedSb as SentenceBuilderDataset;
      }
    }

    return {
      manifest: manifest as BoostManifest,
      vocab,
      topics: manifest.topics ?? [],
      sentenceBuilder,
    };
  } catch {
    return EMPTY_BOOST_BUNDLE;
  }
}

async function fetchExpansionMetaSafe(): Promise<ExpansionDatasetBundle> {
  try {
    const manifestResp = await fetch(withDataVersion('/data/expansion_manifest.json'));
    if (!manifestResp.ok) {
      return EMPTY_EXPANSION_BUNDLE;
    }
    const manifest = (await manifestResp.json()) as Partial<ExpansionManifest>;
    if (!Array.isArray(manifest.waves) || manifest.waves.length === 0) {
      return EMPTY_EXPANSION_BUNDLE;
    }

    let practice: ExpansionPracticeDataset | null = null;
    if (manifest.practice_data) {
      try {
        const prResp = await fetch(withDataVersion(manifest.practice_data));
        if (prResp.ok) {
          const parsedPr = (await prResp.json()) as Partial<ExpansionPracticeDataset>;
          if (Array.isArray(parsedPr.formulas)) {
            practice = {
              schema_version: parsedPr.schema_version ?? '1.0.0',
              formulas: parsedPr.formulas,
              scramble_drills: parsedPr.scramble_drills ?? [],
              scenarios: parsedPr.scenarios ?? [],
            };
          }
        }
      } catch {
        practice = null;
      }
    }

    return {
      manifest: manifest as ExpansionManifest,
      practice,
      wave3Vocab: waveCache.get(3) ?? [],
      wave4Vocab: waveCache.get(4) ?? [],
    };
  } catch {
    return EMPTY_EXPANSION_BUNDLE;
  }
}

export async function loadExpansionWaveVocab(
  wave: 3 | 4,
  manifest: ExpansionManifest | null,
): Promise<ExpansionVocabEntry[]> {
  const cached = waveCache.get(wave);
  if (cached && cached.length > 0) {
    return cached;
  }
  const existingPromise = waveInflight.get(wave);
  if (existingPromise) {
    return existingPromise;
  }
  const waveMeta = manifest?.waves.find((w) => w.wave === wave);
  if (!waveMeta || !Array.isArray(waveMeta.chunks) || waveMeta.chunks.length === 0) {
    return [];
  }

  const req = Promise.all(
    waveMeta.chunks.map((chunkUrl) => fetchJson<{ entries: ExpansionVocabEntry[] }>(chunkUrl)),
  )
    .then((payloads) => {
      const entries = payloads.flatMap((p) => p.entries ?? []);
      waveCache.set(wave, entries);
      waveInflight.delete(wave);
      return entries;
    })
    .catch((err) => {
      waveInflight.delete(wave);
      throw err;
    });

  waveInflight.set(wave, req);
  return req;
}

async function fetchAncientGlyphManifestSafe(): Promise<AncientGlyphManifest | null> {
  try {
    const response = await fetch(withDataVersion('/data/ancient_glyph_manifest.json'));
    if (!response.ok) {
      return null;
    }
    const parsed = (await response.json()) as Partial<AncientGlyphManifest>;
    if (!parsed || typeof parsed.glyphs !== 'object' || parsed.glyphs === null) {
      return null;
    }
    return {
      schema_version: parsed.schema_version ?? '1.0.0',
      generated_at_utc: parsed.generated_at_utc ?? '',
      source_summary_vi: parsed.source_summary_vi ?? '',
      total_characters:
        typeof parsed.total_characters === 'number'
          ? parsed.total_characters
          : Object.keys(parsed.glyphs).length,
      total_stage_assets: typeof parsed.total_stage_assets === 'number' ? parsed.total_stage_assets : 0,
      glyphs: parsed.glyphs,
    };
  } catch {
    return null;
  }
}

async function fetchPhoneticSeriesManifestSafe(): Promise<PhoneticSeriesManifest | null> {
  try {
    const response = await fetch(withDataVersion('/data/phonetic_series_manifest.json'));
    if (!response.ok) {
      return null;
    }
    const parsed = (await response.json()) as Partial<PhoneticSeriesManifest>;
    if (!parsed || !Array.isArray(parsed.series_index) || !Array.isArray(parsed.chunks)) {
      return null;
    }
    return {
      schema_version: parsed.schema_version ?? '2.0.0',
      total_series:
        typeof parsed.total_series === 'number'
          ? parsed.total_series
          : parsed.series_index.length,
      total_members: typeof parsed.total_members === 'number' ? parsed.total_members : 0,
      similarity_totals: parsed.similarity_totals,
      chunks: parsed.chunks,
      series_index: parsed.series_index,
      char_to_series: parsed.char_to_series ?? {},
    };
  } catch {
    return null;
  }
}

export async function loadPhoneticSeriesChunk(
  chunkIndex: number,
  manifest?: PhoneticSeriesManifest | null,
): Promise<PhoneticSeriesEntry[]> {
  const cached = phoneticChunkCache.get(chunkIndex);
  if (cached && cached.length > 0) {
    return cached;
  }
  const existingPromise = phoneticChunkInflight.get(chunkIndex);
  if (existingPromise) {
    return existingPromise;
  }
  const padded = String(chunkIndex).padStart(2, '0');
  const chunkUrl =
    manifest?.chunks?.[chunkIndex - 1] ?? `/data/phonetic_series_chunk_${padded}.json`;

  const req = fetchJson<PhoneticSeriesChunk>(chunkUrl)
    .then((payload) => {
      const series = payload.series ?? [];
      phoneticChunkCache.set(chunkIndex, series);
      phoneticChunkInflight.delete(chunkIndex);
      return series;
    })
    .catch((err) => {
      phoneticChunkInflight.delete(chunkIndex);
      throw err;
    });

  phoneticChunkInflight.set(chunkIndex, req);
  return req;
}

export async function loadAppDatasets(): Promise<AppDatasetBundle> {
  const [
    hanziBundle,
    componentsPayload,
    phoneticsCurriculum,
    audioManifest,
    boost,
    expansion,
    ancientGlyphManifest,
    phoneticSeriesManifest,
  ] = await Promise.all([
    fetchHanziCurriculum(),
    fetchJson<{ components: ComponentEntry[] }>('/data/components_core.json'),
    fetchJson<PhoneticsCurriculum>('/data/phonetics_curriculum.json'),
    fetchAudioManifestSafe(),
    fetchBoostDatasetSafe(),
    fetchExpansionMetaSafe(),
    fetchAncientGlyphManifestSafe(),
    fetchPhoneticSeriesManifestSafe(),
  ]);

  setAudioManifest(audioManifest);

  return {
    characters: hanziBundle.characters,
    components: componentsPayload.components ?? [],
    phoneticsCurriculum,
    audioManifest,
    curriculumWeeks: hanziBundle.weeks,
    curriculumDays: hanziBundle.days,
    boost,
    expansion,
    ancientGlyphManifest,
    phoneticSeriesManifest,
  };
}

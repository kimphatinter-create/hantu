import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HanziWriter from 'hanzi-writer';
import hanziManifest from '../public/data/hanzi_manifest.json';
import hanziChunk01 from '../public/data/hanzi_chunk_01.json';
import hanziChunk02 from '../public/data/hanzi_chunk_02.json';
import hanziChunk03 from '../public/data/hanzi_chunk_03.json';
import hanziChunk04 from '../public/data/hanzi_chunk_04.json';
import hanziChunk05 from '../public/data/hanzi_chunk_05.json';
import hanziChunk06 from '../public/data/hanzi_chunk_06.json';
import hanziChunk07 from '../public/data/hanzi_chunk_07.json';
import hanziChunk08 from '../public/data/hanzi_chunk_08.json';
import componentsData from '../public/data/components_core.json';
import phoneticsCurriculumData from '../public/data/phonetics_curriculum.json';
import phoneticSeriesManifestData from '../public/data/phonetic_series_manifest.json';
import phoneticSeriesChunk01Data from '../public/data/phonetic_series_chunk_01.json';
import phoneticSeriesChunk02Data from '../public/data/phonetic_series_chunk_02.json';
import phoneticSeriesChunk03Data from '../public/data/phonetic_series_chunk_03.json';
import phoneticSeriesChunk04Data from '../public/data/phonetic_series_chunk_04.json';
import exportedAudioManifest from '../public/data/audio_manifest.json';
import handwritingIndexData from '../public/data/handwriting_index.json';
import typingIndexData from '../public/data/typing_index.json';
import boostManifestData from '../public/data/boost_manifest.json';
import boostChunk01Data from '../public/data/boost_vocab_chunk_01.json';
import boostChunk02Data from '../public/data/boost_vocab_chunk_02.json';
import boostChunk03Data from '../public/data/boost_vocab_chunk_03.json';
import sentenceBuilderData from '../public/data/sentence_builder.json';
import expansionManifestData from '../public/data/expansion_manifest.json';
import expansionPracticeData from '../public/data/expansion_practice.json';
import wave3Chunk01Data from '../public/data/wave3_chunk_01.json';
import wave3Chunk02Data from '../public/data/wave3_chunk_02.json';
import wave3Chunk03Data from '../public/data/wave3_chunk_03.json';
import wave3Chunk04Data from '../public/data/wave3_chunk_04.json';
import wave4Chunk01Data from '../public/data/wave4_chunk_01.json';
import wave4Chunk02Data from '../public/data/wave4_chunk_02.json';
import wave4Chunk03Data from '../public/data/wave4_chunk_03.json';
import wave4Chunk04Data from '../public/data/wave4_chunk_04.json';
import wave4Chunk05Data from '../public/data/wave4_chunk_05.json';
import wave4Chunk06Data from '../public/data/wave4_chunk_06.json';
import wave4Chunk07Data from '../public/data/wave4_chunk_07.json';
import wave4Chunk08Data from '../public/data/wave4_chunk_08.json';
import wave4Chunk09Data from '../public/data/wave4_chunk_09.json';
import { App } from './App';
import {
  getDataVersion,
  resetExpansionWaveCacheForTests,
  resetPhoneticSeriesCacheForTests,
  withDataVersion,
} from './data/loader';
import { resetAncientGlyphManifestForTests } from './components/HistoricalGlyphSvg';
import { setPhoneticManifestCacheForTests } from './components/PhoneticFamilyWidgets';
import { buildCompositionRecipes, matchCompositionRecipe, splitUnicodeChars } from './lib/composition';
import { buildAppUrl, parseAppLocation, parseDayParam } from './lib/routing';
import {
  playSuccessChime,
  playToneContourSound,
  resetAudioContextForTests,
  sanitizeVietnameseSpeechText,
  selectMandarinVoice,
  setAudioManifest,
  speakMandarin,
  speakMandarinSequence,
  stopSpeech,
} from './lib/tones';
import type { HanziEntry } from './types/hanzi';

const ALL_CHUNKS: Record<string, { entries: unknown[] }> = {
  'hanzi_chunk_01.json': hanziChunk01,
  'hanzi_chunk_02.json': hanziChunk02,
  'hanzi_chunk_03.json': hanziChunk03,
  'hanzi_chunk_04.json': hanziChunk04,
  'hanzi_chunk_05.json': hanziChunk05,
  'hanzi_chunk_06.json': hanziChunk06,
  'hanzi_chunk_07.json': hanziChunk07,
  'hanzi_chunk_08.json': hanziChunk08,
};

const ALL_HANZI_ENTRIES = Object.values(ALL_CHUNKS).flatMap(
  (chunk) => chunk.entries as HanziEntry[],
);

const mockWriterInstances: Array<{
  showOutline: ReturnType<typeof vi.fn>;
  hideOutline: ReturnType<typeof vi.fn>;
  showCharacter: ReturnType<typeof vi.fn>;
  hideCharacter: ReturnType<typeof vi.fn>;
  pauseAnimation: ReturnType<typeof vi.fn>;
  cancelQuiz: ReturnType<typeof vi.fn>;
  animateCharacter: ReturnType<typeof vi.fn>;
  quiz: ReturnType<typeof vi.fn>;
  options?: { onLoadCharDataError?: (err: unknown) => void };
}> = [];

vi.mock('hanzi-writer', () => ({
  default: {
    create: vi.fn(
      (_el: unknown, _char: string, options?: { onLoadCharDataError?: (err: unknown) => void }) => {
        const instance = {
          showOutline: vi.fn(),
          hideOutline: vi.fn(),
          showCharacter: vi.fn(),
          hideCharacter: vi.fn(),
          pauseAnimation: vi.fn(),
          cancelQuiz: vi.fn(),
          animateCharacter: vi.fn((opts?: { onComplete?: () => void }) => {
            opts?.onComplete?.();
            return Promise.resolve();
          }),
          quiz: vi.fn(() => Promise.resolve()),
          options,
        };
        mockWriterInstances.push(instance);
        return instance;
      },
    ),
  },
}));

const EXPANSION_CHUNKS: Record<string, { entries: unknown[] }> = {
  'wave3_chunk_01.json': wave3Chunk01Data,
  'wave3_chunk_02.json': wave3Chunk02Data,
  'wave3_chunk_03.json': wave3Chunk03Data,
  'wave3_chunk_04.json': wave3Chunk04Data,
  'wave4_chunk_01.json': wave4Chunk01Data,
  'wave4_chunk_02.json': wave4Chunk02Data,
  'wave4_chunk_03.json': wave4Chunk03Data,
  'wave4_chunk_04.json': wave4Chunk04Data,
  'wave4_chunk_05.json': wave4Chunk05Data,
  'wave4_chunk_06.json': wave4Chunk06Data,
  'wave4_chunk_07.json': wave4Chunk07Data,
  'wave4_chunk_08.json': wave4Chunk08Data,
  'wave4_chunk_09.json': wave4Chunk09Data,
};

function respondStandardDataset(url: string): Response {
  if (url.includes('hanzi_manifest.json')) {
    return new Response(JSON.stringify(hanziManifest), { status: 200 });
  }
  for (const [chunkName, payload] of Object.entries(ALL_CHUNKS)) {
    if (url.includes(chunkName)) {
      return new Response(JSON.stringify(payload), { status: 200 });
    }
  }
  if (url.includes('components_core.json')) {
    return new Response(JSON.stringify(componentsData), { status: 200 });
  }
  if (url.includes('phonetics_curriculum.json')) {
    return new Response(JSON.stringify(phoneticsCurriculumData), { status: 200 });
  }
  if (url.includes('phonetic_series_manifest.json')) {
    return new Response(JSON.stringify(phoneticSeriesManifestData), { status: 200 });
  }
  if (url.includes('phonetic_series_chunk_01.json')) {
    return new Response(JSON.stringify(phoneticSeriesChunk01Data), { status: 200 });
  }
  if (url.includes('phonetic_series_chunk_02.json')) {
    return new Response(JSON.stringify(phoneticSeriesChunk02Data), { status: 200 });
  }
  if (url.includes('phonetic_series_chunk_03.json')) {
    return new Response(JSON.stringify(phoneticSeriesChunk03Data), { status: 200 });
  }
  if (url.includes('phonetic_series_chunk_04.json')) {
    return new Response(JSON.stringify(phoneticSeriesChunk04Data), { status: 200 });
  }
  if (url.includes('boost_manifest.json')) {
    return new Response(JSON.stringify(boostManifestData), { status: 200 });
  }
  if (url.includes('boost_vocab_chunk_01.json')) {
    return new Response(JSON.stringify(boostChunk01Data), { status: 200 });
  }
  if (url.includes('boost_vocab_chunk_02.json')) {
    return new Response(JSON.stringify(boostChunk02Data), { status: 200 });
  }
  if (url.includes('boost_vocab_chunk_03.json')) {
    return new Response(JSON.stringify(boostChunk03Data), { status: 200 });
  }
  if (url.includes('sentence_builder.json')) {
    return new Response(JSON.stringify(sentenceBuilderData), { status: 200 });
  }
  if (url.includes('expansion_manifest.json')) {
    return new Response(JSON.stringify(expansionManifestData), { status: 200 });
  }
  if (url.includes('expansion_practice.json')) {
    return new Response(JSON.stringify(expansionPracticeData), { status: 200 });
  }
  for (const [chunkName, payload] of Object.entries(EXPANSION_CHUNKS)) {
    if (url.includes(chunkName)) {
      return new Response(JSON.stringify(payload), { status: 200 });
    }
  }
  if (url.includes('audio_manifest.json')) {
    // Empty audio manifest in UI tests so Mandarin speech-fallback notices are tested deterministically
    return new Response(
      JSON.stringify({
        schema_version: '1.0.0',
        voices: { zh: 'zh-CN-XiaoxiaoNeural' },
        vi: {},
        zh: {},
      }),
      { status: 200 },
    );
  }
  if (url.includes('typing_index.json')) {
    return new Response(JSON.stringify(typingIndexData), { status: 200 });
  }
  if (url.includes('handwriting_index.json')) {
    return new Response(JSON.stringify(handwritingIndexData), { status: 200 });
  }
  if (url.includes('ancient_glyph_wave2.json') || url.includes('ancient_glyph_manifest.json')) {
    return new Response(
      JSON.stringify({ schema_version: '1.0.0', total_characters: 0, total_stage_assets: 0, glyphs: {} }),
      { status: 200 },
    );
  }
  if (url.includes('/data/strokes/')) {
    return new Response(
      JSON.stringify({
        strokes: [
          'M 0 0 L 100 100',
          'M 100 0 L 200 100',
          'M 200 0 L 300 100',
          'M 300 0 L 400 100',
        ],
        medians: [[[0, 0]], [[100, 0]], [[200, 0]], [[300, 0]]],
      }),
      { status: 200 },
    );
  }
  return new Response(JSON.stringify({ strokes: [], medians: [] }), { status: 200 });
}

function stubStandardDatasetFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => respondStandardDataset(String(input))),
  );
}

describe('Hán Tự Gốc — 30-Day 4-Pillar Learning App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    mockWriterInstances.length = 0;
    setAudioManifest(null);
    resetExpansionWaveCacheForTests();
    resetPhoneticSeriesCacheForTests();
    setPhoneticManifestCacheForTests(null);
    resetAncientGlyphManifestForTests();
    vi.mocked(HanziWriter.create).mockClear();
    stubStandardDatasetFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renames tab to Học chữ, renders 30 sequential days (Ngày 1..30), and navigates into 4-Pillar Character Studio', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i }),
    ).toBeInTheDocument();

    // Navbar first tab is renamed to "Học chữ" (no longer "Hôm nay")
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).getByRole('button', { name: /Học chữ/i })).toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: /Hôm nay/i })).not.toBeInTheDocument();

    // Collapsible 30-day dropdown ("xổ bảng") is CLOSED by default so character cards stay uncluttered
    expect(screen.queryByRole('group', { name: 'Danh sách 30 ngày học chữ' })).not.toBeInTheDocument();
    const dayDropdownTrigger = screen.getByRole('button', { name: /Ngày 1\/30/i });
    expect(dayDropdownTrigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(dayDropdownTrigger);

    // All 30 day buttons (Ngày 1 .. Ngày 30) appear cleanly inside the opened dropdown panel
    const dayGrid = screen.getByRole('group', { name: 'Danh sách 30 ngày học chữ' });
    for (let d = 1; d <= 30; d += 1) {
      expect(within(dayGrid).getByRole('button', { name: new RegExp(`^Ngày ${d}:`) })).toBeInTheDocument();
    }

    // Switch to Ngày 25 -> URL updates to /?day=25, auto-closes dropdown, and shows Họ Thanh phù 青
    await user.click(within(dayGrid).getByRole('button', { name: /^Ngày 25:/ }));
    expect(window.location.search).toBe('?day=25');
    expect(screen.queryByRole('group', { name: 'Danh sách 30 ngày học chữ' })).not.toBeInTheDocument();
    expect(screen.getByTestId('day-panel-25')).toHaveTextContent(/Ngày 25/i);
    expect(screen.getByTestId('day-panel-25')).toHaveTextContent(/Mục tiêu giao tiếp:/i);

    // Re-open dropdown and switch to Ngày 30 -> shows final day characters & review milestone
    await user.click(screen.getByRole('button', { name: /Ngày 25\/30/i }));
    await user.click(
      within(screen.getByRole('group', { name: 'Danh sách 30 ngày học chữ' })).getByRole('button', {
        name: /^Ngày 30:/,
      }),
    );
    expect(window.location.search).toBe('?day=30');
    expect(screen.getByTestId('day-panel-30')).toHaveTextContent(/Ngày 30/i);

    // Return to Ngày 1 -> Primary CTA opens Studio on 日
    await user.click(screen.getByRole('button', { name: /Ngày 30\/30/i }));
    await user.click(
      within(screen.getByRole('group', { name: 'Danh sách 30 ngày học chữ' })).getByRole('button', {
        name: /^Ngày 1:/,
      }),
    );
    expect(window.location.search).toBe('');
    const primaryCta = screen.getByRole('button', { name: /Học ngay Ngày 1/i });
    await user.click(primaryCta);
    expect(window.location.pathname).toBe('/studio');
    expect(decodeURIComponent(window.location.search)).toBe('?char=日');

    // Layer 1 & 4 Pillar tabs visible + historical SVG for 日
    expect(await screen.findByRole('tab', { name: /1\. Lịch sử & Nghĩa/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText(/Tiến hóa tự hình qua 5 thời kỳ/i)).toBeInTheDocument();
    expect(screen.getByTestId('historical-svg-giap_cot')).toBeInTheDocument();
    expect(screen.getByText(/xiaoxue_sinica:giap_cot:日/i)).toBeInTheDocument();

    // Switch Day dropdown to Ngày 25 and open 清
    const daySelect = screen.getByLabelText('Chuyển nhanh ngày học');
    await user.selectOptions(daySelect, '25');
    await user.click(screen.getByRole('button', { name: /^清\s+qīng$/i }));
    expect(window.location.pathname).toBe('/studio');
    expect(decodeURIComponent(window.location.search)).toBe('?char=清');

    // Switch to Tab 2 (Ghép chữ) on character 清
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    expect(screen.getAllByText(/Nghĩa phù · Mảnh gợi nghĩa/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Thanh phù · Mảnh gợi âm/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Bộ thủ Khang Hy số 85/i)).toBeInTheDocument();

    // Switch to Tab 3 (Phát âm)
    await user.click(screen.getByRole('tab', { name: /3\. Phát âm/i }));
    expect(screen.getByText(/Đường nét thanh điệu/i)).toBeInTheDocument();
    expect(screen.getByText(/Mẹo đặt lưỡi cho người Việt/i)).toBeInTheDocument();

    // Switch to Tab 4 (Tập viết)
    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(screen.getByText(/Trạng thái tập viết/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem nét/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tô theo/i }));
    expect(screen.getByText(/tô theo đường nét mờ/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tự viết/i }));
    expect(screen.getByText(/tự viết không cần nét mờ/i)).toBeInTheDocument();
  });

  it('uses text-only Vietnamese descriptions (zero Vietnamese audio buttons or MP3 clips) while preserving Mandarin audio & tone chimes', async () => {
    const user = userEvent.setup();

    // Exported audio_manifest.json must have 0 Vietnamese MP3 clips and >= 500 lightweight Mandarin clips
    expect(Object.keys(exportedAudioManifest.vi)).toHaveLength(0);
    expect(Object.keys(exportedAudioManifest.zh).length).toBeGreaterThanOrEqual(500);

    // Home view: no Vietnamese intro audio button
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });
    expect(screen.queryByRole('button', { name: /Nghe mô tả/i })).not.toBeInTheDocument();

    // Studio view on 请: open collapsible day dropdown, pick Ngày 25, open 请
    await user.click(screen.getByRole('button', { name: /Ngày 1\/30/i }));
    await user.click(screen.getByRole('button', { name: /^Ngày 25:/ }));
    await user.click(screen.getByRole('button', { name: /Mời, xin, vui lòng/i }));
    expect(await screen.findByText(/Mời, xin, vui lòng/i)).toBeInTheDocument();
    expect(screen.getByTestId('historical-svg-kim_van')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /Nghe mô tả tiếng Việt/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nghe kể lịch sử/i })).not.toBeInTheDocument();

    // Mandarin audio button works cleanly
    await user.click(screen.getByRole('button', { name: /Nghe phát âm chữ/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/chưa có giọng đọc tiếng Trung cục bộ/i);

    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    expect(screen.queryByRole('button', { name: /Nghe giải thích/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /3\. Phát âm/i }));
    expect(screen.queryByRole('button', { name: /Nghe hướng dẫn \(Việt\)/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Nghe cao độ thanh/i }));
    expect(screen.getAllByRole('status').some((el) => /Thanh 3/i.test(el.textContent ?? ''))).toBe(
      true,
    );
    expect(playToneContourSound(3).messageVi).toContain('214');

    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(screen.queryByRole('button', { name: /Nghe quy tắc/i })).not.toBeInTheDocument();

    // Components view: no Vietnamese component audio button
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /^Bộ kiện$/i }));
    expect(screen.queryByRole('button', { name: /Nghe mô tả bộ kiện/i })).not.toBeInTheDocument();
  });

  it('separates historical etymology from mnemonic notice on 青 and toggles SRS mastery', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?day=25');
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    await user.click(screen.getByRole('button', { name: /Màu xanh \(xanh lá\/xanh biếc\)/i }));
    expect(screen.getByText(/Nghĩa gốc ban đầu \(Lịch sử thật\)/i)).toBeInTheDocument();
    expect(screen.getByTestId('mnemonic-callout')).toHaveTextContent(
      /Mẹo nhớ nhanh \(Không phải lịch sử gốc\)/i,
    );

    const masterBtn = screen.getByRole('button', { name: /Đánh dấu đã nắm vững/i });
    await user.click(masterBtn);
    expect(screen.getByRole('button', { name: /Đã nắm vững chữ này/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('hantugoc_srs_progress_v1')).toContain('"mastered":true');
  });

  it('combines semantic + phonetic pieces in Component Builder Lab and handles invalid pairs gracefully', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /Ghép chữ/i }));
    expect(window.location.pathname).toBe('/composer');

    // Filter to Họ Thanh (青) so pieces are compact and unambiguous, then combine 氵 + 青 -> 清
    await user.click(await screen.findByRole('button', { name: /Họ Thanh \(青\)/i }));
    await user.click(screen.getByRole('button', { name: /氵\s*Nước/i }));
    await user.click(screen.getByRole('button', { name: /^青/ }));
    expect(screen.getByText(/Ghép thành công!/i)).toBeInTheDocument();
    expect(screen.getByText(/Trong sạch, rõ ràng/i)).toBeInTheDocument();

    // Clicking Mandarin audio button surfaces graceful fallback notice when no MP3 & no zh voice
    await user.click(screen.getByRole('button', { name: /Nghe tiếng Trung/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/chưa có giọng đọc tiếng Trung cục bộ/i);

    // Switch back to Tất cả and combine an invalid pair (氵 + 巳) -> gentle guidance
    await user.click(screen.getByRole('button', { name: /^Tất cả/i }));
    await user.click(screen.getByRole('button', { name: /氵\s*Nước/i }));
    await user.click(screen.getByRole('button', { name: /巳\s*Bào thai/i }));
    expect(screen.getByText(/Cặp mảnh này chưa nằm trong bộ mẫu 30 ngày/i)).toBeInTheDocument();
  });

  it('displays clean Bộ kiện library (without 12-source clutter) and filters non-Kangxi components', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /^Bộ kiện$/i }));
    expect(window.location.pathname).toBe('/components');

    // 12-source attribution section stays removed from UI
    expect(
      screen.queryByText(/Minh bạch Học thuật & Bản quyền 12 Nguồn Dữ liệu Mở/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`Kho ${componentsData.components.length} Bộ Kiện Cốt Lõi`, 'i')),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Không phải Bộ thủ Khang Hy/i }));
    expect(screen.getByText(/Bao \(Bọc \/ Bào thai/i)).toBeInTheDocument();
    expect(screen.getByText(/Tị \(Hình bào thai\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Ba \(Thanh phù nhóm bā\/bà\/bǎ\/pá/i)).toBeInTheDocument();

    // Deep-link from Bộ kiện "Ghép thử" into Component Builder
    await user.click(screen.getAllByRole('button', { name: /Ghép thử/i })[0]);
    expect(window.location.pathname).toBe('/composer');
  });

  it('preserves Unicode astral codepoints, validates 200-char manifest & routing helpers', () => {
    expect(hanziManifest.total_characters).toBe(200);
    expect(hanziManifest.days).toHaveLength(30);
    expect(hanziManifest.weeks).toHaveLength(4);
    expect(ALL_HANZI_ENTRIES).toHaveLength(200);

    // Astral CJK Extension B character (U+201A2 𠆢) must count as 1 character, not 2 UTF-16 code units
    expect(splitUnicodeChars('𠆢清')).toEqual(['𠆢', '清']);

    const recipes = buildCompositionRecipes(ALL_HANZI_ENTRIES);
    expect(recipes.length).toBeGreaterThanOrEqual(70);
    expect(matchCompositionRecipe(recipes, '氵', '青')?.entry.char).toBe('清');
    expect(matchCompositionRecipe(recipes, '氵', '包')?.entry.char).toBe('泡');
    expect(matchCompositionRecipe(recipes, '扌', '包')?.entry.char).toBe('抱');
    expect(matchCompositionRecipe(recipes, '女', '子')?.entry.char).toBe('好');
    expect(matchCompositionRecipe(recipes, '木', '木')?.entry.char).toBe('林');
    expect(matchCompositionRecipe(recipes, '女', '马')?.entry.char).toBe('妈');
    expect(matchCompositionRecipe(recipes, '氵', '巳')).toBeNull();

    // Routing helper unit assertions (exact ParsedLocation shape + parseDayParam)
    expect(parseAppLocation('/studio', '?char=晴')).toEqual({ route: 'studio', char: '晴', piece: null });
    expect(parseAppLocation('/studio/%E6%99%B4', '')).toEqual({ route: 'studio', char: '晴', piece: null });
    expect(parseAppLocation('/composer/', '?piece=%E6%B0%B5')).toEqual({
      route: 'composer',
      char: null,
      piece: '氵',
    });
    expect(parseAppLocation('/unknown', '')).toEqual({ route: 'home', char: null, piece: null });
    expect(parseDayParam('?day=15')).toBe(15);
    expect(parseDayParam('?day=0')).toBeNull();
    expect(parseDayParam('?day=31')).toBeNull();
    expect(buildAppUrl('home', null, null, 12)).toBe('/?day=12');
    expect(buildAppUrl('studio', '晴')).toBe('/studio?char=%E6%99%B4');
    expect(buildAppUrl('composer', null, '氵')).toBe('/composer?piece=%E6%B0%B5');
  });

  it('exercises 5-stage Phonetics Lab (tones, initials, finals, Ytenx, Sight-to-Sound) and speech fallback', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /Phát âm/i }));
    expect(window.location.pathname).toBe('/phonetics');

    // Stage 1: Tone quiz & 20 tone pairs (no Vietnamese audio buttons)
    expect(await screen.findByText(/20 Cặp Thanh điệu thực tế/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nghe mẹo khẩu hình/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Nghe phát âm chậm/i }));
    expect(screen.getByText(/chưa có giọng đọc tiếng Trung cục bộ/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /T5 · \(nhẹ\)/i })).toBeInTheDocument();

    // First character in Day 1 order is 日 (tone 4) -> test wrong tone (1) then right tone (4)
    await user.click(screen.getByRole('button', { name: /T1 ˉ \(55\)/i }));
    expect(screen.getByText(/Chưa đúng rồi — 日 đọc là rì \(Thanh 4\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /T4 ˋ \(51\)/i }));
    expect(screen.getByText(/Chính xác! 日 đọc là rì \(Thanh 4\)/i)).toBeInTheDocument();

    // Stage 2 & 3 & 4 & 5 tabs
    await user.click(screen.getByRole('tab', { name: /2\. 21 Thanh mẫu/i }));
    expect(screen.getByText(/Bẫy Bật Hơi vs Không Bật Hơi/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /3\. 36 Vận mẫu/i }));
    expect(screen.getByText(/3 Bẫy Chính tả Pinyin/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /4\. Cầu nối Hán-Việt/i }));
    expect(
      screen.getByText(/12 Quy luật chuyển âm Ytenx \(Quảng Vận\) ↔ Hán-Việt ↔ Phổ thông/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /5\. Nhìn chữ đoán âm/i }));
    expect(screen.getByText(/Thang 3 Mức Tin Cậy/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^qīng$/i }));
    expect(screen.getByText(/Chính xác! 清 đọc là qīng/i)).toBeInTheDocument();

    const speechRes = speakMandarin('日', 0.65);
    expect(speechRes.supported).toBe(false);
    expect(speechRes.messageVi).toContain('chưa có giọng đọc tiếng Trung cục bộ');
  });

  it('keeps Layer 3 academic deep-dive collapsed by default and recovers cleanly from fetch errors', async () => {
    const user = userEvent.setup();

    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (shouldFail) {
          return new Response('Server Error', { status: 500 });
        }
        return respondStandardDataset(String(input));
      }),
    );

    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Đã xảy ra lỗi tải dữ liệu/i);

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: /Thử tải lại/i }));
    expect(
      await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i }),
    ).toBeInTheDocument();

    // Open Studio and verify Layer 3 <details> is collapsed by default (Rule 01)
    await user.click(screen.getByRole('button', { name: /Học ngay Ngày 1/i }));
    const summary = screen.getByText(/Xem sâu hơn/i);
    const detailsEl = summary.closest('details');
    expect(detailsEl).not.toBeNull();
    expect(detailsEl?.open).toBe(false);
  });

  it('supports Vercel SPA deep links (/composer, /studio?char=晴, /?day=16) and popstate Back/Forward navigation', async () => {
    window.history.replaceState(null, '', '/studio?char=%E6%99%B4');
    render(<App />);

    // Renders Studio directly on 晴 without fabricating Giáp cốt / Kim văn SVGs (Rule 02)
    expect(await screen.findByText(/Trời nắng, quang đãng/i)).toBeInTheDocument();
    expect(screen.queryByTestId('historical-svg-giap_cot')).not.toBeInTheDocument();
    expect(screen.queryByTestId('historical-svg-kim_van')).not.toBeInTheDocument();
    expect(screen.getByTestId('historical-svg-tieu_trien')).toBeInTheDocument();

    // Open Layer 3 <details>, switch to confusable char 清 -> Layer 3 resets to collapsed
    const user = userEvent.setup();
    await user.click(screen.getByText(/Xem sâu hơn/i));
    expect(screen.getByText(/Xem sâu hơn/i).closest('details')?.open).toBe(true);
    await user.click(screen.getByTitle(/Mở chữ 清 để so sánh/i));
    expect(screen.getByText(/Xem sâu hơn/i).closest('details')?.open).toBe(false);

    // Simulate browser popstate to /?day=16 (Họ Bao)
    act(() => {
      window.history.replaceState(null, '', '/?day=16');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByTestId('day-panel-16')).toBeInTheDocument();

    // Simulate browser popstate to /composer
    act(() => {
      window.history.replaceState(null, '', '/composer');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(
      await screen.findByRole('heading', { name: /Chọn 1 mảnh gợi nghĩa/i }),
    ).toBeInTheDocument();
  });

  it('survives corrupt localStorage entries without crashing and caps Navbar mastered count to 200', async () => {
    window.localStorage.setItem(
      'hantugoc_srs_progress_v1',
      JSON.stringify({
        清: null,
        stale_out_of_dataset: {
          char: '龍',
          mastered: true,
          writingCompleted: false,
          composedCount: 0,
          lastStudiedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    );

    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Đã thuộc 0/200')).toBeInTheDocument();
  });

  it('cleans up HanziWriter animations on character switch and retries stroke load after error', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/studio/%E6%B8%85');
    render(<App />);
    await screen.findByText(/Trong sạch, rõ ràng/i);

    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(mockWriterInstances.length).toBe(1);

    // Simulate stroke JSON load error then click Reset -> must re-create writer to retry
    const firstWriter = mockWriterInstances[0];
    act(() => {
      firstWriter.options?.onLoadCharDataError?.(new Error('network fail'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Chưa tải được dữ liệu nét viết cho chữ 清/i);

    await user.click(screen.getByRole('button', { name: /Làm mới khung viết/i }));
    expect(mockWriterInstances.length).toBe(2);
    expect(firstWriter.pauseAnimation).toHaveBeenCalled();
    expect(firstWriter.cancelQuiz).toHaveBeenCalled();

    // Canvas container enforces touch-none for mobile stroke drawing and ignores stale animate callbacks
    const canvasBox = screen.getByLabelText(/Khung ô chữ điền tập viết chữ 清/i);
    expect(canvasBox.className).toContain('touch-none');

    let capturedOnComplete: (() => void) | undefined;
    const activeWriter = mockWriterInstances[1];
    activeWriter.animateCharacter.mockImplementationOnce((opts?: { onComplete?: () => void }) => {
      capturedOnComplete = opts?.onComplete;
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: /Xem nét/i }));
    await user.click(screen.getByRole('button', { name: /Tô theo/i }));
    expect(activeWriter.cancelQuiz).toHaveBeenCalled();

    // Fire interrupted animate callback after switching to Tô theo -> must NOT overwrite status
    act(() => {
      capturedOnComplete?.();
    });
    expect(screen.getByRole('status')).toHaveTextContent(/tô theo đường nét mờ/i);
    expect(screen.getByRole('status')).not.toHaveTextContent(/Đã chiếu xong/i);

    // Positional precedence check for reversed component pairs
    const baseEntry = ALL_HANZI_ENTRIES[0];
    const swappedRecipes = [
      { leftSymbol: '口', rightSymbol: '木', entry: { ...baseEntry, char: '呆' } },
      { leftSymbol: '木', rightSymbol: '口', entry: { ...baseEntry, char: '杏' } },
    ];
    expect(matchCompositionRecipe(swappedRecipes, '木', '口')?.entry.char).toBe('杏');
    expect(matchCompositionRecipe(swappedRecipes, '口', '木')?.entry.char).toBe('呆');
  });

  it('switches classical Chinese scene backgrounds per top-level tab and Studio pillar tab', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const backdrop = screen.getByTestId('tab-scene-backdrop');
    expect(backdrop).toHaveAttribute('data-scene', 'home');
    expect(backdrop).toHaveAttribute('data-scene-title', 'Sơn Thủy Bình Minh');

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });

    await user.click(within(nav).getByRole('button', { name: /Thẻ chữ/i }));
    expect(backdrop).toHaveAttribute('data-scene', 'studio');
    expect(backdrop).toHaveAttribute('data-scene-title', 'Thư Phòng Bút Mặc');
    expect(backdrop).toHaveAttribute('data-studio-pillar', 'etymology');

    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    expect(backdrop).toHaveAttribute('data-studio-pillar', 'composition');

    await user.click(screen.getByRole('tab', { name: /3\. Phát âm/i }));
    expect(backdrop).toHaveAttribute('data-studio-pillar', 'phonetics');

    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(backdrop).toHaveAttribute('data-studio-pillar', 'writing');

    await user.click(within(nav).getByRole('button', { name: /Ghép chữ/i }));
    expect(backdrop).toHaveAttribute('data-scene', 'composer');
    expect(backdrop).toHaveAttribute('data-scene-title', 'Song Cửa Ngọc Bích');

    await user.click(within(nav).getByRole('button', { name: /Phát âm/i }));
    expect(backdrop).toHaveAttribute('data-scene', 'phonetics');
    expect(backdrop).toHaveAttribute('data-scene-title', 'Cổ Cầm Thính Vũ');

    await user.click(within(nav).getByRole('button', { name: /Bộ kiện/i }));
    expect(backdrop).toHaveAttribute('data-scene', 'components');
    expect(backdrop).toHaveAttribute('data-scene-title', 'Tàng Kinh Các');
  });

  it('supports Tra cứu (200 chữ) mode with diacritic-free Vietnamese search and Họ Bao filter', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // Switch to Tra cứu (200 chữ) tab inside Học chữ
    await user.click(screen.getByRole('tab', { name: /Tra cứu \(200 chữ\)/i }));
    const searchInput = screen.getByLabelText('Tìm kiếm trong 200 chữ Hán');
    await user.type(searchInput, 'benh');
    expect(screen.getByRole('button', { name: /病/ })).toBeInTheDocument();

    // Filter to Họ Bao (包) -> shows 包, 饱, 跑, 泡, 抱
    await user.clear(searchInput);
    await user.click(screen.getByRole('button', { name: 'Họ Bao (包)' }));
    expect(screen.getByRole('button', { name: /泡/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mặt trời, ban ngày/i })).not.toBeInTheDocument();
  });

  it('exercises Web Audio tone contour synthesis, zh-CN voice priority, onEnd auto-clear, Stop button, and 包 builder hints', async () => {
    const user = userEvent.setup();

    // 1. Web Audio API mock verifying frequency curves for all 5 tones + success chime
    const createdOscillators: Array<{
      type: string;
      frequency: {
        setValueAtTime: ReturnType<typeof vi.fn>;
        linearRampToValueAtTime: ReturnType<typeof vi.fn>;
        exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      };
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];
    const resumeMock = vi.fn(() => Promise.resolve());

    class MockAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 1.0;
      destination = {};
      resume = resumeMock;
      createOscillator() {
        const osc = {
          type: 'sine',
          frequency: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        createdOscillators.push(osc);
        return osc;
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
      }
    }

    resetAudioContextForTests();
    vi.stubGlobal('AudioContext', MockAudioContext);
    try {
      for (const tone of [1, 2, 3, 4, 5] as const) {
        const res = playToneContourSound(tone);
        expect(res.supported).toBe(true);
      }
      await Promise.resolve();
      expect(resumeMock).toHaveBeenCalled();
      expect(createdOscillators.length).toBe(5);
      expect(createdOscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 1.0);
      expect(createdOscillators[2].frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
        205,
        expect.any(Number),
      );
      expect(createdOscillators[2].frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(
        360,
        expect.any(Number),
      );

      playSuccessChime();
      await Promise.resolve();
      expect(createdOscillators.length).toBe(7);
    } finally {
      resetAudioContextForTests();
      vi.unstubAllGlobals();
      stubStandardDatasetFetch();
    }

    // 2. Voice priority: zh-CN MUST beat zh-HK even when zh-HK appears first
    const hkVoice = { lang: 'zh-HK', name: 'Cantonese' } as SpeechSynthesisVoice;
    const cnVoice = { lang: 'zh-CN', name: 'Mandarin' } as SpeechSynthesisVoice;
    expect(selectMandarinVoice([hkVoice, cnVoice])).toBe(cnVoice);

    // 3. Mandarin speech lifecycle: Stop button + onEnd auto-clear + stopSpeech on pillar switch
    const utterances: Array<{
      text: string;
      lang: string;
      voice: unknown;
      onend: (() => void) | null;
      onerror: (() => void) | null;
    }> = [];
    const speakMock = vi.fn((u) => {
      utterances.push(u);
    });
    const cancelMock = vi.fn();

    class LifecycleUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', LifecycleUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => [hkVoice, cnVoice],
      },
    });

    try {
      window.history.replaceState(null, '', '/studio?char=%E6%B8%85');
      render(<App />);
      await screen.findByText(/Trong sạch, rõ ràng/i);

      // Start Mandarin pronunciation -> Stop button appears
      await user.click(screen.getByRole('button', { name: /Nghe phát âm chữ/i }));
      expect(screen.getByRole('button', { name: /Dừng âm thanh/i })).toBeInTheDocument();

      // Trigger onend -> status bar and Stop button auto-clear cleanly
      act(() => {
        utterances[utterances.length - 1]?.onend?.();
      });
      expect(screen.queryByRole('button', { name: /Dừng âm thanh/i })).not.toBeInTheDocument();

      // Start again and switch pillar tab -> stopSpeech() cancels active audio
      await user.click(screen.getByRole('button', { name: /Nghe phát âm chữ/i }));
      const cancelCallsBeforeTab = cancelMock.mock.calls.length;
      await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
      expect(cancelMock.mock.calls.length).toBeGreaterThan(cancelCallsBeforeTab);

      // 4. Component Builder shows authentic hints for 勹 (Bao bọc) & 巳 (Bào thai) -> 包
      const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      await user.click(within(nav).getByRole('button', { name: /Ghép chữ/i }));
      const mainRegion = screen.getByRole('main');
      await user.click(within(mainRegion).getByRole('button', { name: /Họ Bao \(包\)/i }));
      await user.click(within(mainRegion).getByRole('button', { name: /勹\s*Bao bọc/i }));
      await user.click(within(mainRegion).getByRole('button', { name: /巳\s*Bào thai/i }));
      expect(within(mainRegion).getByText(/Bao trên – phải \(⿹\)/i)).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(window, 'speechSynthesis');
    }
  });

  it('supports interactive Component Inspector, 7 Golden Stroke Rules, step grid 1->N, and SM-2 rating', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/studio?char=%E8%AF%B7');
    render(<App />);

    // Layer 1 shows Phồn thể pill on 请 -> 請
    expect(await screen.findByText(/Mời, xin, vui lòng/i)).toBeInTheDocument();
    expect(
      within(screen.getByLabelText('Thông tin cốt lõi Lớp 1')).getByText(/Phồn thể:/i),
    ).toBeInTheDocument();

    // Tab 2: Click component 青 -> Inspector Drawer opens with recursive drill-down
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    await user.click(screen.getByRole('button', { name: /Gợi âm đọc qǐng \(cùng họ 青\)/i }));
    expect(screen.getByRole('region', { name: /Chi tiết bộ kiện 青/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mở thẻ chữ 青/i })).toBeInTheDocument();

    // Guided Step Footer -> jump to Tab 3 (Phonetics) with Sight-to-Sound card
    await user.click(screen.getByRole('button', { name: /Tiếp: Bước 3 · Phát âm & Đoán âm/i }));
    expect(screen.getByText(/Cách nhìn chữ 请 để biết phát âm/i)).toBeInTheDocument();

    // Guided Step Footer -> jump to Tab 4 (Writing) with 7 Golden Rules, component breakdown, and 1->N grid
    await user.click(screen.getByRole('button', { name: /Tiếp: Bước 4 · Tập viết chuẩn nét/i }));
    expect(screen.getByText(/Học viết theo Bộ kiện/i)).toBeInTheDocument();
    expect(screen.getByText(/7 Quy tắc Bút thuận Vàng áp dụng cho 请/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Xem trọn bộ 7 Quy tắc bút thuận vàng/i }));
    expect(screen.getAllByText(/1\. Ngang trước, sổ sau/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/7\. Giữa trước, hai bên sau/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Từng nét 1→10/i }));
    expect(screen.getByRole('region', { name: /Lưới từng bước nét chữ 请/i })).toBeInTheDocument();

    // SM-2 rating updates localStorage with intervalDays & dueAt
    await user.click(screen.getByRole('button', { name: /^Nhớ$/i }));
    const saved = window.localStorage.getItem('hantugoc_srs_progress_v1') ?? '';
    expect(saved).toContain('"intervalDays":1');
    expect(saved).toContain('"lastRating":"good"');

    // Return to 请 (on Day 25 ribbon), toggle mastered off/on, and confirm Tab 4 still displays Vietnamese SM-2 schedule
    await user.click(screen.getByRole('button', { name: /^请\s+qǐng$/i }));
    await user.click(screen.getByRole('button', { name: /Đã nắm vững chữ này/i }));
    await user.click(screen.getByRole('button', { name: /Đánh dấu đã nắm vững/i }));
    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(screen.getByText(/Đang hẹn ôn sau 1 ngày \(Nhớ\)\./i)).toBeInTheDocument();
  });

  it('navigates DAG prerequisites (女, 子 -> 好), renders Usage & Composition Method guides, and disambiguates 月', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/studio?char=%E5%A5%BD');
    render(<App />);
    await screen.findByText(/Tốt đẹp, khỏe, thích/i);

    const usagePanel = screen.getByTestId('usage-guide-panel');
    expect(usagePanel).toHaveTextContent(/Cách dùng chính xác & Ví dụ giao tiếp/i);
    expect(usagePanel).toHaveTextContent(/你好！这道菜真好吃。/);

    // Switch to Tab 2 -> shows Phương pháp ghép đúng & clickable prerequisite chips 女 and 子
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    const methodGuide = screen.getByTestId('composition-method-guide');
    expect(methodGuide).toHaveTextContent(/Phương pháp ghép đúng:/i);
    expect(methodGuide).toHaveTextContent(/Chữ gốc tiên quyết/i);

    // Click prerequisite chip 女 -> navigates directly to 女 card with historical SVG
    await user.click(within(methodGuide).getByRole('button', { name: /女/ }));
    expect(decodeURIComponent(window.location.search)).toBe('?char=女');
    await user.click(screen.getByRole('tab', { name: /1\. Lịch sử & Nghĩa/i }));
    expect(screen.getByTestId('historical-svg-giap_cot')).toBeInTheDocument();
    expect(screen.getByTestId('usage-guide-panel')).toHaveTextContent(/她有一个很可爱的女儿。/);

    // Switch to Ngày 1 ribbon -> open 月 and confirm authentic historical SVG + 3-way 月 disambiguation mnemonic
    await user.selectOptions(screen.getByLabelText('Chuyển nhanh ngày học'), '1');
    await user.click(screen.getByRole('button', { name: /^月\s+yuè$/i }));
    expect(screen.getByTestId('historical-svg-giap_cot')).toBeInTheDocument();
    expect(screen.getByTestId('mnemonic-callout')).toHaveTextContent(/Cảnh giác 3 vai trò của hình 月/i);
  });

  it('preserves Hội ý mini-check, corrupted 月 inspector on 青, variant compose/writing links, and phonetic-mother sight card', async () => {
    const user = userEvent.setup();

    // 1. Hội ý mini-check on 好 must test Hội ý vs Hình thanh (never falsely reject 子 as non-semantic!)
    window.history.replaceState(null, '', '/studio?char=%E5%A5%BD');
    const { unmount } = render(<App />);
    await screen.findByText(/Tốt đẹp, khỏe, thích/i);
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    const miniCheck = screen.getByTestId('composition-mini-check');
    expect(miniCheck).toHaveTextContent(/ghép theo phép nào/i);
    await user.click(within(miniCheck).getByRole('button', { name: /Hội ý · Cả 2 mảnh cùng gợi nghĩa/i }));
    expect(miniCheck).toHaveTextContent(/Chính xác! Cả "女".*và "子".*đều đóng góp Ý NGHĨA/i);

    // 2. Corrupted 月 inside 青: Inspector MUST NOT misidentify as Nguyệt (Trăng), Kangxi #74, or offer Ghép thử mảnh 月
    await user.selectOptions(screen.getByLabelText('Chuyển nhanh ngày học'), '25');
    await user.click(screen.getByRole('button', { name: /^青\s+qīng$/i }));
    await user.click(screen.getByRole('button', { name: /Biến dạng Lệ biến/i }));
    const corruptedDrawer = screen.getByRole('region', { name: /Chi tiết bộ kiện 月/i });
    expect(corruptedDrawer).toHaveTextContent(/Dạng Lệ biến trông giống "月"/i);
    expect(corruptedDrawer).not.toHaveTextContent(/Bộ thủ Khang Hy #74/i);
    expect(within(corruptedDrawer).queryByRole('button', { name: /Ghép thử/i })).not.toBeInTheDocument();
    expect(within(corruptedDrawer).queryByRole('button', { name: /Mở thẻ chữ 月/i })).not.toBeInTheDocument();

    // Tab 3 on 青 highlights its role as Chữ mẹ dẫn âm
    await user.click(screen.getByRole('tab', { name: /3\. Phát âm/i }));
    expect(screen.getByText(/Chữ mẹ dẫn âm \(Thanh phù gốc\)/i)).toBeInTheDocument();

    // Tab 4 on 青 maps 龶 -> "Tập trước chữ 生", and does NOT show "Tập trước chữ 月" for corrupted 月
    await user.click(screen.getByRole('tab', { name: /4\. Tập viết/i }));
    expect(screen.getByRole('button', { name: /Tập trước chữ 生/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tập trước chữ 月/i })).not.toBeInTheDocument();

    // 7 Golden Rules uses accurate IDS 包 ⿹勹巳 (not ⿸)
    await user.click(screen.getByRole('button', { name: /Xem trọn bộ 7 Quy tắc bút thuận vàng/i }));
    expect(screen.getByText(/包 ⿹勹巳/)).toBeInTheDocument();

    // 3. Real Moon 月 in 明 must NOT include corrupted 青 in matchingChars
    await user.selectOptions(screen.getByLabelText('Chuyển nhanh ngày học'), '6');
    await user.click(screen.getByRole('button', { name: /^明\s+míng$/i }));
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    await user.click(screen.getByRole('button', { name: /Mặt trăng \/ nguồn sáng ban đêm/i }));
    const moonDrawer = screen.getByRole('region', { name: /Chi tiết bộ kiện 月/i });
    expect(within(moonDrawer).queryByRole('button', { name: /qīng/i })).not.toBeInTheDocument();

    // 4. Variant compose link on 水 (Day 1) -> resolves to variant 氵 and opens /composer?piece=氵
    await user.selectOptions(screen.getByLabelText('Chuyển nhanh ngày học'), '1');
    await user.click(screen.getByRole('button', { name: /^水\s+shuǐ$/i }));
    await user.click(screen.getByRole('button', { name: /Tượng hình · Hình vẽ gốc/i }));
    const shuiDrawer = screen.getByRole('region', { name: /Chi tiết bộ kiện 水/i });
    await user.click(within(shuiDrawer).getByRole('button', { name: /Ghép thử dạng 氵/i }));
    expect(window.location.pathname).toBe('/composer');
    expect(decodeURIComponent(window.location.search)).toBe('?piece=氵');
    expect(screen.getByText(/Ghép thành công!/i)).toBeInTheDocument();

    // 5. Direct URL /composer?piece=水 resolves variant 氵 -> matches a 氵 compound
    unmount();
    window.history.replaceState(null, '', '/composer?piece=%E6%B0%B4');
    const { unmount: unmount2 } = render(<App />);
    expect(await screen.findByText(/Ghép thành công!/i)).toBeInTheDocument();

    // 6. Non-composable singleton component 三 hides dead-end Ghép thử button
    unmount2();
    window.history.replaceState(null, '', '/studio?char=%E4%B8%89');
    render(<App />);
    await screen.findByText(/Số ba/i);
    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    await user.click(screen.getByRole('button', { name: /Ba vạch ngang chồng tầng biểu thị số 3/i }));
    const sanDrawer = screen.getByRole('region', { name: /Chi tiết bộ kiện 三/i });
    expect(within(sanDrawer).queryByRole('button', { name: /Ghép thử/i })).not.toBeInTheDocument();
  });

  it('supports rich 120-component search (diacritic-free, Kangxi #, 阝 disambiguation), category filters, pagination, and Studio links', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/components');
    render(<App />);

    const totalComponentsCount = componentsData.components.length;
    expect(
      await screen.findByRole('heading', {
        name: new RegExp(`Kho ${totalComponentsCount} Bộ Kiện Cốt Lõi`, 'i'),
      }),
    ).toBeInTheDocument();

    // Progressive load starts at 12 cards with Show More + Show All controls
    expect(screen.getByRole('button', { name: /Xem thêm 12 bộ kiện/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`Hiện tất cả \\(${totalComponentsCount}\\)`, 'i'),
      }),
    ).toBeInTheDocument();

    // Category filter: Động vật shows 马, 鱼, 隹
    await user.click(screen.getByRole('button', { name: /Động vật \(\d+\)/i }));
    expect(screen.getByText(/Mã \(Con ngựa/i)).toBeInTheDocument();
    expect(screen.getByText(/Ngư \(Con cá\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Truy \(Chim đuôi ngắn\)/i)).toBeInTheDocument();

    // Reset filters, then test Vietnamese diacritic-insensitive search ("lua" -> 火 Hỏa + variant 灬)
    await user.click(screen.getByRole('button', { name: /Đặt lại bộ lọc/i }));
    const searchInput = screen.getByLabelText(/Tìm kiếm bộ kiện cốt lõi/i);
    await user.type(searchInput, 'lua');
    expect(screen.getByText(/Hỏa \(Lửa/i)).toBeInTheDocument();
    expect(screen.getByText('灬')).toBeInTheDocument();

    // Search by Kangxi radical number "#85" -> finds 氵 Thủy; plain "9" matches ONLY #9 人
    await user.clear(searchInput);
    await user.type(searchInput, '#85');
    expect(screen.getByText(/Thủy \(Ba chấm nước\)/i)).toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, '9');
    expect(screen.getByText(/Nhân \(Người\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Lực \(Sức lực/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ngưu \(Con trâu/i)).not.toBeInTheDocument();

    // Role search "goi am" finds phonetic components
    await user.clear(searchInput);
    await user.type(searchInput, 'goi am');
    expect(screen.getByText(/Sinh \(Cỏ cây nảy mầm\)/i)).toBeInTheDocument();

    // Search "阝" -> disambiguates BOTH 阜 (left) and 邑 (right)
    await user.clear(searchInput);
    await user.type(searchInput, '阝');
    expect(screen.getByText(/Phụ \(阝 bên trái/i)).toBeInTheDocument();
    expect(screen.getByText(/Ấp \(阝 bên phải/i)).toBeInTheDocument();

    // Empty state for unmatched query + reset recovery
    await user.clear(searchInput);
    await user.type(searchInput, 'khongtontai999');
    expect(screen.getByText(/Không tìm thấy bộ kiện nào khớp với từ khóa/i)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`Xem lại toàn bộ ${totalComponentsCount} bộ kiện`, 'i'),
      }),
    );
    expect(screen.getByText(/Nhật \(Mặt trời\)/i)).toBeInTheDocument();

    // Contextual category counts update under role filter & combined empty state uses natural Vietnamese copy
    const nonRadicalCount = componentsData.components.filter((c) => !c.is_kangxi_radical).length;
    const nonRadicalNatureCount = componentsData.components.filter(
      (c) => !c.is_kangxi_radical && c.category === 'nature',
    ).length;
    const nonRadicalPhoneticCount = componentsData.components.filter(
      (c) => !c.is_kangxi_radical && c.category === 'phonetic_series',
    ).length;

    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`Không phải Bộ thủ Khang Hy \\(${nonRadicalCount}\\)`, 'i'),
      }),
    );
    expect(
      screen.getByRole('button', {
        name: new RegExp(`Thiên nhiên \\(${nonRadicalNatureCount}\\)`, 'i'),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`Thanh phù \\(${nonRadicalPhoneticCount}\\)`, 'i'),
      }),
    ).toBeInTheDocument();
    if (nonRadicalNatureCount === 0) {
      await user.click(screen.getByRole('button', { name: /Thiên nhiên \(0\)/i }));
      expect(
        screen.getByText(/Không có bộ kiện nào khớp với tổ hợp bộ lọc đang chọn\./i),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole('button', {
          name: new RegExp(`Xem lại toàn bộ ${totalComponentsCount} bộ kiện`, 'i'),
        }),
      );
    } else {
      await user.click(screen.getByRole('button', { name: /Đặt lại bộ lọc/i }));
    }

    // Open Studio directly from example char 清 (no Vietnamese audio button on component card)
    expect(screen.queryByRole('button', { name: /Nghe mô tả bộ kiện/i })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: '清' })[0]);
    expect(window.location.pathname).toBe('/studio');
    expect(decodeURIComponent(window.location.search)).toBe('?char=清');
  });

  it('sanitizes text helpers, blocks English fallback voices, and plays Mandarin neural MP3 clips cleanly', () => {
    // 1. sanitizeVietnameseSpeechText removes CJK, IDS, Pinyin tone marks, and symbols
    const dirty = 'Chữ 清 (qīng) · ⿰氵青 (先横后竖) ◆ Nghĩa phù 水 → Thanh phù 青';
    const clean = sanitizeVietnameseSpeechText(dirty);
    expect(clean).not.toMatch(/[\u4E00-\u9FFF\u2FF0-\u2FFF◆]/);
    expect(clean).not.toContain('qīng');
    expect(clean).toContain('ghép trái phải');
    expect(clean).toContain('thành');

    // 2. When OS only has en-US (Microsoft David), refuse to speak Mandarin in English!
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    const enVoice = { lang: 'en-US', name: 'Microsoft David Desktop' } as SpeechSynthesisVoice;
    class StrictMockUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', StrictMockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => [enVoice],
      },
    });
    try {
      const zhRes = speakMandarin('清', 1.0);
      expect(zhRes.supported).toBe(false);
      expect(speakMock).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(window, 'speechSynthesis');
    }

    // 3. Tier 1 Mandarin MP3 playback via audioManifest + stopSpeech() pause cleanup
    const createdAudios: Array<{
      src: string;
      playbackRate: number;
      currentTime: number;
      play: ReturnType<typeof vi.fn>;
      pause: ReturnType<typeof vi.fn>;
    }> = [];
    class MockAudio {
      src: string;
      playbackRate = 1;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn(() => Promise.resolve());
      pause = vi.fn();
      constructor(src: string) {
        this.src = src;
        createdAudios.push(this);
      }
    }
    vi.stubGlobal('Audio', MockAudio);
    try {
      setAudioManifest({
        schema_version: '1.0.0',
        voices: { zh: 'zh-CN-XiaoxiaoNeural' },
        vi: {},
        zh: { '清': '/audio/zh/zh_test.mp3' },
      });

      const zhMp3 = speakMandarin('清', 0.65);
      expect(zhMp3.supported).toBe(true);
      expect(createdAudios[0].src).toBe('/audio/zh/zh_test.mp3');
      expect(createdAudios[0].playbackRate).toBe(0.65);
      expect(createdAudios[0].play).toHaveBeenCalledTimes(1);

      stopSpeech();
      expect(createdAudios[0].pause).toHaveBeenCalled();
    } finally {
      resetAudioContextForTests();
      vi.unstubAllGlobals();
      stubStandardDatasetFetch();
    }
  });

  it('guards strict day params, syncs week & composer filters, renders traditional era glyphs, and color-codes new chars', async () => {
    // 1. Strict parseDayParam rejects trailing garbage like ?day=15abc
    expect(parseDayParam('?day=15abc')).toBeNull();
    expect(parseDayParam('?day=0')).toBeNull();
    expect(parseDayParam('?day=31')).toBeNull();
    expect(parseDayParam('?day=16')).toBe(16);

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/Học chữ theo lộ trình 30 ngày/i);

    // 2. HomeView week filter stays synchronized inside collapsible day drawer when clicking Prev Day (Day 8 -> Day 7)
    await user.click(screen.getByRole('button', { name: /Ngày 1\/30/i }));
    const weekFilterGroup = screen.getByRole('group', { name: /Lọc theo tuần/i });
    await user.click(within(weekFilterGroup).getByRole('button', { name: /Tuần 2/i }));
    expect(screen.getByTestId('day-panel-8')).toBeInTheDocument();

    const day8Panel = screen.getByTestId('day-panel-8');
    await user.click(within(day8Panel).getByRole('button', { name: /^Ngày 7$/i }));
    expect(screen.getByTestId('day-panel-7')).toBeInTheDocument();
    const dayGrid = screen.getByRole('group', { name: /Danh sách 30 ngày học chữ/i });
    expect(within(dayGrid).getByRole('button', { name: /^Ngày 7:/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // 3. Open newly authored simplified char 谢 (traditional 謝):
    //    - Authentic historical script renderer never fakes modern font for Kim văn (shows authentic asset or honest empty-state)
    //    - InteractiveHanziSvg color-codes strokes (non-negative data-component-index)
    window.history.pushState(null, '', '/studio?char=' + encodeURIComponent('谢'));
    fireEvent(window, new PopStateEvent('popstate'));
    await screen.findByText(/Cảm ơn \(谢谢\)/i);

    expect(
      screen.queryByTestId('historical-svg-kim_van') ??
        screen.queryByTestId('historical-empty-kim_van') ??
        screen.queryByTestId('historical-empty-compact-kim_van'),
    ).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /2\. Ghép chữ/i }));
    const svg = await screen.findByRole('img', { name: /Sơ đồ nét chữ 谢 theo từng bộ kiện/i });
    const compIndices = Array.from(svg.querySelectorAll('path')).map((p) =>
      p.getAttribute('data-component-index'),
    );
    expect(compIndices).toEqual(['0', '0', '1', '1']);

    // 4. ComponentBuilderView updates selected workbench pieces when switching family filters
    const nav = screen.getByRole('navigation', { name: /Điều hướng chính/i });
    await user.click(within(nav).getByRole('button', { name: 'Ghép chữ' }));
    const familyGroup = await screen.findByRole('group', { name: /Lọc họ công thức ghép/i });
    await user.click(within(familyGroup).getByRole('button', { name: /Họ Thanh \(青\)/i }));
    expect(screen.getByText(/Ghép thành công!/i)).toBeInTheDocument();
    await user.click(within(familyGroup).getByRole('button', { name: /Họ 马 · 巴/i }));
    expect(screen.getByText(/Ghép thành công!/i)).toBeInTheDocument();
    expect(screen.getByText(/Trái–Phải \(⿰\): 女 \(phụ nữ\) \+ 马/i)).toBeInTheDocument();
  });

  it('supports /boost Sentence Formula Builder, QuickCharWriterCard char-switch reset, and Anti-Misunderstanding Drills & Scenarios', async () => {
    // 1. Routing supports /boost cleanly
    expect(parseAppLocation('/boost').route).toBe('boost');
    expect(buildAppUrl('boost')).toBe('/boost');

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // Navigate via Navbar "Ghép câu" tab -> URL /boost
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /^Ghép câu$/i }));
    expect(window.location.pathname).toBe('/boost');
    expect(
      await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/16 khung câu · 30 bài ghép · 16 tình huống/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Kho Chữ Mở Rộng/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Tổng Lộ Trình/i })).not.toBeInTheDocument();

    // Sub-tab 1: Xưởng Ghép Câu — Mẫu 1 (Câu khẳng định cơ bản), Vietnamese guide, contrast table & 3-form examples
    expect(screen.getByTestId('formula-usage-guide')).toBeInTheDocument();
    expect(screen.getByTestId('formula-transform-examples')).toBeInTheDocument();
    expect(screen.getByTestId('formula-compare-table')).toBeInTheDocument();
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我喝热茶。');
    await user.click(screen.getByRole('button', { name: /很开心。/ }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我很开心。');
    expect(screen.getByTestId('formula-selected-notes')).toHaveTextContent(/không dùng 是/i);

    // Switch to Mẫu 2 (Trật tự câu thường ngày) -> verify default SVO & optional Intent toggle
    await user.click(screen.getByRole('button', { name: /Mẫu 2 · Trật tự câu/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我今天想在附近吃牛肉面');
    await user.click(screen.getByRole('button', { name: /喝热茶/ }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我今天想在附近喝热茶');
    await user.click(screen.getByRole('button', { name: /Bỏ qua \(kể thẳng\)/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我今天在附近喝热茶');

    // Switch to Mẫu 11 (Gọi món) -> verify classifier-matched default & clean Pinyin punctuation spacing
    await user.click(screen.getByRole('button', { name: /Mẫu 11 · Giao tiếp quán ăn/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('你好，请给我一碗牛肉面，不要辣。');
    expect(screen.getByTestId('live-sentence-output')).toHaveTextContent('niúròumiàn, búyào là.');

    // Filter by Phủ định & Hỏi -> pick Mẫu 3 -> click 别 (auto-selects 你) -> verify anti-misunderstanding warning
    const catFilter = screen.getByRole('group', { name: /Lọc nhóm mẫu câu/i });
    const formulaGroup = screen.getByRole('group', { name: /Chọn khung ghép câu/i });
    await user.click(within(catFilter).getByRole('button', { name: /Phủ định & Hỏi/i }));
    await user.click(within(formulaGroup).getByRole('button', { name: /Mẫu 3 · Câu phủ định/i }));
    await user.click(screen.getByRole('button', { name: /^别\s/ }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('你别喝咖啡');
    expect(screen.getByTestId('formula-selected-notes')).toHaveTextContent(/khuyên ngăn/i);
    expect(screen.getByText(/Tránh ghép ngược dễ hiểu sai/i)).toBeInTheDocument();
    expect(screen.getAllByText(/我还没吃早饭/i).length).toBeGreaterThanOrEqual(1);

    // Filter by Thì & Thời gian -> check Mẫu 7 (正在), Mẫu 8 (了/过), Mẫu 9 (tương lai)
    await user.click(within(catFilter).getByRole('button', { name: /Thì & Thời gian/i }));
    await user.click(within(formulaGroup).getByRole('button', { name: /Mẫu 7 · Hiện tại/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我正在吃饭呢。');
    await user.click(within(formulaGroup).getByRole('button', { name: /Mẫu 8 · Quá khứ/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我昨天买好票了。');
    await user.click(screen.getByRole('button', { name: /上个月/ }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我上个月买好票了。');
    await user.click(screen.getByRole('button', { name: /Bỏ mốc thời gian/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我买好票了。');
    await user.click(screen.getByRole('button', { name: /上个月/ }));
    await user.click(screen.getByRole('button', { name: /没去过上海。/ }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('我没去过上海。');
    await user.click(within(formulaGroup).getByRole('button', { name: /Mẫu 9 · Tương lai/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent('明天我想去北京旅游。');
    await user.click(within(catFilter).getByRole('button', { name: /Tất cả/i }));

    // Open Quick Sentence Writing Pad ("Tập viết câu này") -> HanziWriter initializes & resets status on char switch
    await user.click(within(formulaGroup).getByRole('button', { name: /Mẫu 3 · Câu phủ định/i }));
    await user.click(screen.getByRole('button', { name: /Tập viết câu này/i }));
    const quickWriter = screen.getByTestId('quick-char-writer');
    expect(quickWriter).toBeInTheDocument();
    await user.click(within(quickWriter).getByRole('button', { name: /Tô theo/i }));
    expect(within(quickWriter).getByText(/Tô theo đường nét mờ/i)).toBeInTheDocument();
    await user.click(within(quickWriter).getByRole('button', { name: '别' }));
    expect(within(quickWriter).getByText(/Bấm "Xem nét" để xem thứ tự bút thuận/i)).toBeInTheDocument();

    // Switching sub-tabs automatically closes QuickCharWriterCard
    await user.click(screen.getByRole('tab', { name: /2\. Luyện Ghép Câu/i }));
    expect(screen.queryByTestId('quick-char-writer')).not.toBeInTheDocument();

    const drillCard = screen.getByTestId('scramble-drill-card');
    // Wrong order first: 吃饭 -> 我
    await user.click(within(drillCard).getByRole('button', { name: '吃饭' }));
    await user.click(within(drillCard).getByRole('button', { name: '我' }));
    await user.click(within(drillCard).getByRole('button', { name: /Kiểm tra câu/i }));
    expect(within(drillCard).getByText(/Chưa đúng trật tự/i)).toBeInTheDocument();

    // Reset and assemble correct order: 我 -> 今天 -> 在饭馆 -> 吃饭
    await user.click(within(drillCard).getByRole('button', { name: /Ghép lại/i }));
    await user.click(within(drillCard).getByRole('button', { name: '我' }));
    await user.click(within(drillCard).getByRole('button', { name: '今天' }));
    await user.click(within(drillCard).getByRole('button', { name: '在饭馆' }));
    await user.click(within(drillCard).getByRole('button', { name: '吃饭' }));
    await user.click(within(drillCard).getByRole('button', { name: /Kiểm tra câu/i }));
    expect(within(drillCard).getByText(/Chính xác! Câu tự nhiên/i)).toBeInTheDocument();
    expect(within(drillCard).getByText(/Đã ghép đúng: 1\/30 câu/i)).toBeInTheDocument();

    // Jump straight to Drill 9 (把) and step back to Drill 8 via Câu trước
    await user.click(within(drillCard).getByRole('button', { name: /Câu 9:/i }));
    expect(within(drillCard).getByText(/Xử lý vật với 把/i)).toBeInTheDocument();
    await user.click(within(drillCard).getByRole('button', { name: /Câu trước/i }));
    expect(within(drillCard).getByText(/Nối hành động 先\.\.\.再\.\.\./i)).toBeInTheDocument();

    // Sub-tab 3: Tình Huống & 5 Quy Tắc — verify 5 Golden Rules + scenario filter Thanh toán
    await user.click(screen.getByRole('tab', { name: /3\. Tình Huống & 5 Quy Tắc/i }));
    expect(
      screen.getByRole('heading', { name: /5 Quy Tắc Ghép Câu Vàng Cho Người Việt/i }),
    ).toBeInTheDocument();
    const scenarioFilter = screen.getByRole('group', { name: /Lọc tình huống đời sống/i });
    await user.click(within(scenarioFilter).getByRole('button', { name: /^Thanh toán$/i }));
    expect(screen.getByText(/请问我扫你，还是你扫我？/)).toBeInTheDocument();
  });

  it('supports Học chữ Lộ trình 2.500 (pace calculator, 4-stage jumps, 10 topics) & Toàn bộ (2.500) vocab tools', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // Search Wave 2 char 折 inside Học chữ -> Tra cứu -> Toàn bộ (2.500), toggle mastered & open QuickWriter
    await user.click(screen.getByRole('tab', { name: /Tra cứu/i }));
    await user.click(screen.getByRole('button', { name: /Toàn bộ \(2\.500\)/i }));
    const allSearch = screen.getByLabelText(/Tìm kiếm trong toàn bộ 2\.500 chữ Hán/i);
    await user.type(allSearch, 'giam gia');
    expect(await screen.findByText(/Giảm giá \(chiết khấu\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nghe chữ 折/i })).toBeInTheDocument();

    const zheCard = screen.getByRole('button', { name: /Nghe chữ 折/i }).closest('article');
    expect(zheCard).not.toBeNull();
    await user.click(within(zheCard as HTMLElement).getByRole('button', { name: /^Đánh dấu$/i }));
    expect(screen.getByText('Đã thuộc 0/200')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tập viết chữ 折/i }));
    expect(screen.getByRole('region', { name: /Luyện viết nhanh chữ 折/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Đóng bảng tập viết nhanh/i }));

    // Switch to Lộ trình tab inside Học chữ -> verify pace calculator + all 4 live stages + direct jump
    await user.click(screen.getByRole('tab', { name: /Lộ trình/i }));
    const roadmapPanel = screen.getByTestId('fluency-roadmap-panel');
    expect(roadmapPanel).toHaveTextContent(/Tổng Lộ Trình Thành Thạo Giao Tiếp Đời Sống/i);
    expect(roadmapPanel).toHaveTextContent(/Chặng 3 · Đã mở khóa 100%/i);
    expect(roadmapPanel).toHaveTextContent(/Chặng 4 · Đã mở khóa 100%/i);
    // Default fast pace (15 chars/day), 1 mastered -> 599 remaining -> 40 days
    expect(roadmapPanel).toHaveTextContent(/~40 ngày/i);
    // Switch to intensive (25 chars/day) -> ceil(599/25) = 24 days
    await user.click(within(roadmapPanel).getByRole('button', { name: /Tăng tốc thực chiến/i }));
    expect(roadmapPanel).toHaveTextContent(/~24 ngày/i);

    // Jump directly from Lộ trình Chặng 3 button into Chặng 3 in Học chữ
    await user.click(within(roadmapPanel).getByRole('button', { name: /Học Chặng 3/i }));
    expect(await screen.findByTestId('stage-panel-3')).toBeInTheDocument();
  });

  it('supports 4-stage Học chữ buttons, collapsible topic drawers, Wave 3-4 Studio, and upgraded /boost 12 formulas & 16 scenarios', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // Switch across all 4 stages in Học chữ via the 4 Stage buttons
    const stageTabs = screen.getByRole('tablist', { name: /4 chặng lộ trình học chữ/i });
    await user.click(within(stageTabs).getByRole('tab', { name: /Chặng 2 · \+400/i }));
    expect(screen.getByTestId('stage-panel-2')).toBeInTheDocument();
    // Topic dropdown is collapsed by default, opens on click, and closes on selection
    expect(screen.queryByRole('group', { name: /Danh sách chủ đề Chặng 2/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Chặng 2 · Chủ đề 1\/10/i }));
    const w2Topics = screen.getByRole('group', { name: /Danh sách chủ đề Chặng 2/i });
    await user.click(within(w2Topics).getByRole('button', { name: /2\. Ăn Uống/i }));
    expect(screen.queryByRole('group', { name: /Danh sách chủ đề Chặng 2/i })).not.toBeInTheDocument();

    // Switch to Chặng 3 (+600) -> loads Wave 3 chunks and opens a Wave 3 character inside Studio
    const firstW3 = wave3Chunk01Data.entries[0];
    const firstW4 = wave4Chunk01Data.entries[0];
    await user.click(within(stageTabs).getByRole('tab', { name: /Chặng 3 · \+600/i }));
    expect(await screen.findByTestId('stage-panel-3')).toBeInTheDocument();
    const openWave3StudioBtn = await screen.findByRole('button', {
      name: new RegExp(`Xem thẻ chữ ${firstW3.char}`),
    });
    await user.click(openWave3StudioBtn);
    expect(await screen.findByTestId(`expansion-studio-${firstW3.char}`)).toBeInTheDocument();
    expect(screen.getByTestId(`expansion-studio-${firstW3.char}`)).toHaveTextContent(/Chặng 3/i);
    expect(screen.getByTestId(`expansion-studio-${firstW3.char}`)).toHaveTextContent(
      firstW3.han_viet,
    );

    // Upgraded /boost: verify Wave 3-4 Mẫu 13 & Mẫu 14 (不但…而且…), and Scenario 11 (Ngân hàng)
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /^Ghép câu$/i }));
    await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i });
    const catFilter = screen.getByRole('group', { name: /Lọc nhóm mẫu câu/i });
    await user.click(within(catFilter).getByRole('button', { name: /Nâng cao/i }));
    await user.click(screen.getByRole('button', { name: /Mẫu 14 · Câu tăng tiến/i }));
    expect(screen.getByTestId('built-sentence-zh')).toHaveTextContent(
      /我们的同事不但工作认真，而且乐于助人。/,
    );

    await user.click(screen.getByRole('tab', { name: /3\. Tình Huống & 5 Quy Tắc/i }));
    const scenarioFilter = screen.getByRole('group', { name: /Lọc tình huống đời sống/i });
    await user.click(within(scenarioFilter).getByRole('button', { name: /^Ngân hàng$/i }));
    expect(screen.getByText(/你好，我拿护照可以办理借记卡吗？/)).toBeInTheDocument();

    // Upgraded Phonetics Lab: switch tone quiz scope to Mở rộng (Chặng 2–4)
    await user.click(within(nav).getByRole('button', { name: /^Phát âm$/i }));
    await user.click(screen.getByRole('button', { name: /Mở rộng \(Chặng 2–4\)/i }));
    expect(screen.getByText(/Nhận diện thanh điệu \(1\//i)).toBeInTheDocument();

    // Direct SPA deep-link to a Wave 4 character (/studio?char=...) auto-loads Wave 4 chunks
    window.history.pushState(null, '', '/studio?char=' + encodeURIComponent(firstW4.char));
    fireEvent(window, new PopStateEvent('popstate'));
    expect(await screen.findByTestId(`expansion-studio-${firstW4.char}`)).toBeInTheDocument();
    expect(screen.getByTestId(`expansion-studio-${firstW4.char}`)).toHaveTextContent(/Chặng 4/i);
  });

  it('recovers cleanly from Wave 3-4 chunk fetch errors, resets stale Browse filters, and syncs /boost Sub-tab 4 topic jumps', async () => {
    const user = userEvent.setup();
    const firstW3 = wave3Chunk01Data.entries[0];
    const firstW4 = wave4Chunk01Data.entries[0];

    // 1. Regression test for Wave 3/4 fetch failure + inline retry in Học chữ & Studio deep-link
    let failExpansionWaves = true;
    const baseFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (failExpansionWaves && (url.includes('wave3_chunk_') || url.includes('wave4_chunk_'))) {
          return new Response('Offline', { status: 503 });
        }
        return baseFetch(input);
      }),
    );

    try {
      render(<App />);
      await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

      // Switch to Chặng 3 while Wave 3 chunks fail -> must surface retry alert, NOT blank empty box
      const stageTabs = screen.getByRole('tablist', { name: /4 chặng lộ trình học chữ/i });
      await user.click(within(stageTabs).getByRole('tab', { name: /Chặng 3 · \+600/i }));
      expect(await screen.findByText(/Không thể tải kho chữ Chặng 3/i)).toBeInTheDocument();

      // Re-enable network and click Retry -> Chặng 3 loads cleanly
      failExpansionWaves = false;
      await user.click(screen.getByRole('button', { name: /Thử tải lại Chặng 3/i }));
      expect(
        await screen.findByRole('button', { name: new RegExp(`Xem thẻ chữ ${firstW3.char}`) }),
      ).toBeInTheDocument();

      // Now fail Wave 4 and deep-link directly to /studio?char=... -> must show pending/error card, NEVER flash 日
      failExpansionWaves = true;
      window.history.pushState(null, '', '/studio?char=' + encodeURIComponent(firstW4.char));
      fireEvent(window, new PopStateEvent('popstate'));
      expect(await screen.findByTestId(`expansion-studio-pending-${firstW4.char}`)).toBeInTheDocument();
      expect(
        screen.getByText(new RegExp(`Không thể tải Thẻ chữ ${firstW4.char} \\(Chặng 4\\)`)),
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /Ngày 1/i })).not.toBeInTheDocument();

      // Retry Wave 4 directly inside Studio -> loads full expansion Studio
      failExpansionWaves = false;
      await user.click(screen.getByRole('button', { name: /Thử tải lại Chặng 4/i }));
      expect(await screen.findByTestId(`expansion-studio-${firstW4.char}`)).toBeInTheDocument();

      // 2. Regression test for stale core-only filter when switching Tra cứu -> Toàn bộ (2.500)
      const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      await user.click(within(nav).getByRole('button', { name: /^Học chữ$/i }));
      await user.click(screen.getByRole('tab', { name: /Tra cứu \(200 chữ\)/i }));
      await user.click(screen.getByRole('button', { name: /Họ Thanh \(青\)/i }));
      await user.click(screen.getByRole('button', { name: /Toàn bộ \(2\.500\)/i }));
      const allSearch = screen.getByLabelText(/Tìm kiếm trong toàn bộ 2\.500 chữ Hán/i);
      await user.type(allSearch, '日');
      expect(screen.getByText(/Mặt trời, ban ngày/i)).toBeInTheDocument();

      // 3. Regression test: jumping from Lộ trình -> Chủ đề 2 opens Chặng 2 Topic 2 inside Học chữ after viewing Chặng 3
      await user.click(within(nav).getByRole('button', { name: /^Học chữ$/i }));
      await user.click(screen.getByRole('tab', { name: /Lộ trình/i }));
      await user.click(screen.getByRole('button', { name: /Chủ đề 2/i }));
      expect(screen.getByTestId('stage-panel-2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Chặng 2 · Chủ đề 2\/10/i })).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
      stubStandardDatasetFetch();
    }
  });

  it('covers /boost Mandarin audio manifest entries, reuses a single Audio element for sequences, guards double-failure callbacks, and auto-clears /boost status banner', async () => {
    const zhAudio = exportedAudioManifest.zh as Record<string, string>;
    expect(Object.keys(exportedAudioManifest.vi)).toHaveLength(0);

    // Every Boost char + example sentence must exist in exported audio_manifest.json
    const allBoostEntries = [
      ...boostChunk01Data.entries,
      ...boostChunk02Data.entries,
      ...boostChunk03Data.entries,
    ];
    expect(allBoostEntries).toHaveLength(400);
    for (const entry of allBoostEntries) {
      expect(zhAudio[entry.char]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
      expect(zhAudio[entry.example.zh]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
    }

    // All survival scenarios, scramble drills, formulas (Wave 1-2 + Wave 3-4 expansion_practice) must exist in audio_manifest
    for (const bundle of [sentenceBuilderData, expansionPracticeData]) {
      for (const sc of bundle.scenarios) {
        for (const ph of sc.phrases) {
          expect(zhAudio[ph.zh]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
        }
      }
      for (const drill of bundle.scramble_drills) {
        expect(zhAudio[drill.target_zh]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
      }
      for (const formula of bundle.formulas) {
        const defSentence = formula.slots.map((s) => s.options[0].zh).join('');
        expect(zhAudio[defSentence]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
        for (const slot of formula.slots) {
          for (const opt of slot.options) {
            expect(zhAudio[opt.zh]).toMatch(/^\/audio\/zh\/zh_[0-9a-f]{10}\.mp3$/);
          }
        }
      }
    }

    // Verify speakMandarinSequence plays exact match first, reuses ONE Audio instance for iOS autoplay safety,
    // preserves defaultPlaybackRate/playbackRate, and guards double-firing on error + rejected play()
    const createdAudios: Array<{
      src: string;
      defaultPlaybackRate: number;
      playbackRate: number;
      onended: (() => void) | null;
      onerror: (() => void) | null;
      play: ReturnType<typeof vi.fn>;
      pause: ReturnType<typeof vi.fn>;
      currentTime: number;
    }> = [];
    let rejectNextPlay = false;

    class MockAudio {
      src: string;
      defaultPlaybackRate = 1;
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      currentTime = 0;
      play = vi.fn(() => {
        if (rejectNextPlay) {
          rejectNextPlay = false;
          return Promise.reject(new Error('decode error'));
        }
        return Promise.resolve();
      });
      pause = vi.fn();
      constructor(src: string) {
        this.src = src;
        createdAudios.push(this);
      }
    }
    vi.stubGlobal('Audio', MockAudio);

    try {
      setAudioManifest({
        schema_version: '2.0.0',
        voices: { vi: '', zh: 'google-tts-zh-CN' },
        vi: {},
        zh: {
          '我今天想在附近吃牛肉面': '/audio/zh/full.mp3',
          '他': '/audio/zh/ta.mp3',
          '今天': '/audio/zh/jintian.mp3',
          '喝热茶': '/audio/zh/herecha.mp3',
        },
      });

      // 1) Exact match plays single full MP3
      const exactRes = speakMandarinSequence('我今天想在附近吃牛肉面', ['我', '今天'], 1.0);
      expect(exactRes.supported).toBe(true);
      expect(createdAudios).toHaveLength(1);
      expect(createdAudios[0].src).toBe('/audio/zh/full.mp3');

      // 2) Custom combo reuses ONE HTMLAudioElement across all 3 segments & preserves 0.7x rate
      const onEnd = vi.fn();
      const seqRes = speakMandarinSequence('他今天喝热茶', ['他', '今天', '喝热茶'], 0.7, onEnd);
      expect(seqRes.supported).toBe(true);
      expect(createdAudios).toHaveLength(2);
      const reusedAudio = createdAudios[1];
      expect(reusedAudio.src).toBe('/audio/zh/ta.mp3');
      expect(reusedAudio.defaultPlaybackRate).toBe(0.7);
      expect(reusedAudio.playbackRate).toBe(0.7);
      expect(reusedAudio.play).toHaveBeenCalledTimes(1);

      reusedAudio.onended?.();
      expect(createdAudios).toHaveLength(2); // still the exact same Audio element!
      expect(reusedAudio.src).toBe('/audio/zh/jintian.mp3');
      expect(reusedAudio.defaultPlaybackRate).toBe(0.7);
      expect(reusedAudio.playbackRate).toBe(0.7);
      expect(reusedAudio.play).toHaveBeenCalledTimes(2);

      reusedAudio.onended?.();
      expect(createdAudios).toHaveLength(2);
      expect(reusedAudio.src).toBe('/audio/zh/herecha.mp3');
      expect(reusedAudio.play).toHaveBeenCalledTimes(3);

      reusedAudio.onended?.();
      expect(onEnd).toHaveBeenCalledTimes(1);

      // 3) Both onerror AND rejected play() promise fire -> onEnd must still fire ONLY ONCE
      const onEndSingleFail = vi.fn();
      rejectNextPlay = true;
      speakMandarin('我今天想在附近吃牛肉面', 1.0, onEndSingleFail);
      const failSingleAudio = createdAudios[createdAudios.length - 1];
      failSingleAudio.onerror?.();
      await Promise.resolve();
      expect(onEndSingleFail).toHaveBeenCalledTimes(1);

      const onEndSeqFail = vi.fn();
      rejectNextPlay = true;
      speakMandarinSequence('他今天喝热茶', ['他', '今天', '喝热茶'], 1.0, onEndSeqFail);
      const failSeqAudio = createdAudios[createdAudios.length - 1];
      failSeqAudio.onerror?.();
      await Promise.resolve();
      expect(onEndSeqFail).toHaveBeenCalledTimes(1);

      // 4) stopSpeech cancels chain mid-playback without calling onEnd
      const onEndCancelled = vi.fn();
      speakMandarinSequence('他今天喝热茶', ['他', '今天', '喝热茶'], 1.0, onEndCancelled);
      const midAudio = createdAudios[createdAudios.length - 1];
      stopSpeech();
      midAudio.onended?.();
      expect(onEndCancelled).not.toHaveBeenCalled();

      // 5) Real /boost UI: AudioStatusBanner auto-clears when playback finishes, and stops when slot changes
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/boost');
      render(<App />);
      await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i });
      // Restore real exported audio manifest after loadAppDatasets()'s empty test stub
      setAudioManifest({
        schema_version: exportedAudioManifest.schema_version,
        voices: exportedAudioManifest.voices,
        vi: {},
        zh: zhAudio,
      });

      const countBeforeClick = createdAudios.length;
      await user.click(screen.getByRole('button', { name: /Nghe câu \(1\.0x\)/i }));
      expect(createdAudios.length).toBe(countBeforeClick + 1);
      expect(screen.getByRole('button', { name: /Dừng âm thanh/i })).toBeInTheDocument();
      const boostAudio = createdAudios[createdAudios.length - 1];
      expect(boostAudio.src).toBe(zhAudio['我喝热茶。']);
      act(() => {
        boostAudio.onended?.();
      });
      expect(screen.queryByRole('button', { name: /Dừng âm thanh/i })).not.toBeInTheDocument();

      // Start playback again, switch slot chip -> old audio pauses & banner clears
      await user.click(screen.getByRole('button', { name: /Nghe chậm \(0\.7x\)/i }));
      const slowAudio = createdAudios[createdAudios.length - 1];
      expect(slowAudio.playbackRate).toBe(0.7);
      expect(screen.getByRole('button', { name: /Dừng âm thanh/i })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /是越南人。/ }));
      expect(slowAudio.pause).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /Dừng âm thanh/i })).not.toBeInTheDocument();
    } finally {
      resetAudioContextForTests();
      vi.unstubAllGlobals();
      stubStandardDatasetFetch();
    }
  });

  it('tracks SM-2 due reviews across Chặng 2-4, supports 4-level SM-2 rating on expansion Studio, Active Recall toggle, and Short Reading Passages', async () => {
    const user = userEvent.setup();
    const boostChar = boostChunk01Data.entries[0].char;
    const pastIso = new Date(Date.now() - 86_400_000).toISOString();
    window.localStorage.setItem(
      'hantugoc_srs_progress_v1',
      JSON.stringify({
        [boostChar]: {
          char: boostChar,
          mastered: true,
          writingCompleted: false,
          composedCount: 0,
          lastStudiedAt: pastIso,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          dueAt: pastIso,
          lastRating: 'good',
        },
      }),
    );

    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // 1) Due badge appears for Chặng 2 char across Home & Navbar, and JSON backup buttons are removed
    expect(screen.getByText(/1 cần ôn/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1 ôn/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất JSON/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhập JSON/i })).not.toBeInTheDocument();

    // Primary CTA prioritizes the due Chặng 2 character
    await user.click(screen.getByRole('button', { name: new RegExp(`Ôn bài đến hạn \\(Chữ ${boostChar}\\)`) }));
    expect(await screen.findByTestId(`expansion-studio-${boostChar}`)).toBeInTheDocument();

    // 2) Active Recall Writing toggle on QuickCharWriterCard
    const recallBtn = screen.getByRole('button', { name: /Tập viết theo trí nhớ — Ẩn nét mờ/i });
    expect(recallBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(recallBtn);
    expect(recallBtn).toHaveAttribute('aria-pressed', 'true');

    // 3) 4-level SM-2 rating works on Chặng 2 Expansion Studio view
    await user.click(screen.getByRole('button', { name: /^Rất chắc$/i }));
    const saved = JSON.parse(window.localStorage.getItem('hantugoc_srs_progress_v1') ?? '{}') as Record<
      string,
      { lastRating?: string; intervalDays?: number }
    >;
    expect(saved[boostChar]?.lastRating).toBe('easy');
    expect(saved[boostChar]?.intervalDays).toBeGreaterThanOrEqual(3);

    // 4) Short Reading Passages in /boost -> Tab 3
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /Ghép câu/i }));
    await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i });
    await user.click(screen.getByRole('tab', { name: /3\. Tình Huống/i }));

    const readingSection = await screen.findByTestId('short-reading-section');
    expect(within(readingSection).getByText(/Đọc Hiểu Đoạn Ngắn Theo 4 Chặng/i)).toBeInTheDocument();
    expect(within(readingSection).queryByText(/Sáng hôm nay thời tiết rất đẹp/i)).not.toBeInTheDocument();
    await user.click(within(readingSection).getByRole('button', { name: /Dịch Việt/i }));
    expect(within(readingSection).getByText(/Sáng hôm nay thời tiết rất đẹp/i)).toBeInTheDocument();
  });

  it('renders Polyphone (readings[]) UI cleanly on Home cards and CharacterStudioView', async () => {
    const polyphoneSample = {
      ...ALL_HANZI_ENTRIES[0],
      readings: [
        {
          pinyin: 'xíng',
          pinyin_numbered: 'xing2',
          tone: 2 as const,
          han_viet: 'HÀNH',
          meaning_vi: 'Đi, được, ổn',
          example_word: '不行',
          example_pinyin: 'bùxíng',
          example_meaning_vi: 'Không được',
        },
        {
          pinyin: 'háng',
          pinyin_numbered: 'hang2',
          tone: 2 as const,
          han_viet: 'HÀNG',
          meaning_vi: 'Ngành nghề, hàng lối, ngân hàng',
          example_word: '银行',
          example_pinyin: 'yínháng',
          example_meaning_vi: 'Ngân hàng',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('hanzi_chunk_01.json')) {
          return new Response(
            JSON.stringify({
              ...hanziChunk01,
              entries: [polyphoneSample, ...hanziChunk01.entries.slice(1)],
            }),
            { status: 200 },
          );
        }
        return respondStandardDataset(url);
      }),
    );

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // Home card shows multi-reading badge
    expect(screen.getByText(/Đa âm · 2/i)).toBeInTheDocument();

    // Open Studio for the polyphone char -> PolyphoneReadingsBox renders both readings & examples
    await user.click(screen.getByRole('button', { name: /Học ngay Ngày 1/i }));
    const polyBox = await screen.findByTestId(`polyphone-readings-${polyphoneSample.char}`);
    expect(within(polyBox).getByText(/Chữ đa âm \(2 cách đọc/i)).toBeInTheDocument();
    expect(within(polyBox).getByText('xíng')).toBeInTheDocument();
    expect(within(polyBox).getByText('háng')).toBeInTheDocument();
    expect(within(polyBox).getByText('银行')).toBeInTheDocument();
  });

  it('renders StudioPhoneticFamilyCard without legacy duplicate on Wave 1, supports 3-traps accordion, and exercises Mạng Họ Chữ filters & 30s Quick Quiz', async () => {
    window.history.pushState({}, '', '/studio?char=%E6%99%B4');
    const user = userEvent.setup();
    render(<App />);

    // Open Tab 2: Ghép chữ on Wave 1 char 晴
    const compTab = await screen.findByRole('tab', { name: /2\. Ghép chữ/i });
    await user.click(compTab);

    const familyCard = await screen.findByTestId('studio-phonetic-family-晴');
    expect(within(familyCard).getByText(/Họ chữ Thanh phù/i)).toBeInTheDocument();
    expect(within(familyCard).getAllByTestId('position-mini-diagram').length).toBeGreaterThan(0);
    // Must NOT render the redundant legacy Wave 1 box underneath
    expect(screen.queryByText(/Họ chữ cùng mảnh gợi âm \(Học 1 nhớ 5\)/i)).not.toBeInTheDocument();

    // Open collapsible Position -> Meaning & 3 Traps guide inside Studio
    const guideBox = within(familyCard).getByTestId('position-meaning-guide');
    await user.click(within(guideBox).getByRole('button'));
    expect(within(guideBox).getByText(/Bẫy 阝 Trái ≠ 阝 Phải/i)).toBeInTheDocument();
    expect(within(guideBox).getByText(/Bẫy 月 Trái ≠ 月 Phải/i)).toBeInTheDocument();

    // Switch to Ghép chữ -> Mạng Họ Chữ tab
    await user.click(screen.getAllByRole('button', { name: /^Ghép chữ$/i })[0]);
    const networkTab = await screen.findByRole('tab', { name: /Mạng Họ Chữ/i });
    await user.click(networkTab);

    expect(await screen.findByTestId('phonetic-stem-strip')).toBeInTheDocument();
    // Apply position filter Phải (đảo)
    const posFilterGroup = screen.getByRole('group', { name: /Lọc theo vị trí Nghĩa phù/i });
    const rightPosBtn = within(posFilterGroup).getByRole('button', { name: /Phải \(đảo\)/i });
    await user.click(rightPosBtn);
    expect(rightPosBtn).toHaveAttribute('aria-pressed', 'true');

    // Toggle 30-second Quick Quiz mode
    const quizBtn = screen.getByRole('button', { name: /Đố nhanh 30 giây/i });
    await user.click(quizBtn);
    expect(screen.getByRole('button', { name: /Tắt Đố nhanh/i })).toBeInTheDocument();

    // Switching to another series resets stale position filter cleanly
    await user.click(screen.getByRole('button', { name: /Dễ nhớ nhất/i }));
    const stemButtons = within(screen.getByTestId('phonetic-stem-strip')).getAllByRole('button');
    if (stemButtons.length > 1) {
      await user.click(stemButtons[1]);
    }
    const allPosBtn = within(posFilterGroup).getByRole('button', { name: /Mọi vị trí/i });
    expect(allPosBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders Wave 2 Studio (把) Phonetic Family Card in the wide right column alongside quick-char-writer', async () => {
    window.history.pushState({}, '', '/studio?char=%E6%8A%8A');
    render(<App />);

    const studio = await screen.findByTestId('expansion-studio-把');
    const rightCol = within(studio).getByTestId('expansion-studio-right-把');
    expect(within(rightCol).getByTestId('quick-char-writer')).toBeInTheDocument();
    const familyCard = await within(rightCol).findByTestId('studio-phonetic-family-把');
    expect(within(familyCard).getByText(/Họ chữ Thanh phù/i)).toBeInTheDocument();
    // Ensure the left specimen column does NOT contain the family card
    const specimenSection = studio.querySelector('section.ancient-card');
    expect(specimenSection).not.toBeNull();
    expect(within(specimenSection as HTMLElement).queryByTestId('studio-phonetic-family-把')).not.toBeInTheDocument();
  });

  it('supports Option 7A HSK 1-6 filter pill strip in HomeView Tra cứu without modifying curriculum waves', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const browseTab = await screen.findByRole('tab', { name: /Tra cứu/i });
    await user.click(browseTab);

    const hskStrip = await screen.findByTestId('hsk-filter-strip');
    const hsk3Btn = within(hskStrip).getByRole('button', { name: 'HSK 3' });
    await user.click(hsk3Btn);
    expect(hsk3Btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('versions /data JSON URLs with build-time content hash and keeps /boost filters resilient on empty or legacy categories', async () => {
    // 1. Data version query-param cache busting
    const version = getDataVersion();
    expect(version.length).toBeGreaterThanOrEqual(3);
    expect(withDataVersion('/data/sentence_builder.json')).toBe(
      `/data/sentence_builder.json?v=${encodeURIComponent(version)}`,
    );
    expect(withDataVersion('/data/sentence_builder.json?foo=1')).toBe(
      `/data/sentence_builder.json?foo=1&v=${encodeURIComponent(version)}`,
    );
    expect(withDataVersion('/data/sentence_builder.json?v=already')).toBe(
      '/data/sentence_builder.json?v=already',
    );
    expect(withDataVersion('/data/strokes/%E6%97%A5.json')).toBe('/data/strokes/%E6%97%A5.json');
    expect(withDataVersion('/audio/zh/test.mp3')).toBe('/audio/zh/test.mp3');

    // 2. Verify full /boost shows all 5 category counts summing to 16 & fetches versioned JSON
    const fetchedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        fetchedUrls.push(url);
        return respondStandardDataset(url);
      }),
    );

    window.history.replaceState(null, '', '/boost');
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i });

    expect(
      fetchedUrls.some((u) => u.includes(`sentence_builder.json?v=${version}`)),
    ).toBe(true);
    expect(
      fetchedUrls.some((u) => u.includes(`expansion_practice.json?v=${version}`)),
    ).toBe(true);

    const catFilter = screen.getByRole('group', { name: /Lọc nhóm mẫu câu/i });
    expect(within(catFilter).getByRole('button', { name: /Tất cả \(16\)/i })).toBeInTheDocument();
    expect(within(catFilter).getByRole('button', { name: /Cơ bản \(5\)/i })).toBeInTheDocument();
    expect(
      within(catFilter).getByRole('button', { name: /Phủ định & Hỏi \(4\)/i }),
    ).toBeInTheDocument();
    expect(
      within(catFilter).getByRole('button', { name: /Thì & Thời gian \(3\)/i }),
    ).toBeInTheDocument();
    expect(within(catFilter).getByRole('button', { name: /Nâng cao \(4\)/i })).toBeInTheDocument();
    unmount();

    // 3. Edge case: legacy/partial dataset without `category` and with 0 tense formulas + 0 Wave 3-4 drills
    const legacySentenceBuilder = {
      ...sentenceBuilderData,
      formulas: sentenceBuilderData.formulas
        .filter((f) => f.id === 'formula_golden_svo' || f.id === 'formula_bu_vs_mei')
        .map((f) => {
          const clone = { ...f } as Record<string, unknown>;
          delete clone.category;
          return clone;
        }),
    };
    const emptyExpansionPractice = {
      ...expansionPracticeData,
      formulas: [],
      scramble_drills: [],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('sentence_builder.json')) {
          return new Response(JSON.stringify(legacySentenceBuilder), { status: 200 });
        }
        if (url.includes('expansion_practice.json')) {
          return new Response(JSON.stringify(emptyExpansionPractice), { status: 200 });
        }
        return respondStandardDataset(url);
      }),
    );

    window.history.replaceState(null, '', '/boost');
    render(<App />);
    await screen.findByRole('heading', { name: /Ghép chữ thành câu đời sống/i });

    const legacyCatFilter = screen.getByRole('group', { name: /Lọc nhóm mẫu câu/i });
    // ID fallback still classifies formula_bu_vs_mei into Phủ định & Hỏi
    await user.click(within(legacyCatFilter).getByRole('button', { name: /Phủ định & Hỏi \(1\)/i }));
    expect(screen.getByTestId('sentence-builder-workbench')).toBeInTheDocument();

    // Clicking empty category Thì & Thời gian (0) keeps filter bar visible & shows recovery UI
    await user.click(within(legacyCatFilter).getByRole('button', { name: /Thì & Thời gian \(0\)/i }));
    expect(screen.getByRole('group', { name: /Lọc nhóm mẫu câu/i })).toBeInTheDocument();
    const emptyCard = screen.getByTestId('formula-category-empty');
    expect(emptyCard).toBeInTheDocument();
    await user.click(within(emptyCard).getByRole('button', { name: /Xem tất cả mẫu câu \(2\)/i }));
    expect(screen.getByTestId('sentence-builder-workbench')).toBeInTheDocument();

    // Sub-tab 2: clicking Chặng 3–4 (0) keeps drill filter bar visible & recovers cleanly
    await user.click(screen.getByRole('tab', { name: /2\. Luyện Ghép Câu/i }));
    const drillCard = screen.getByTestId('scramble-drill-card');
    await user.click(within(drillCard).getByRole('button', { name: /Chặng 3–4 \(0\)/i }));
    const emptyDrillCard = screen.getByTestId('drill-wave-empty');
    expect(emptyDrillCard).toBeInTheDocument();
    await user.click(
      within(emptyDrillCard).getByRole('button', { name: /Xem tất cả bài ghép/i }),
    );
    expect(screen.queryByTestId('drill-wave-empty')).not.toBeInTheDocument();
  });

  it('supports 2-sided SM-2 Flashcard Review Session (Navbar due badge + Home CTA) and Expanded Composer Chặng 2-4 toggle', async () => {
    const user = userEvent.setup();
    const boostChar = boostChunk01Data.entries[0].char;
    const pastIso = new Date(Date.now() - 86_400_000).toISOString();
    window.localStorage.setItem(
      'hantugoc_srs_progress_v1',
      JSON.stringify({
        [boostChar]: {
          char: boostChar,
          mastered: true,
          writingCompleted: false,
          composedCount: 0,
          lastStudiedAt: pastIso,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          dueAt: pastIso,
          lastRating: 'good',
        },
      }),
    );

    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    // 1. Open Flashcard Review Session by clicking Navbar "1 ôn" badge
    await user.click(screen.getByRole('button', { name: /1 ôn/i }));
    const dialog = await screen.findByTestId('flashcard-review-panel');
    expect(within(dialog).getByText(boostChar)).toBeInTheDocument();
    expect(within(dialog).queryByTestId('flashcard-back-side')).not.toBeInTheDocument();

    // Flip card -> reveals back side & 4 SM-2 rating buttons
    await user.click(within(dialog).getByRole('button', { name: /Lật thẻ xem đáp án/i }));
    expect(within(dialog).getByTestId('flashcard-back-side')).toBeInTheDocument();

    // Rate "Nhớ" -> completes 1-card due deck and persists updated SM-2 interval
    await user.click(within(dialog).getByRole('button', { name: /^Nhớ/i }));
    expect(within(dialog).getByTestId('flashcard-review-complete')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^Đóng phiên ôn$/i }));
    expect(screen.queryByTestId('flashcard-review-panel')).not.toBeInTheDocument();

    const updated = JSON.parse(
      window.localStorage.getItem('hantugoc_srs_progress_v1') ?? '{}',
    ) as Record<string, { repetitions?: number; lastRating?: string }>;
    expect(updated[boostChar]?.repetitions).toBe(2);
    expect(updated[boostChar]?.lastRating).toBe('good');

    // 2. Expanded 2-piece Composer: switch from Chặng 1 (Cơ bản) -> Mở rộng (Chặng 2–4)
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /Ghép chữ/i }));
    const scopeGroup = await screen.findByRole('group', {
      name: /Chọn phạm vi kho công thức ghép/i,
    });
    const extBtn = within(scopeGroup).getByRole('button', { name: /Mở rộng \(Chặng 2–4/i });
    await user.click(extBtn);
    expect(extBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Ghép thành công!/i)).toBeInTheDocument();
  });

  it('renders Tab 7 Gõ phím (/typing) with handwriting pad, Vietnamese synonyms, color-coded phonetic bank, and Xiaohe Shuangpin IME', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /Học chữ theo lộ trình 30 ngày/i });

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    await user.click(within(nav).getByRole('button', { name: /Gõ phím/i }));

    expect(await screen.findByTestId('handwriting-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('vietnamese-synonyms-panel')).toBeInTheDocument();
    expect(screen.getByTestId('phonetic-color-bank')).toBeInTheDocument();
    expect(screen.getByTestId('shuangpin-keyboard')).toBeInTheDocument();

    // Switch pad mode from Vẽ tra chữ -> Luyện viết chuẩn nét
    await user.click(screen.getByRole('tab', { name: /Luyện viết chuẩn nét/i }));
    expect(screen.getByRole('button', { name: /Xem nét/i })).toBeInTheDocument();

    // Switch to Mode 2 (Luyện gõ phím) and type Xiaohe / Quanpin code 'nv' for 女
    await user.click(screen.getByRole('tab', { name: /2\. Luyện gõ phím/i }));
    const input = await screen.findByTestId('typing-practice-input');
    await user.type(input, 'nv');
    const candidateBar = await screen.findByTestId('ime-candidate-bar');
    expect(within(candidateBar).getByText('女')).toBeInTheDocument();
  });
});

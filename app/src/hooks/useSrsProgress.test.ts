import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDueReviewChars } from '../lib/curriculum';
import { useSrsProgress } from './useSrsProgress';

const STORAGE_KEY = 'hantugoc_srs_progress_v1';

describe('useSrsProgress', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('preserves SM-2 scheduling metadata after markWritingCompleted, recordCompositionSuccess, and toggleMastered', () => {
    const { result, unmount } = renderHook(() => useSrsProgress());

    // Build non-trivial SM-2 state: again (lapses=1, ef=2.3) -> good (reps=1, interval=1) -> easy (reps=2, interval=6, ef=2.45)
    act(() => {
      result.current.recordReviewRating('清', 'again');
    });
    act(() => {
      result.current.recordReviewRating('清', 'good');
    });
    act(() => {
      result.current.recordReviewRating('清', 'easy');
    });

    const afterSm2 = result.current.progress['清'];
    expect(afterSm2).toBeDefined();
    expect(afterSm2.mastered).toBe(true);
    expect(afterSm2.easeFactor).toBe(2.45);
    expect(afterSm2.intervalDays).toBe(6);
    expect(afterSm2.repetitions).toBe(2);
    expect(afterSm2.lapses).toBe(1);
    expect(afterSm2.lastRating).toBe('easy');
    expect(typeof afterSm2.dueAt).toBe('string');

    const expectedSm2Snapshot = {
      easeFactor: afterSm2.easeFactor,
      intervalDays: afterSm2.intervalDays,
      repetitions: afterSm2.repetitions,
      lapses: afterSm2.lapses,
      dueAt: afterSm2.dueAt,
      lastRating: afterSm2.lastRating,
    };

    // 1. Writing completion must NOT wipe SM-2 metadata
    act(() => {
      result.current.markWritingCompleted('清');
    });
    expect(result.current.progress['清']).toMatchObject({
      char: '清',
      mastered: true,
      writingCompleted: true,
      composedCount: 0,
      ...expectedSm2Snapshot,
    });

    // 2. Composition success must NOT wipe SM-2 metadata or writingCompleted
    act(() => {
      result.current.recordCompositionSuccess('清');
    });
    expect(result.current.progress['清']).toMatchObject({
      char: '清',
      mastered: true,
      writingCompleted: true,
      composedCount: 1,
      ...expectedSm2Snapshot,
    });

    // 3. Toggling mastered off and back on must NOT wipe SM-2 metadata
    act(() => {
      result.current.toggleMastered('清');
    });
    expect(result.current.progress['清']).toMatchObject({
      char: '清',
      mastered: false,
      writingCompleted: true,
      composedCount: 1,
      ...expectedSm2Snapshot,
    });
    expect(result.current.masteredCount).toBe(0);

    act(() => {
      result.current.toggleMastered('清');
    });
    expect(result.current.progress['清']).toMatchObject({
      char: '清',
      mastered: true,
      writingCompleted: true,
      composedCount: 1,
      ...expectedSm2Snapshot,
    });
    expect(result.current.masteredCount).toBe(1);

    // 4. Reload from localStorage confirms full SM-2 state persisted
    unmount();
    const { result: reloaded } = renderHook(() => useSrsProgress());
    expect(reloaded.current.progress['清']).toMatchObject({
      char: '清',
      mastered: true,
      writingCompleted: true,
      composedCount: 1,
      ...expectedSm2Snapshot,
    });
  });

  it('preserves writingCompleted and composedCount across subsequent recordReviewRating calls', () => {
    const { result } = renderHook(() => useSrsProgress());

    act(() => {
      result.current.markWritingCompleted('好');
      result.current.recordCompositionSuccess('好');
      result.current.recordCompositionSuccess('好');
    });

    // Fresh char without prior SM-2 reviews should not have SM-2 fields populated yet
    expect(result.current.progress['好'].dueAt).toBeUndefined();
    expect(result.current.progress['好'].easeFactor).toBeUndefined();

    act(() => {
      result.current.recordReviewRating('好', 'good');
    });

    expect(result.current.progress['好']).toMatchObject({
      char: '好',
      mastered: true,
      writingCompleted: true,
      composedCount: 2,
      intervalDays: 1,
      repetitions: 1,
      lastRating: 'good',
    });
  });

  it('sanitizes corrupt optional SM-2 fields from localStorage while keeping valid fields', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        明: {
          char: '明',
          mastered: true,
          writingCompleted: true,
          composedCount: 2,
          lastStudiedAt: '2026-12-08T00:00:00.000Z',
          easeFactor: 'not-a-number',
          intervalDays: 3,
          repetitions: null,
          lapses: 1,
          dueAt: 'not-a-date',
          lastRating: 'invalid-rating',
        },
      }),
    );

    const { result } = renderHook(() => useSrsProgress());
    const item = result.current.progress['明'];
    expect(item).toEqual({
      char: '明',
      mastered: true,
      writingCompleted: true,
      composedCount: 2,
      lastStudiedAt: '2026-12-08T00:00:00.000Z',
      intervalDays: 3,
      lapses: 1,
    });
  });

  it('caps SM-2 intervalDays to prevent RangeError Date overflow across repeated easy ratings', () => {
    const { result } = renderHook(() => useSrsProgress());

    expect(() => {
      for (let i = 0; i < 20; i += 1) {
        act(() => {
          result.current.recordReviewRating('日', 'easy');
        });
      }
    }).not.toThrow();

    const item = result.current.progress['日'];
    expect(item.intervalDays).toBe(3650);
    expect(item.easeFactor).toBe(2.8);
    expect(item.repetitions).toBe(20);
    expect(typeof item.dueAt).toBe('string');
    expect(Number.isNaN(Date.parse(item.dueAt ?? ''))).toBe(false);
  });

  it('rejects out-of-range SM-2 values, negative counts, invalid lastStudiedAt, and __proto__ keys from localStorage', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      '{"__proto__":{"char":"日","mastered":true,"writingCompleted":false,"composedCount":0,"lastStudiedAt":"2026-12-08T00:00:00.000Z"},"清":{"char":"清","mastered":true,"writingCompleted":false,"composedCount":1,"lastStudiedAt":"2026-12-08T00:00:00.000Z","easeFactor":1e10,"intervalDays":-5,"repetitions":-1,"lapses":-2},"好":{"char":"好","mastered":true,"writingCompleted":false,"composedCount":-3,"lastStudiedAt":"2026-12-08T00:00:00.000Z"},"林":{"char":"林","mastered":true,"writingCompleted":false,"composedCount":0,"lastStudiedAt":"not-a-date"}}',
    );

    const { result } = renderHook(() => useSrsProgress());

    // Prototype must not be polluted
    expect(Object.getPrototypeOf(result.current.progress)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(result.current.progress, '__proto__')).toBe(false);

    // Invalid base entries (negative composedCount or invalid lastStudiedAt) are dropped
    expect(result.current.progress['好']).toBeUndefined();
    expect(result.current.progress['林']).toBeUndefined();

    // Out-of-range optional SM-2 fields on 清 are stripped so subsequent rating cannot crash
    expect(result.current.progress['清']).toEqual({
      char: '清',
      mastered: true,
      writingCompleted: false,
      composedCount: 1,
      lastStudiedAt: '2026-12-08T00:00:00.000Z',
    });

    expect(() => {
      act(() => {
        result.current.recordReviewRating('清', 'good');
      });
    }).not.toThrow();
    expect(result.current.progress['清'].intervalDays).toBe(3);
  });

  it('syncs progress across tabs on window storage events without echoing redundant writes', () => {
    const { result } = renderHook(() => useSrsProgress());
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    const remotePayload = JSON.stringify({
      包: {
        char: '包',
        mastered: true,
        writingCompleted: true,
        composedCount: 1,
        lastStudiedAt: '2026-12-08T00:00:00.000Z',
        easeFactor: 2.65,
        intervalDays: 3,
        repetitions: 1,
        lapses: 0,
        dueAt: '2026-12-11T00:00:00.000Z',
        lastRating: 'easy',
      },
    });
    window.localStorage.setItem(STORAGE_KEY, remotePayload);
    setItemSpy.mockClear();

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEY,
          newValue: remotePayload,
        }),
      );
    });

    expect(result.current.progress['包']).toMatchObject({
      char: '包',
      mastered: true,
      intervalDays: 3,
      lastRating: 'easy',
    });
    expect(setItemSpy).not.toHaveBeenCalled();
    setItemSpy.mockRestore();
  });

  it('exports and imports JSON progress safely with merge semantics and tracks SM-2 due across all 2,500 chars', () => {
    const { result } = renderHook(() => useSrsProgress());

    act(() => {
      result.current.recordReviewRating('清', 'good');
      result.current.markWritingCompleted('清');
    });

    const exported = result.current.exportProgressJson();
    const parsedExport = JSON.parse(exported) as {
      app: string;
      schema_version: number;
      progress: Record<string, unknown>;
    };
    expect(parsedExport.app).toBe('hantugoc');
    expect(parsedExport.schema_version).toBe(1);
    expect(parsedExport.progress['清']).toBeDefined();

    // Import an expansion-wave character (e.g. Chặng 3 职) that is already due + an invalid JSON test
    const badRes = result.current.importProgressJson('not valid json');
    expect(badRes.ok).toBe(false);

    const pastDueIso = new Date(Date.now() - 3600_000).toISOString();
    const importPayload = JSON.stringify({
      app: 'hantugoc',
      schema_version: 1,
      progress: {
        职: {
          char: '职',
          mastered: true,
          writingCompleted: false,
          composedCount: 0,
          lastStudiedAt: pastDueIso,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          dueAt: pastDueIso,
          lastRating: 'good',
        },
        __proto__: {
          char: '恶',
          mastered: true,
          writingCompleted: false,
          composedCount: 0,
          lastStudiedAt: pastDueIso,
        },
      },
    });

    let okRes = { ok: false, importedCount: 0, messageVi: '' };
    act(() => {
      okRes = result.current.importProgressJson(importPayload, 'merge');
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.importedCount).toBe(1);
    expect(result.current.progress['清']).toBeDefined();
    expect(result.current.progress['职']).toMatchObject({ char: '职', mastered: true });

    // getDueReviewChars works on raw string arrays spanning all 2,500 chars (not limited to Core 200)
    const dueSymbols = getDueReviewChars(['日', '清', '职'], result.current.progress);
    expect(dueSymbols).toEqual(['职']);
  });
});

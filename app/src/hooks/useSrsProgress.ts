import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReviewRating, SrsProgressItem, SrsProgressMap } from '../types/hanzi';

const STORAGE_KEY = 'hantugoc_srs_progress_v1';
const DAY_MS = 86_400_000;
const MIN_EASE_FACTOR = 1.3;
const MAX_EASE_FACTOR = 2.8;
const MAX_INTERVAL_DAYS = 3650;
const MAX_COUNT = 100_000;
const VALID_REVIEW_RATINGS = new Set<ReviewRating>(['again', 'hard', 'good', 'easy']);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeProgressItem(value: unknown): SrsProgressItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const rec = value as Record<string, unknown>;
  if (
    typeof rec.char !== 'string' ||
    rec.char.trim().length === 0 ||
    typeof rec.mastered !== 'boolean' ||
    typeof rec.writingCompleted !== 'boolean' ||
    typeof rec.composedCount !== 'number' ||
    !Number.isInteger(rec.composedCount) ||
    rec.composedCount < 0 ||
    rec.composedCount > MAX_COUNT ||
    typeof rec.lastStudiedAt !== 'string' ||
    Number.isNaN(Date.parse(rec.lastStudiedAt))
  ) {
    return null;
  }

  const item: SrsProgressItem = {
    char: rec.char,
    mastered: rec.mastered,
    writingCompleted: rec.writingCompleted,
    composedCount: rec.composedCount,
    lastStudiedAt: rec.lastStudiedAt,
  };

  if (
    typeof rec.easeFactor === 'number' &&
    Number.isFinite(rec.easeFactor) &&
    rec.easeFactor >= MIN_EASE_FACTOR &&
    rec.easeFactor <= MAX_EASE_FACTOR
  ) {
    item.easeFactor = rec.easeFactor;
  }
  if (
    typeof rec.intervalDays === 'number' &&
    Number.isInteger(rec.intervalDays) &&
    rec.intervalDays >= 1 &&
    rec.intervalDays <= MAX_INTERVAL_DAYS
  ) {
    item.intervalDays = rec.intervalDays;
  }
  if (
    typeof rec.repetitions === 'number' &&
    Number.isInteger(rec.repetitions) &&
    rec.repetitions >= 0 &&
    rec.repetitions <= MAX_COUNT
  ) {
    item.repetitions = rec.repetitions;
  }
  if (
    typeof rec.lapses === 'number' &&
    Number.isInteger(rec.lapses) &&
    rec.lapses >= 0 &&
    rec.lapses <= MAX_COUNT
  ) {
    item.lapses = rec.lapses;
  }
  if (typeof rec.dueAt === 'string' && !Number.isNaN(Date.parse(rec.dueAt))) {
    item.dueAt = rec.dueAt;
  }
  if (
    typeof rec.lastRating === 'string' &&
    VALID_REVIEW_RATINGS.has(rec.lastRating as ReviewRating)
  ) {
    item.lastRating = rec.lastRating as ReviewRating;
  }

  return item;
}

export interface SrsImportResult {
  ok: boolean;
  importedCount: number;
  messageVi: string;
}

function parseSanitizedProgressMap(parsed: unknown): SrsProgressMap | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  const container = parsed as Record<string, unknown>;
  const sourceObj =
    container.progress &&
    typeof container.progress === 'object' &&
    !Array.isArray(container.progress)
      ? (container.progress as Record<string, unknown>)
      : container;

  const sanitized: SrsProgressMap = {};
  for (const [key, entry] of Object.entries(sourceObj)) {
    if (UNSAFE_KEYS.has(key)) {
      continue;
    }
    const cleanEntry = sanitizeProgressItem(entry);
    if (cleanEntry) {
      sanitized[key] = cleanEntry;
    }
  }
  return sanitized;
}

function readInitialProgress(): SrsProgressMap {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    return parseSanitizedProgressMap(parsed) ?? {};
  } catch {
    // Ignore corrupt localStorage payload gracefully
  }
  return {};
}

export function useSrsProgress() {
  const [progress, setProgress] = useState<SrsProgressMap>(readInitialProgress);
  const skipNextPersistRef = useRef(false);

  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Storage quota or private mode fallback
    }
  }, [progress]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) {
        return;
      }
      skipNextPersistRef.current = true;
      setProgress(readInitialProgress());
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleMastered = useCallback((char: string) => {
    setProgress((prev) => {
      const current = prev[char];
      const nextMastered = !current?.mastered;
      return {
        ...prev,
        [char]: {
          ...current,
          char,
          mastered: nextMastered,
          writingCompleted: current?.writingCompleted ?? false,
          composedCount: current?.composedCount ?? 0,
          lastStudiedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const markWritingCompleted = useCallback((char: string) => {
    setProgress((prev) => {
      const current = prev[char];
      return {
        ...prev,
        [char]: {
          ...current,
          char,
          mastered: current?.mastered ?? false,
          writingCompleted: true,
          composedCount: current?.composedCount ?? 0,
          lastStudiedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const recordCompositionSuccess = useCallback((char: string) => {
    setProgress((prev) => {
      const current = prev[char];
      return {
        ...prev,
        [char]: {
          ...current,
          char,
          mastered: current?.mastered ?? false,
          writingCompleted: current?.writingCompleted ?? false,
          composedCount: (current?.composedCount ?? 0) + 1,
          lastStudiedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const recordReviewRating = useCallback((char: string, rating: ReviewRating) => {
    setProgress((prev) => {
      const current = prev[char];
      const prevEf =
        typeof current?.easeFactor === 'number' && Number.isFinite(current.easeFactor)
          ? Math.min(MAX_EASE_FACTOR, Math.max(MIN_EASE_FACTOR, current.easeFactor))
          : 2.5;
      const prevInterval =
        typeof current?.intervalDays === 'number' && Number.isFinite(current.intervalDays)
          ? Math.min(MAX_INTERVAL_DAYS, Math.max(0, Math.round(current.intervalDays)))
          : 0;
      const prevReps =
        typeof current?.repetitions === 'number' && Number.isFinite(current.repetitions)
          ? Math.min(MAX_COUNT, Math.max(0, Math.round(current.repetitions)))
          : current?.mastered
            ? 1
            : 0;
      const prevLapses =
        typeof current?.lapses === 'number' && Number.isFinite(current.lapses)
          ? Math.min(MAX_COUNT, Math.max(0, Math.round(current.lapses)))
          : 0;

      let nextReps = prevReps;
      let nextInterval = prevInterval;
      let nextEf = prevEf;
      let nextLapses = prevLapses;
      let nextMastered = current?.mastered ?? false;

      if (rating === 'again') {
        nextReps = 0;
        nextInterval = 1;
        nextEf = Math.max(MIN_EASE_FACTOR, Number((prevEf - 0.2).toFixed(2)));
        nextLapses = Math.min(MAX_COUNT, prevLapses + 1);
        nextMastered = false;
      } else if (rating === 'hard') {
        nextReps = Math.min(MAX_COUNT, Math.max(1, prevReps));
        nextInterval = Math.max(1, Math.round(Math.max(1, prevInterval) * 1.2));
        nextEf = Math.max(MIN_EASE_FACTOR, Number((prevEf - 0.15).toFixed(2)));
        nextMastered = prevReps >= 1 || Boolean(current?.mastered);
      } else if (rating === 'good') {
        nextReps = Math.min(MAX_COUNT, prevReps + 1);
        nextInterval =
          nextReps === 1 ? 1 : nextReps === 2 ? 3 : Math.max(3, Math.round(prevInterval * prevEf));
        nextMastered = true;
      } else {
        nextReps = Math.min(MAX_COUNT, prevReps + 1);
        nextInterval =
          nextReps === 1
            ? 3
            : nextReps === 2
              ? 6
              : Math.max(6, Math.round(prevInterval * prevEf * 1.3));
        nextEf = Math.min(MAX_EASE_FACTOR, Number((prevEf + 0.15).toFixed(2)));
        nextMastered = true;
      }

      nextInterval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, nextInterval));

      const now = Date.now();
      return {
        ...prev,
        [char]: {
          ...current,
          char,
          mastered: nextMastered,
          writingCompleted: current?.writingCompleted ?? false,
          composedCount: current?.composedCount ?? 0,
          lastStudiedAt: new Date(now).toISOString(),
          easeFactor: nextEf,
          intervalDays: nextInterval,
          repetitions: nextReps,
          lapses: nextLapses,
          dueAt: new Date(now + nextInterval * DAY_MS).toISOString(),
          lastRating: rating,
        },
      };
    });
  }, []);

  const exportProgressJson = useCallback((): string => {
    return JSON.stringify(
      {
        app: 'hantugoc',
        schema_version: 1,
        exportedAt: new Date().toISOString(),
        progress,
      },
      null,
      2,
    );
  }, [progress]);

  const importProgressJson = useCallback(
    (rawJson: string, mode: 'merge' | 'replace' = 'merge'): SrsImportResult => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        return {
          ok: false,
          importedCount: 0,
          messageVi: 'Tệp không đúng định dạng JSON. Vui lòng chọn tệp sao lưu hợp lệ.',
        };
      }
      const sanitized = parseSanitizedProgressMap(parsed);
      if (!sanitized) {
        return {
          ok: false,
          importedCount: 0,
          messageVi: 'Không tìm thấy dữ liệu tiến độ hợp lệ trong tệp.',
        };
      }
      const importedEntries = Object.entries(sanitized);
      if (importedEntries.length === 0) {
        return {
          ok: false,
          importedCount: 0,
          messageVi: 'Tệp sao lưu chưa có mục tiến độ chữ Hán nào hợp lệ.',
        };
      }

      setProgress((prev) => {
        if (mode === 'replace') {
          return sanitized;
        }
        const merged: SrsProgressMap = { ...prev };
        for (const [ch, incoming] of importedEntries) {
          const existing = merged[ch];
          if (!existing) {
            merged[ch] = incoming;
            continue;
          }
          const existingTs = Date.parse(existing.lastStudiedAt);
          const incomingTs = Date.parse(incoming.lastStudiedAt);
          if (!Number.isNaN(incomingTs) && (Number.isNaN(existingTs) || incomingTs >= existingTs)) {
            merged[ch] = {
              ...existing,
              ...incoming,
              writingCompleted: existing.writingCompleted || incoming.writingCompleted,
              composedCount: Math.max(existing.composedCount, incoming.composedCount),
            };
          } else {
            merged[ch] = {
              ...incoming,
              ...existing,
              writingCompleted: existing.writingCompleted || incoming.writingCompleted,
              composedCount: Math.max(existing.composedCount, incoming.composedCount),
            };
          }
        }
        return merged;
      });

      return {
        ok: true,
        importedCount: importedEntries.length,
        messageVi: `Đã khôi phục tiến độ ${importedEntries.length} chữ Hán thành công.`,
      };
    },
    [],
  );

  const masteredCount = Object.values(progress).filter((p) => p.mastered).length;

  return {
    progress,
    masteredCount,
    toggleMastered,
    markWritingCompleted,
    recordCompositionSuccess,
    recordReviewRating,
    exportProgressJson,
    importProgressJson,
  };
}

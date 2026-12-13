import type { CurriculumDay, HanziEntry, SrsProgressMap } from '../types/hanzi';

export interface DayProgressSummary {
  day: number;
  mastered: number;
  total: number;
  completed: boolean;
}

export function isCharDueForReview(
  char: string,
  progress: SrsProgressMap,
  nowMs = Date.now(),
): boolean {
  const item = progress[char];
  if (!item || !item.dueAt) return false;
  const dueMs = Date.parse(item.dueAt);
  if (Number.isNaN(dueMs)) return false;
  return dueMs <= nowMs;
}

export function getDueReviewChars<T extends string | { char: string }>(
  items: readonly T[],
  progress: SrsProgressMap,
  nowMs = Date.now(),
): T[] {
  return items.filter((item) =>
    isCharDueForReview(typeof item === 'string' ? item : item.char, progress, nowMs),
  );
}

export function getDayForChar(
  char: string,
  days: CurriculumDay[],
  characters?: HanziEntry[],
): number {
  const matchedDay = days.find((d) => d.chars.includes(char));
  if (matchedDay) {
    return matchedDay.day;
  }
  const entryDay = characters?.find((c) => c.char === char)?.learning_stage?.day;
  if (typeof entryDay === 'number' && entryDay >= 1 && entryDay <= 30) {
    return entryDay;
  }
  return 1;
}

export function getDayProgress(
  day: CurriculumDay,
  progress: SrsProgressMap,
): DayProgressSummary {
  const total = day.chars.length;
  const mastered = day.chars.filter((ch) => progress[ch]?.mastered).length;
  return {
    day: day.day,
    mastered,
    total,
    completed: total > 0 && mastered === total,
  };
}

export function getNextRecommendedDay(
  days: CurriculumDay[],
  progress: SrsProgressMap,
): number {
  for (const d of days) {
    const done = d.chars.every((ch) => progress[ch]?.mastered);
    if (!done) {
      return d.day;
    }
  }
  return days[0]?.day ?? 1;
}

export function getNextRecommendedChar(
  characters: HanziEntry[],
  progress: SrsProgressMap,
  days: CurriculumDay[] = [],
  allRoadmapChars?: readonly string[],
): string {
  if (allRoadmapChars && allRoadmapChars.length > 0) {
    const dueAll = getDueReviewChars(allRoadmapChars, progress);
    if (dueAll.length > 0) {
      return dueAll[0];
    }
  } else {
    const dueCore = getDueReviewChars(characters, progress);
    if (dueCore.length > 0) {
      return dueCore[0].char;
    }
  }
  if (days.length > 0) {
    for (const d of days) {
      for (const ch of d.chars) {
        if (characters.some((c) => c.char === ch) && !progress[ch]?.mastered) {
          return ch;
        }
      }
    }
  }
  const unmasteredCore = characters.find((c) => !progress[c.char]?.mastered)?.char;
  if (unmasteredCore) return unmasteredCore;
  if (allRoadmapChars && allRoadmapChars.length > 0) {
    const unmasteredAny = allRoadmapChars.find((ch) => !progress[ch]?.mastered);
    if (unmasteredAny) return unmasteredAny;
  }
  return characters[0]?.char ?? '日';
}

export function getPrerequisitesLabelVi(
  entry: HanziEntry,
  progress: SrsProgressMap,
): string | null {
  const prereqs = entry.learning_stage?.prerequisites ?? [];
  if (prereqs.length === 0) return null;
  const missing = prereqs.filter((p) => !progress[p]?.mastered);
  if (missing.length === 0) {
    return `Đã vững gốc: ${prereqs.join(' · ')}`;
  }
  return `Nên biết trước: ${missing.join(' · ')}`;
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

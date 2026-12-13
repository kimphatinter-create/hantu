export interface StrokeJsonPayload {
  strokes: string[];
  medians?: number[][][];
  radStrokes?: number[] | null;
  semanticStrokes?: number[];
  phoneticStrokes?: number[];
  semanticPart?: string | null;
  phoneticPart?: string | null;
}

const strokeCache = new Map<string, StrokeJsonPayload>();

export function getCachedStrokeData(char: string): StrokeJsonPayload | null {
  return strokeCache.get(char) ?? null;
}

export async function loadLocalStrokeData(char: string): Promise<StrokeJsonPayload> {
  const cached = strokeCache.get(char);
  if (cached) {
    return cached;
  }
  const response = await fetch(`/data/strokes/${encodeURIComponent(char)}.json`);
  if (!response.ok) {
    throw new Error(`Chưa có dữ liệu nét cho chữ ${char}`);
  }
  const data = (await response.json()) as StrokeJsonPayload;
  strokeCache.set(char, data);
  return data;
}

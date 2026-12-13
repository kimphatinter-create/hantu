import type { HandwritingIndexDataset } from '../types/hanzi';

interface StrokeSig {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dx: number;
  dy: number;
  len: number;
}

function normalizeDrawnStrokes(
  drawnStrokes: Array<Array<[number, number]>>,
): StrokeSig[] {
  const valid = drawnStrokes.filter((s) => s.length > 0);
  if (valid.length === 0) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const stroke of valid) {
    for (const [x, y] of stroke) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const w = maxX - minX;
  const h = maxY - minY;
  const side = Math.max(w, h, 1);
  const padX = (side - w) / 2;
  const padY = (side - h) / 2;

  return valid.map((stroke) => {
    const normPts = stroke.map(([x, y]) => [
      Math.max(0, Math.min(1, (x - minX + padX) / side)),
      Math.max(0, Math.min(1, (y - minY + padY) / side)),
    ]);

    let midPt = normPts[0];
    if (normPts.length > 1) {
      const dists = [0];
      for (let i = 1; i < normPts.length; i += 1) {
        const dx = normPts[i][0] - normPts[i - 1][0];
        const dy = normPts[i][1] - normPts[i - 1][1];
        dists.push(dists[dists.length - 1] + Math.hypot(dx, dy));
      }
      const total = dists[dists.length - 1];
      if (total <= 1e-6) {
        midPt = normPts[Math.floor(normPts.length / 2)];
      } else {
        const half = total * 0.5;
        midPt = normPts[normPts.length - 1];
        for (let i = 1; i < normPts.length; i += 1) {
          if (dists[i] >= half) {
            const seg = dists[i] - dists[i - 1];
            const ratio = seg > 1e-6 ? (half - dists[i - 1]) / seg : 0;
            midPt = [
              normPts[i - 1][0] + (normPts[i][0] - normPts[i - 1][0]) * ratio,
              normPts[i - 1][1] + (normPts[i][1] - normPts[i - 1][1]) * ratio,
            ];
            break;
          }
        }
      }
    }

    const p0 = normPts[0];
    const p2 = normPts[normPts.length - 1];
    const dx = p2[0] - p0[0];
    const dy = p2[1] - p0[1];
    return {
      x0: p0[0],
      y0: p0[1],
      x1: midPt[0],
      y1: midPt[1],
      x2: p2[0],
      y2: p2[1],
      dx,
      dy,
      len: Math.hypot(dx, dy),
    };
  });
}

function decodeTemplate(hexStr: string): StrokeSig[] {
  const count = Math.floor(hexStr.length / 6);
  const out: StrokeSig[] = [];
  for (let i = 0; i < count; i += 1) {
    const base = i * 6;
    const x0 = Number.parseInt(hexStr[base], 16) / 15;
    const y0 = Number.parseInt(hexStr[base + 1], 16) / 15;
    const x1 = Number.parseInt(hexStr[base + 2], 16) / 15;
    const y1 = Number.parseInt(hexStr[base + 3], 16) / 15;
    const x2 = Number.parseInt(hexStr[base + 4], 16) / 15;
    const y2 = Number.parseInt(hexStr[base + 5], 16) / 15;
    const dx = x2 - x0;
    const dy = y2 - y0;
    out.push({
      x0,
      y0,
      x1,
      y1,
      x2,
      y2,
      dx,
      dy,
      len: Math.hypot(dx, dy),
    });
  }
  return out;
}

function strokeDistance(a: StrokeSig, b: StrokeSig): number {
  const d0 = Math.hypot(a.x0 - b.x0, a.y0 - b.y0);
  const d1 = Math.hypot(a.x1 - b.x1, a.y1 - b.y1);
  const d2 = Math.hypot(a.x2 - b.x2, a.y2 - b.y2);
  const posDist = (d0 + d1 + d2) / 3;

  let dirDist = 0;
  if (a.len > 0.08 && b.len > 0.08) {
    const cos = Math.max(-1, Math.min(1, (a.dx * b.dx + a.dy * b.dy) / (a.len * b.len)));
    dirDist = (1 - cos) * 0.35;
  }

  const lenDiff = Math.abs(a.len - b.len) * 0.25;
  return posDist + dirDist + lenDiff;
}

const decodedCache = new WeakMap<HandwritingIndexDataset, Map<string, StrokeSig[]>>();

function getDecodedMap(index: HandwritingIndexDataset): Map<string, StrokeSig[]> {
  let cached = decodedCache.get(index);
  if (!cached) {
    cached = new Map();
    for (const [char, hex] of Object.entries(index.entries)) {
      cached.set(char, decodeTemplate(hex));
    }
    decodedCache.set(index, cached);
  }
  return cached;
}

export function recognizeHandwriting(
  drawnStrokes: Array<Array<[number, number]>>,
  index: HandwritingIndexDataset,
  limit = 8,
): Array<{ char: string; score: number }> {
  const input = normalizeDrawnStrokes(drawnStrokes);
  if (input.length === 0) return [];

  const n = input.length;
  const maxDiff = n <= 2 ? 1 : 2;
  const templates = getDecodedMap(index);
  const results: Array<{ char: string; score: number }> = [];

  for (const [char, tmpl] of templates.entries()) {
    const m = tmpl.length;
    const countDiff = Math.abs(n - m);
    if (countDiff > maxDiff) continue;

    // 1) Ordered comparison on min(n, m)
    const minLen = Math.min(n, m);
    let orderedSum = 0;
    for (let i = 0; i < minLen; i += 1) {
      orderedSum += strokeDistance(input[i], tmpl[i]);
    }
    const orderedAvg = orderedSum / minLen;

    // 2) Order-tolerant greedy best-pair matching
    const used = new Array<boolean>(m).fill(false);
    let greedySum = 0;
    for (let i = 0; i < n; i += 1) {
      let bestDist = Infinity;
      let bestJ = -1;
      for (let j = 0; j < m; j += 1) {
        if (used[j]) continue;
        const d = strokeDistance(input[i], tmpl[j]);
        if (d < bestDist) {
          bestDist = d;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        used[bestJ] = true;
        greedySum += bestDist;
      } else {
        greedySum += 0.8;
      }
    }
    const greedyAvg = greedySum / n;

    const totalCost = orderedAvg * 0.20 + greedyAvg * 0.80 + countDiff * 0.14;
    const score = Math.max(0, Math.round((1 - Math.min(1, totalCost)) * 100));
    results.push({ char, score });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

import { describe, expect, it } from 'vitest';
import handwritingIndexData from '../../public/data/handwriting_index.json';
import strokeMing from '../../public/data/strokes/明.json';
import strokeRi from '../../public/data/strokes/日.json';
import strokeShi from '../../public/data/strokes/十.json';
import strokeYi from '../../public/data/strokes/一.json';
import typingIndexData from '../../public/data/typing_index.json';
import { recognizeHandwriting } from './handwritingRecognizer';
import {
  filterByPhoneticColor,
  findVietnameseSynonyms,
  lookupCandidates,
  splitPinyinSyllable,
  toXiaoheCode,
} from './pinyinIme';
import type { HandwritingIndexDataset, TypingIndexDataset } from '../types/hanzi';

const typingIndex = typingIndexData as unknown as TypingIndexDataset;
const hwIndex = handwritingIndexData as unknown as HandwritingIndexDataset;

function toCanvasStrokes(medians: number[][][]): Array<Array<[number, number]>> {
  return medians.map((stroke) =>
    stroke.map(([x, y]) => [x * 0.25, (900 - y) * 0.25] as [number, number]),
  );
}

describe('Pinyin IME & Xiaohe Shuangpin', () => {
  it('splits syllables and computes exact Xiaohe Shuangpin codes', () => {
    expect(splitPinyinSyllable('qíng')).toEqual({
      initial: 'q',
      final: 'ing',
      plain: 'qing',
      tone: 2,
    });
    expect(toXiaoheCode('qing')).toBe('qk');
    expect(toXiaoheCode('zhong')).toBe('vs');
    expect(toXiaoheCode('shui')).toBe('uv');
    expect(toXiaoheCode('chi')).toBe('ii');
    expect(toXiaoheCode('lv')).toBe('lv');
    expect(toXiaoheCode('nv')).toBe('nv');
    expect(toXiaoheCode('xue')).toBe('xt');
    expect(toXiaoheCode('an')).toBe('an');
    expect(toXiaoheCode('ang')).toBe('ah');
  });

  it('looks up candidates, Vietnamese synonyms, and color-coded phonetic banks', () => {
    const quanpinMatches = lookupCandidates(
      'ming',
      'quanpin',
      typingIndex.chars,
      typingIndex.compounds,
    );
    expect(quanpinMatches.some((m) => m.text === '明')).toBe(true);

    const xiaoheMatches = lookupCandidates(
      'mk',
      'xiaohe',
      typingIndex.chars,
      typingIndex.compounds,
    );
    expect(xiaoheMatches.some((m) => m.text === '明')).toBe(true);

    const syn = findVietnameseSynonyms('看', typingIndex);
    expect(syn.related.length).toBeGreaterThan(0);

    const mingEntry = typingIndex.chars.find((c) => c.c === '明');
    expect(mingEntry).toBeDefined();
    if (mingEntry) {
      const sameInit = filterByPhoneticColor(mingEntry, 'same_initial', typingIndex.chars);
      expect(sameInit.every((c) => c.i === 'm')).toBe(true);
    }
  });
});

describe('Handwriting Recognizer', () => {
  it('recognizes synthetic strokes from real Make Me a Hanzi medians (including out-of-order)', () => {
    const samples: Array<[string, number[][][]]> = [
      ['一', strokeYi.medians],
      ['十', strokeShi.medians],
      ['日', strokeRi.medians],
      ['明', strokeMing.medians],
    ];

    for (const [target, medians] of samples) {
      const strokes = toCanvasStrokes(medians);
      const matches = recognizeHandwriting(strokes, hwIndex, 5);
      expect(matches.length).toBeGreaterThan(0);
      expect(matches.slice(0, 3).some((m) => m.char === target)).toBe(true);
    }

    // Out-of-order strokes on 十 (vertical first, then horizontal)
    const shiStrokes = toCanvasStrokes(strokeShi.medians);
    const reversedMatches = recognizeHandwriting([shiStrokes[1], shiStrokes[0]], hwIndex, 5);
    expect(reversedMatches.slice(0, 3).some((m) => m.char === '十')).toBe(true);
  });
});

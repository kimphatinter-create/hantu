import type {
  TypingCharEntry,
  TypingCompoundTuple,
  TypingIndexDataset,
  TypingScheme,
} from '../types/hanzi';

export const XIAOHE_INITIAL_MAP: Record<string, string> = {
  zh: 'v',
  ch: 'i',
  sh: 'u',
};

export const XIAOHE_FINAL_MAP: Record<string, string> = {
  a: 'a',
  o: 'o',
  e: 'e',
  i: 'i',
  u: 'u',
  v: 'v',
  iu: 'q',
  ei: 'w',
  uan: 'r',
  ue: 't',
  ve: 't',
  un: 'y',
  uo: 'o',
  ie: 'p',
  ong: 's',
  iong: 's',
  ai: 'd',
  en: 'f',
  eng: 'g',
  ang: 'h',
  an: 'j',
  uai: 'k',
  ing: 'k',
  uang: 'l',
  iang: 'l',
  ou: 'z',
  ia: 'x',
  ua: 'x',
  ao: 'c',
  ui: 'v',
  in: 'b',
  iao: 'n',
  ian: 'm',
};

export const XIAOHE_ZERO_INITIAL: Record<string, string> = {
  a: 'aa',
  e: 'ee',
  o: 'oo',
  ai: 'ai',
  an: 'an',
  ao: 'ao',
  ei: 'ei',
  en: 'en',
  er: 'er',
  ou: 'ou',
  ang: 'ah',
  eng: 'eg',
};

export interface XiaoheKeyLabel {
  key: string;
  initial?: string;
  finals: string[];
}

export const XIAOHE_KEY_LABELS: Record<string, XiaoheKeyLabel> = {
  q: { key: 'q', initial: 'q', finals: ['iu'] },
  w: { key: 'w', initial: 'w', finals: ['ei'] },
  e: { key: 'e', finals: ['e'] },
  r: { key: 'r', initial: 'r', finals: ['uan'] },
  t: { key: 't', initial: 't', finals: ['üe', 'ue'] },
  y: { key: 'y', initial: 'y', finals: ['un'] },
  u: { key: 'u', initial: 'sh', finals: ['u'] },
  i: { key: 'i', initial: 'ch', finals: ['i'] },
  o: { key: 'o', finals: ['o', 'uo'] },
  p: { key: 'p', initial: 'p', finals: ['ie'] },
  a: { key: 'a', finals: ['a'] },
  s: { key: 's', initial: 's', finals: ['ong', 'iong'] },
  d: { key: 'd', initial: 'd', finals: ['ai'] },
  f: { key: 'f', initial: 'f', finals: ['en'] },
  g: { key: 'g', initial: 'g', finals: ['eng'] },
  h: { key: 'h', initial: 'h', finals: ['ang'] },
  j: { key: 'j', initial: 'j', finals: ['an'] },
  k: { key: 'k', initial: 'k', finals: ['ing', 'uai'] },
  l: { key: 'l', initial: 'l', finals: ['iang', 'uang'] },
  z: { key: 'z', initial: 'z', finals: ['ou'] },
  x: { key: 'x', initial: 'x', finals: ['ia', 'ua'] },
  c: { key: 'c', initial: 'c', finals: ['ao'] },
  v: { key: 'v', initial: 'zh', finals: ['ui', 'ü'] },
  b: { key: 'b', initial: 'b', finals: ['in'] },
  n: { key: 'n', initial: 'n', finals: ['iao'] },
  m: { key: 'm', initial: 'm', finals: ['ian'] },
};

const INITIALS = [
  'zh',
  'ch',
  'sh',
  'b',
  'p',
  'm',
  'f',
  'd',
  't',
  'n',
  'l',
  'g',
  'k',
  'h',
  'j',
  'q',
  'x',
  'r',
  'z',
  'c',
  's',
  'y',
  'w',
];

const TONE_CHAR_MAP: Record<string, [string, number]> = {
  ā: ['a', 1], á: ['a', 2], ǎ: ['a', 3], à: ['a', 4],
  ē: ['e', 1], é: ['e', 2], ě: ['e', 3], è: ['e', 4],
  ī: ['i', 1], í: ['i', 2], ǐ: ['i', 3], ì: ['i', 4],
  ō: ['o', 1], ó: ['o', 2], ǒ: ['o', 3], ò: ['o', 4],
  ū: ['u', 1], ú: ['u', 2], ǔ: ['u', 3], ù: ['u', 4],
  ǖ: ['v', 1], ǘ: ['v', 2], ǚ: ['v', 3], ǜ: ['v', 4],
  ü: ['v', 0],
  ń: ['n', 2], ň: ['n', 3], ǹ: ['n', 4],
  ḿ: ['m', 2],
};

export function splitPinyinSyllable(pinyinDisplay: string): {
  initial: string;
  final: string;
  plain: string;
  tone: number;
} {
  let s = pinyinDisplay.normalize('NFC').trim().toLowerCase();
  let tone = 5;
  if (/^[a-zü]+[1-5]$/.test(s)) {
    tone = Number.parseInt(s[s.length - 1], 10);
    s = s.slice(0, -1);
  }
  let plain = '';
  for (const ch of s) {
    const mapped = TONE_CHAR_MAP[ch];
    if (mapped) {
      plain += mapped[0];
      if (mapped[1] > 0) tone = mapped[1];
    } else if (ch >= 'a' && ch <= 'z') {
      plain += ch;
    }
  }
  if (plain === 'r') plain = 'er';

  for (const ini of INITIALS) {
    if (plain.startsWith(ini) && plain.length > ini.length) {
      return {
        initial: ini,
        final: plain.slice(ini.length),
        plain,
        tone,
      };
    }
  }
  return { initial: '', final: plain, plain, tone };
}

export function toXiaoheCode(plainPinyin: string): string {
  const plain = plainPinyin.trim().toLowerCase().replace(/ü/g, 'v');
  if (!plain) return '';
  if (XIAOHE_ZERO_INITIAL[plain]) {
    return XIAOHE_ZERO_INITIAL[plain];
  }
  const { initial, final } = splitPinyinSyllable(plain);
  if (!initial) {
    return plain.length >= 2 ? plain.slice(0, 2) : `${plain}${plain}`;
  }
  const iniKey = XIAOHE_INITIAL_MAP[initial] ?? initial;
  let normFinal = final;
  if ((initial === 'j' || initial === 'q' || initial === 'x' || initial === 'y') && normFinal.startsWith('v')) {
    normFinal = `u${normFinal.slice(1)}`;
  }
  const finKey = XIAOHE_FINAL_MAP[normFinal];
  if (finKey) {
    return `${iniKey}${finKey}`;
  }
  if (normFinal === 'r' || plain === 'er') return 'er';
  return `${iniKey}${normFinal[0] ?? ''}`;
}

export interface ImeCandidate {
  text: string;
  pinyin: string;
  xiaohe: string;
  meaningVi: string;
  isCompound: boolean;
  entry?: TypingCharEntry;
}

export function lookupCandidates(
  rawInput: string,
  scheme: TypingScheme,
  chars: TypingCharEntry[],
  compounds: TypingCompoundTuple[],
  limit = 8,
): ImeCandidate[] {
  const input = rawInput.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (!input) return [];

  const exactCompounds: ImeCandidate[] = [];
  const prefixCompounds: ImeCandidate[] = [];

  for (const comp of compounds) {
    const [word, plain, xiaohe, pinyinDisp, meaningVi] = comp;
    const key = scheme === 'xiaohe' ? xiaohe : plain;
    if (key === input) {
      exactCompounds.push({
        text: word,
        pinyin: pinyinDisp,
        xiaohe,
        meaningVi,
        isCompound: true,
      });
    } else if (input.length >= 2 && key.startsWith(input)) {
      prefixCompounds.push({
        text: word,
        pinyin: pinyinDisp,
        xiaohe,
        meaningVi,
        isCompound: true,
      });
    }
  }

  const exactChars: ImeCandidate[] = [];
  const prefixChars: ImeCandidate[] = [];

  for (const ch of chars) {
    const allReadings = [
      { p: ch.p, k: ch.k, x: ch.x },
      ...(ch.a ?? []).map((alt) => ({ p: alt.p, k: alt.k, x: alt.x })),
    ];
    let matchedExact = false;
    let matchedPrefix = false;
    let matchedReading = allReadings[0];

    for (const r of allReadings) {
      const key = scheme === 'xiaohe' ? r.x : r.k;
      if (key === input) {
        matchedExact = true;
        matchedReading = r;
        break;
      }
      if (!matchedPrefix && key.startsWith(input)) {
        matchedPrefix = true;
        matchedReading = r;
      }
    }

    if (matchedExact) {
      exactChars.push({
        text: ch.c,
        pinyin: matchedReading.p,
        xiaohe: matchedReading.x,
        meaningVi: ch.m,
        isCompound: false,
        entry: ch,
      });
    } else if (matchedPrefix) {
      prefixChars.push({
        text: ch.c,
        pinyin: matchedReading.p,
        xiaohe: matchedReading.x,
        meaningVi: ch.m,
        isCompound: false,
        entry: ch,
      });
    }
  }

  const combined = [
    ...exactCompounds,
    ...exactChars,
    ...prefixCompounds,
    ...prefixChars,
  ];

  const deduped: ImeCandidate[] = [];
  const seen = new Set<string>();
  for (const item of combined) {
    if (seen.has(item.text)) continue;
    seen.add(item.text);
    deduped.push(item);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

export function findVietnameseSynonyms(
  char: string,
  index: TypingIndexDataset,
  limit = 12,
): { keywords: string[]; related: TypingCharEntry[] } {
  const charMap = new Map<string, TypingCharEntry>();
  for (const entry of index.chars) {
    charMap.set(entry.c, entry);
  }

  const matchedKeywords: string[] = [];
  const relatedChars: TypingCharEntry[] = [];
  const seen = new Set<string>([char]);

  for (const [kw, joinedChars] of Object.entries(index.meaning_groups)) {
    if (!joinedChars.includes(char)) continue;
    matchedKeywords.push(kw);
    for (const c of Array.from(joinedChars)) {
      if (seen.has(c)) continue;
      const entry = charMap.get(c);
      if (entry) {
        seen.add(c);
        relatedChars.push(entry);
      }
    }
  }

  relatedChars.sort((a, b) => a.w - b.w || a.s - b.s);
  return {
    keywords: matchedKeywords.slice(0, 4),
    related: relatedChars.slice(0, limit),
  };
}

export function filterByPhoneticColor(
  target: TypingCharEntry,
  mode: 'same_pinyin' | 'same_initial' | 'same_final',
  chars: TypingCharEntry[],
  limit = 24,
): TypingCharEntry[] {
  const out: TypingCharEntry[] = [];
  for (const item of chars) {
    if (mode === 'same_pinyin' && item.k === target.k) {
      out.push(item);
    } else if (mode === 'same_initial' && item.i === target.i) {
      out.push(item);
    } else if (mode === 'same_final' && item.f === target.f) {
      out.push(item);
    }
    if (out.length >= limit) break;
  }
  return out;
}

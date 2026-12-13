import type { AudioManifest } from '../types/hanzi';

export interface ToneMeta {
  tone: 1 | 2 | 3 | 4 | 5;
  labelVi: string;
  shortLabelVi: string;
  symbol: string;
  contourCode: string;
  descriptionVi: string;
  vietnameseAnalogy: string;
  textColorClass: string;
  bgColorClass: string;
  borderColorClass: string;
  hexColor: string;
  svgPath: string;
}

export const TONE_META: Record<1 | 2 | 3 | 4 | 5, ToneMeta> = {
  1: {
    tone: 1,
    labelVi: 'Thanh 1 · Ngang cao',
    shortLabelVi: 'T1 ˉ',
    symbol: 'ˉ',
    contourCode: '55',
    descriptionVi: 'Đọc cao, phẳng và giữ đều hơi từ đầu đến cuối.',
    vietnameseAnalogy: 'Cao hơn thanh ngang tiếng Việt một chút, không hạ giọng cuối âm.',
    textColorClass: 'text-[#B91C1C]',
    bgColorClass: 'bg-[#FEF2F2]',
    borderColorClass: 'border-[#FECACA]',
    hexColor: '#DC2626',
    svgPath: 'M 10 14 L 70 14',
  },
  2: {
    tone: 2,
    labelVi: 'Thanh 2 · Đi lên',
    shortLabelVi: 'T2 ˊ',
    symbol: 'ˊ',
    contourCode: '35',
    descriptionVi: 'Đọc đi lên gọn và thoáng từ mức trung bình lên cao.',
    vietnameseAnalogy: 'Gần giống dấu sắc tiếng Việt khi hỏi ngạc nhiên ("Hả?").',
    textColorClass: 'text-[#15803D]',
    bgColorClass: 'bg-[#F0FDF4]',
    borderColorClass: 'border-[#BBF7D0]',
    hexColor: '#15803D',
    svgPath: 'M 10 38 L 70 14',
  },
  3: {
    tone: 3,
    labelVi: 'Thanh 3 · Võng xuống',
    shortLabelVi: 'T3 ˇ',
    symbol: 'ˇ',
    contourCode: '214',
    descriptionVi: 'Hạ giọng thấp xuống cổ họng rồi nhích nhẹ lên.',
    vietnameseAnalogy: 'Gần giống dấu hỏi kéo nhẹ; khi nói nhanh thường chỉ giữ phần trầm.',
    textColorClass: 'text-[#1D4ED8]',
    bgColorClass: 'bg-[#EFF6FF]',
    borderColorClass: 'border-[#BFDBFE]',
    hexColor: '#1D4ED8',
    svgPath: 'M 10 34 Q 36 52 70 22',
  },
  4: {
    tone: 4,
    labelVi: 'Thanh 4 · Rơi dứt khoát',
    shortLabelVi: 'T4 ˋ',
    symbol: 'ˋ',
    contourCode: '51',
    descriptionVi: 'Rơi nhanh, mạnh và dứt khoát từ cao xuống đáy.',
    vietnameseAnalogy: 'Mạnh và dứt khoát hơn dấu huyền tiếng Việt (như giọng ra lệnh ngắn).',
    textColorClass: 'text-[#7E22CE]',
    bgColorClass: 'bg-[#FAF5FF]',
    borderColorClass: 'border-[#E9D5FF]',
    hexColor: '#7E22CE',
    svgPath: 'M 10 14 L 70 48',
  },
  5: {
    tone: 5,
    labelVi: 'Thanh nhẹ · Rất ngắn',
    shortLabelVi: 'T5 ·',
    symbol: '·',
    contourCode: 'nhẹ',
    descriptionVi: 'Đọc nhẹ, ngắn, không nhấn mạnh trọng âm.',
    vietnameseAnalogy: 'Thả lỏng hơi ở cuối từ ghép (như chữ "zi" trong rìzi).',
    textColorClass: 'text-[#475569]',
    bgColorClass: 'bg-[#F1F5F9]',
    borderColorClass: 'border-[#CBD5E1]',
    hexColor: '#64748B',
    svgPath: 'M 34 32 A 4 4 0 1 0 42 32 A 4 4 0 1 0 34 32',
  },
};

export interface SpeechResult {
  supported: boolean;
  messageVi: string;
}

const IDS_SPOKEN_MAP: Record<string, string> = {
  '⿰': ' ghép trái phải ',
  '⿱': ' ghép trên dưới ',
  '⿲': ' ghép ba phần ngang ',
  '⿳': ' ghép ba tầng dọc ',
  '⿴': ' ghép bao quanh ',
  '⿵': ' ghép bao trên ',
  '⿶': ' ghép bao dưới ',
  '⿷': ' ghép bao trái ',
  '⿸': ' ghép bao trên trái ',
  '⿹': ' ghép bao trên phải ',
  '⿺': ' ghép bao dưới trái ',
  '⿻': ' ghép lồng nét ',
  '⿼': ' ghép bao trên phải ',
  '⿽': ' ghép bao dưới phải ',
  '⿾': ' đối xứng ngang ',
  '⿿': ' đối xứng dọc ',
};

const CJK_REGEX =
  /[\u2E80-\u2EFF\u2F00-\u2FDF\u2FF0-\u2FFF\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]|[\uD840-\uD87F][\uDC00-\uDFFF]/g;
// Only macron, caron, and umlaut diacritics are exclusive to Pinyin (never Vietnamese)
const PINYIN_EXCLUSIVE_MARK_REGEX = /[āǎēěīǐōǒūǔǖǘǚǜĀǍĒĚĪǏŌǑŪǓǕǗǙǛ]/;
const PINYIN_EXACT_ACUTE_GRAVE_SET = new Set([
  'qing', 'qíng', 'qì', 'jìn', 'jì', 'zhōng', 'zì', 'cóng', 'shuǐ', 'shū', 'shí',
  'shǒu', 'rì', 'rén', 'rè', 'míng', 'mù', 'lín', 'bào', 'bàoqiàn', 'bàoyuàn',
  'pào', 'bái', 'bù', 'bú', 'xué', 'xiū', 'xiāng', 'xīn', 'yú', 'yuè', 'yún',
  'yī', 'yí', 'yì', 'èr', 'gōng', 'kàn', 'dà', 'huā', 'huǒ', 'guāng', 'chuán',
  'kuài', 'wēng', 'yuán', 'ní', 'cí', 'dào', 'mā', 'bà', 'qīng', 'qǐng', 'bāo',
  'hǎo', 'bǎo', 'pǎo',
]);
const LATIN_WORD_REGEX = /[A-Za-zÀ-ỹüÜ]+/g;

function isPinyinToken(word: string): boolean {
  if (PINYIN_EXCLUSIVE_MARK_REGEX.test(word)) {
    return true;
  }
  const lower = word.toLowerCase();
  if (lower.includes('ü')) {
    return true;
  }
  return PINYIN_EXACT_ACUTE_GRAVE_SET.has(lower);
}

function stripPinyinFromFragment(text: string): string {
  return text.replace(LATIN_WORD_REGEX, (word) => (isPinyinToken(word) ? ' ' : word));
}

export function sanitizeVietnameseSpeechText(text: string): string {
  let s = text.normalize('NFC');
  for (const [op, phrase] of Object.entries(IDS_SPOKEN_MAP)) {
    if (s.includes(op)) {
      s = s.split(op).join(phrase);
    }
  }
  s = s
    .replace(/[◆♪★❖⚠•]/g, ' ')
    .replace(/→/g, ' thành ')
    .replace(/↔/g, ' tương ứng ')
    .replace(/\+/g, ' ghép với ')
    .replace(/=/g, ' tạo thành ')
    .replace(/·/g, ', ')
    .replace(/—/g, ', ')
    .replace(/–/g, ' đến ')
    .replace(/&/g, ' và ')
    .replace(/∅/g, 'không thanh mẫu')
    .replace(/\bvs\.?\b/gi, 'với');

  s = s.replace(/\(([^()]*)\)/g, (_, inner: string) => {
    const trimmed = inner.trim();
    const withoutCjk = trimmed.replace(CJK_REGEX, '');
    const withoutPinyin = stripPinyinFromFragment(withoutCjk);
    const remaining = withoutPinyin.replace(/[\s/,.;:?!\-_"'~]+/g, '');
    if (!remaining) {
      return '';
    }
    return ` (${stripPinyinFromFragment(trimmed)})`;
  });

  s = stripPinyinFromFragment(s.replace(CJK_REGEX, ' '))
    .replace(/\(\s*[-–—,:;/]+\s*/g, '(')
    .replace(/\s*[-–—,:;/]+\s*\)/g, ')')
    .replace(/\(\s*\)/g, '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:])\s*([,.;:])+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
}

let audioManifest: AudioManifest | null = null;
let activeAudioElement: HTMLAudioElement | null = null;
let playbackSessionId = 0;

export function setAudioManifest(manifest: AudioManifest | null): void {
  audioManifest = manifest;
}

export function getAudioManifest(): AudioManifest | null {
  return audioManifest;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerBound = false;

function hasSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!hasSpeechSynthesis()) return [];
  try {
    const synth = window.speechSynthesis;
    if (!voicesListenerBound && typeof synth.addEventListener === 'function') {
      voicesListenerBound = true;
      synth.addEventListener('voiceschanged', () => {
        try {
          cachedVoices = synth.getVoices?.() ?? [];
        } catch {
          // Ignore voice refresh errors on restricted devices
        }
      });
    }
    const fresh = synth.getVoices?.() ?? [];
    if (fresh.length > 0) {
      cachedVoices = fresh;
    }
    return cachedVoices;
  } catch {
    return [];
  }
}

export function selectMandarinVoice(
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  const norm = (lang: string) => lang.toLowerCase().replace('_', '-');
  return (
    voices.find((v) => norm(v.lang) === 'zh-cn') ??
    voices.find((v) => norm(v.lang).startsWith('zh-cn')) ??
    voices.find((v) => norm(v.lang).startsWith('zh-sg')) ??
    voices.find((v) => norm(v.lang).startsWith('zh-tw')) ??
    voices.find((v) => {
      const l = norm(v.lang);
      return l.startsWith('zh') && !l.includes('hk') && !l.includes('yue');
    }) ??
    voices.find((v) => norm(v.lang).startsWith('zh'))
  );
}

function stopActiveAudioElement(): void {
  if (!activeAudioElement) return;
  try {
    activeAudioElement.onended = null;
    activeAudioElement.onerror = null;
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
  } catch {
    // Ignore audio pause errors in restricted test environments
  }
  activeAudioElement = null;
}

export function stopSpeech(): void {
  playbackSessionId += 1;
  stopActiveAudioElement();
  if (hasSpeechSynthesis()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Safely ignore cancellation errors on restricted devices
    }
  }
}

function playPreGeneratedMp3(
  url: string,
  rate: number,
  onEnd?: () => void,
  onPlaybackFailure?: () => void,
): boolean {
  if (typeof Audio === 'undefined') {
    return false;
  }
  try {
    stopSpeech();
    const session = playbackSessionId;
    const audio = new Audio(url);
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    activeAudioElement = audio;

    let settled = false;
    const finish = (failed: boolean) => {
      if (settled || playbackSessionId !== session) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      if (failed) {
        onPlaybackFailure?.();
      }
      onEnd?.();
    };

    audio.onended = () => finish(false);
    audio.onerror = () => finish(true);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => finish(true));
      }
    } catch {
      finish(true);
    }
    return true;
  } catch {
    return false;
  }
}

function playPreGeneratedMp3Sequence(
  urls: string[],
  rate: number,
  onEnd?: () => void,
): boolean {
  if (typeof Audio === 'undefined' || urls.length === 0) {
    return false;
  }
  try {
    stopSpeech();
    const session = playbackSessionId;
    // Reuse a single HTMLAudioElement created synchronously inside the user gesture
    // so mobile Safari/iOS retains autoplay activation across chained slot clips.
    const audio = new Audio(urls[0]);
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    activeAudioElement = audio;

    const playAt = (index: number): void => {
      if (playbackSessionId !== session) return;
      if (index > 0) {
        audio.src = urls[index];
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore currentTime reset errors before metadata loads
        }
      }
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;

      let settled = false;
      const handleNext = (failed: boolean) => {
        if (settled || playbackSessionId !== session) return;
        settled = true;
        if (failed || index + 1 >= urls.length) {
          audio.onended = null;
          audio.onerror = null;
          if (activeAudioElement === audio) {
            activeAudioElement = null;
          }
          onEnd?.();
          return;
        }
        playAt(index + 1);
      };

      audio.onended = () => handleNext(false);
      audio.onerror = () => handleNext(true);

      try {
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          void playPromise.catch(() => handleNext(true));
        }
      } catch {
        handleNext(true);
      }
    };

    playAt(0);
    return true;
  } catch {
    return false;
  }
}

export function speakMandarin(
  text: string,
  rate = 1,
  onEnd?: () => void,
  pinyinNumbered?: string,
): SpeechResult {
  const normalizedText = text.normalize('NFC').trim();
  const normalizedPy = pinyinNumbered?.trim().toLowerCase();
  const mp3Url =
    (normalizedPy ? audioManifest?.syllables?.[normalizedPy] : undefined) ??
    audioManifest?.zh[normalizedText];
  if (mp3Url && playPreGeneratedMp3(mp3Url, rate, onEnd)) {
    return {
      supported: true,
      messageVi:
        rate < 1
          ? `Đang đọc chậm tiếng Trung "${normalizedText}" (${rate}x)...`
          : `Đang đọc tiếng Trung chuẩn "${normalizedText}" (${rate.toFixed(1)}x)...`,
    };
  }

  if (hasSpeechSynthesis()) {
    const zhVoice = selectMandarinVoice(getAvailableVoices());
    if (zhVoice) {
      try {
        stopSpeech();
        const session = playbackSessionId;
        const utterance = new SpeechSynthesisUtterance(normalizedText);
        utterance.lang = 'zh-CN';
        utterance.rate = rate;
        utterance.voice = zhVoice;
        if (onEnd) {
          let settled = false;
          const finish = () => {
            if (settled || playbackSessionId !== session) return;
            settled = true;
            onEnd();
          };
          utterance.onend = finish;
          utterance.onerror = finish;
        }
        window.speechSynthesis.speak(utterance);
        return {
          supported: true,
          messageVi:
            rate < 1
              ? `Đang đọc chậm tiếng Trung "${normalizedText}" (${rate}x)...`
              : `Đang đọc tiếng Trung chuẩn "${normalizedText}" (${rate.toFixed(1)}x)...`,
        };
      } catch {
        // Fall through to honest unavailable notice
      }
    }
  }

  return {
    supported: false,
    messageVi:
      'Trình duyệt hiện chưa có giọng đọc tiếng Trung cục bộ. Hãy xem phiên âm và hướng dẫn khẩu hình bên dưới.',
  };
}

export function speakMandarinSequence(
  fullText: string,
  segments: string[],
  rate = 1,
  onEnd?: () => void,
): SpeechResult {
  const normalizedFull = fullText.normalize('NFC').trim();
  const exactUrl = audioManifest?.zh[normalizedFull];
  if (exactUrl && playPreGeneratedMp3(exactUrl, rate, onEnd)) {
    return {
      supported: true,
      messageVi:
        rate < 1
          ? `Đang đọc chậm tiếng Trung "${normalizedFull}" (${rate}x)...`
          : `Đang đọc tiếng Trung chuẩn "${normalizedFull}" (${rate.toFixed(1)}x)...`,
    };
  }

  const normalizedSegments = segments
    .map((seg) => seg.normalize('NFC').trim())
    .filter((seg) => seg.length > 0);
  if (normalizedSegments.length > 0 && audioManifest) {
    const urls = normalizedSegments
      .map((seg) => audioManifest?.zh[seg])
      .filter((u): u is string => Boolean(u));
    if (
      urls.length === normalizedSegments.length &&
      playPreGeneratedMp3Sequence(urls, rate, onEnd)
    ) {
      return {
        supported: true,
        messageVi:
          rate < 1
            ? `Đang đọc chậm câu ghép tiếng Trung "${normalizedFull}" (${rate}x)...`
            : `Đang đọc câu ghép tiếng Trung "${normalizedFull}" (${rate.toFixed(1)}x)...`,
      };
    }
  }

  return speakMandarin(normalizedFull, rate, onEnd);
}

let sharedAudioCtx: AudioContext | null = null;

export function resetAudioContextForTests(): void {
  stopSpeech();
  audioManifest = null;
  sharedAudioCtx = null;
  cachedVoices = [];
  voicesListenerBound = false;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function runWithRunningContext(
  ctx: AudioContext,
  schedule: (activeCtx: AudioContext) => void,
): void {
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    void Promise.resolve(ctx.resume())
      .then(() => schedule(ctx))
      .catch(() => {
        // Ignore autoplay-blocked resume rejection safely
      });
    return;
  }
  schedule(ctx);
}

/**
 * Synthesize an authentic pitch contour chime matching Chao tone numbers
 * (55 flat, 35 rising, 214 dip-rise, 51 sharp fall, neutral soft tap).
 */
export function playToneContourSound(tone: 1 | 2 | 3 | 4 | 5): SpeechResult {
  const ctx = getAudioContext();
  const meta = TONE_META[tone];
  if (!ctx) {
    return {
      supported: false,
      messageVi: `Thiết bị chưa bật âm thanh Web Audio — hãy quan sát đường nét ${meta.labelVi} (${meta.contourCode}).`,
    };
  }

  try {
    runWithRunningContext(ctx, (activeCtx) => {
      const now = activeCtx.currentTime;
      const osc = activeCtx.createOscillator();
      const gain = activeCtx.createGain();
      osc.type = 'triangle';
      osc.connect(gain);
      gain.connect(activeCtx.destination);

      const duration = tone === 5 ? 0.16 : 0.48;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      if (tone === 1) {
        // 55: High steady pitch
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.linearRampToValueAtTime(440, now + duration);
      } else if (tone === 2) {
        // 35: Mid rising smoothly to high
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(465, now + duration);
      } else if (tone === 3) {
        // 214: Dip low then gently rise
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(205, now + duration * 0.52);
        osc.frequency.exponentialRampToValueAtTime(360, now + duration);
      } else if (tone === 4) {
        // 51: High crisp fall to low
        osc.frequency.setValueAtTime(475, now);
        osc.frequency.exponentialRampToValueAtTime(215, now + duration);
      } else {
        // 5: Short neutral gentle tap
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + duration);
      }

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
      osc.start(now);
      osc.stop(now + duration + 0.02);
    });

    return {
      supported: true,
      messageVi: `Đang phát âm cao độ ${meta.labelVi} (${meta.contourCode}).`,
    };
  } catch {
    return {
      supported: false,
      messageVi: `Không thể phát cao độ ${meta.labelVi} trên thiết bị này.`,
    };
  }
}

export function playSuccessChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    runWithRunningContext(ctx, (activeCtx) => {
      const now = activeCtx.currentTime;
      const notes = [523.25, 659.25]; // C5 -> E5 gentle jade chime
      notes.forEach((freq, idx) => {
        const osc = activeCtx.createOscillator();
        const gain = activeCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.001, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.1, now + idx * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.24);
        osc.connect(gain);
        gain.connect(activeCtx.destination);
        osc.onended = () => {
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.26);
      });
    });
  } catch {
    // Silent fallback
  }
}

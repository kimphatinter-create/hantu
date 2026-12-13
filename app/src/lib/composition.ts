import type {
  BoostVocabEntry,
  ComponentEntry,
  ComponentRole,
  ExpansionVocabEntry,
  HanziEntry,
} from '../types/hanzi';

export function splitUnicodeChars(input: string): string[] {
  return Array.from(input);
}

export interface RoleVisualStyle {
  badgeText: string;
  shortTag: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  iconSymbol: string;
}

export const COMPONENT_ROLE_STYLES: Record<ComponentRole, RoleVisualStyle> = {
  semantic: {
    badgeText: 'Nghĩa phù · Mảnh gợi nghĩa',
    shortTag: 'Gợi NGHĨA',
    bgClass: 'bg-[#E6F4F1]',
    borderClass: 'border-[#0F766E]',
    textClass: 'text-[#0F766E]',
    iconSymbol: '◆',
  },
  phonetic: {
    badgeText: 'Thanh phù · Mảnh gợi âm',
    shortTag: 'Gợi ÂM',
    bgClass: 'bg-[#FFF1E6]',
    borderClass: 'border-[#C2410C]',
    textClass: 'text-[#C2410C]',
    iconSymbol: '♪',
  },
  iconic: {
    badgeText: 'Tượng hình · Hình vẽ gốc',
    shortTag: 'Hình vẽ gốc',
    bgClass: 'bg-[#FEF2F2]',
    borderClass: 'border-[#B91C1C]',
    textClass: 'text-[#B91C1C]',
    iconSymbol: '☀',
  },
  distinguishing: {
    badgeText: 'Nét phân biệt',
    shortTag: 'Phân biệt',
    bgClass: 'bg-[#F2EAE0]',
    borderClass: 'border-[#78716C]',
    textClass: 'text-[#57534E]',
    iconSymbol: '•',
  },
  corrupted: {
    badgeText: 'Biến dạng Lệ biến',
    shortTag: 'Biến nét cổ',
    bgClass: 'bg-[#FFFBEB]',
    borderClass: 'border-[#B45309]',
    textClass: 'text-[#B45309]',
    iconSymbol: '↺',
  },
};

export interface CompositionRecipe {
  leftSymbol: string;
  rightSymbol: string;
  entry: HanziEntry;
}

/**
 * Derive interactive 2-piece composition recipes directly from curated Hanzi entries
 * whose structure has two explicit visual pieces (e.g. 日+月=明, 亻+木=休, 氵+青=清, 日+青=晴).
 */
export function buildCompositionRecipes(entries: HanziEntry[]): CompositionRecipe[] {
  const recipes: CompositionRecipe[] = [];
  for (const entry of entries) {
    if (entry.structure.components.length === 2) {
      const [first, second] = entry.structure.components;
      // Only include clean teaching combinations where neither part is a corrupted modern glyph
      if (first.role !== 'corrupted' && second.role !== 'corrupted') {
        recipes.push({
          leftSymbol: first.symbol,
          rightSymbol: second.symbol,
          entry,
        });
      }
    }
  }
  return recipes;
}

/**
 * Derive 2-piece composition recipes for Chặng 2–4 characters that have
 * genuine semantic_part + phonetic_part pairs.
 */
export function buildExtendedCompositionRecipes(
  boostVocab: BoostVocabEntry[],
  expansionVocab: ExpansionVocabEntry[],
  excludeChars: Set<string> = new Set(),
): CompositionRecipe[] {
  const recipes: CompositionRecipe[] = [];
  const seenChars = new Set<string>(excludeChars);
  const seenPairs = new Set<string>();

  for (const item of [...boostVocab, ...expansionVocab]) {
    if (seenChars.has(item.char)) continue;
    const sem = item.semantic_part?.trim() ?? '';
    const phon = item.phonetic_part?.trim() ?? '';
    if (!sem || !phon || sem === phon) continue;
    if (Array.from(sem).length !== 1 || Array.from(phon).length !== 1) continue;

    const pairKey = `${sem}|${phon}`;
    if (seenPairs.has(pairKey)) continue;
    seenChars.add(item.char);
    seenPairs.add(pairKey);

    const layoutVi = item.layout_vi || 'Ghép Hình thanh';
    const adaptedEntry: HanziEntry = {
      char: item.char,
      traditional: item.traditional,
      hsk_level: item.hsk_level,
      meaning_vi_short: item.meaning_vi,
      pronunciation: {
        pinyin: item.pinyin,
        pinyin_numbered: item.pinyin_numbered,
        tone: item.tone,
        initial: item.initial,
        final: item.final,
        han_viet: item.han_viet,
        han_viet_example_vi: item.compounds[0]
          ? `${item.compounds[0].word} (${item.compounds[0].meaning_vi})`
          : '',
        vietnamese_pronunciation_tip: item.tip_vi,
        ytenx_sound_bridge: '',
      },
      etymology: {
        luc_thu: 'hinh_thanh',
        luc_thu_label_vi: item.etymology?.luc_thu_label_vi ?? 'Hình thanh · Mảnh nghĩa + Mảnh âm',
        original_meaning_vi: item.etymology?.original_meaning_vi ?? item.meaning_vi,
        meaning_evolution_vi: item.etymology?.meaning_evolution_vi ?? item.tip_vi,
        story_vi: item.etymology_compact ?? item.tip_vi,
        mnemonic_vi: null,
        evolution_stages: [],
        sources: [],
        verification_status: item.etymology?.verification_status ?? 'needs_review',
      },
      structure: {
        ids: item.ids ?? '',
        layout_vi: layoutVi,
        radical_kangxi: {
          symbol: item.radical ?? sem,
          index: 0,
          name_vi: item.radical ?? sem,
        },
        components: [
          {
            symbol: sem,
            role: 'semantic',
            role_label_vi: 'Nghĩa phù · Mảnh gợi nghĩa',
            meaning_or_sound_vi: `Gợi ý nghĩa cho chữ ${item.char}`,
          },
          {
            symbol: phon,
            role: 'phonetic',
            role_label_vi: 'Thanh phù · Mảnh gợi âm',
            meaning_or_sound_vi: `Gợi âm đọc ${item.pinyin}`,
          },
        ],
        phonetic_series_id: null,
        phonetic_family_examples: [],
        composition_formula_vi: `${layoutVi}: ${sem} (Nghĩa phù) + ${phon} (Thanh phù) → ${item.char} (${item.pinyin} · ${item.meaning_vi})`,
        compound_words: item.compounds.map((cw) => ({
          word: cw.word,
          pinyin: cw.pinyin,
          han_viet: item.han_viet,
          meaning_vi: cw.meaning_vi,
          breakdown_vi: '',
        })),
        confusable_chars: [],
      },
      writing: {
        stroke_count: item.stroke_count,
        stroke_order_rules_vi: '',
        hanzi_writer_compatible: true,
        makemeahanzi_source: true,
      },
    };

    recipes.push({
      leftSymbol: sem,
      rightSymbol: phon,
      entry: adaptedEntry,
    });
  }

  return recipes;
}

export function matchCompositionRecipe(
  recipes: CompositionRecipe[],
  pieceA: string | null,
  pieceB: string | null,
): CompositionRecipe | null {
  if (!pieceA || !pieceB) {
    return null;
  }
  const exact = recipes.find(
    (r) => r.leftSymbol === pieceA && r.rightSymbol === pieceB,
  );
  if (exact) {
    return exact;
  }
  return (
    recipes.find(
      (r) => r.leftSymbol === pieceB && r.rightSymbol === pieceA,
    ) ?? null
  );
}

/**
 * Resolve a component symbol (or one of its curated variants, e.g. 人 → 亻, 水 → 氵)
 * to a symbol that actually participates in at least one composition recipe.
 */
export function resolveComposableSymbol(
  symbol: string,
  componentMeta: ComponentEntry | null,
  composableSymbols: Set<string>,
): string | null {
  if (composableSymbols.has(symbol)) {
    return symbol;
  }
  if (!componentMeta) {
    return null;
  }
  if (composableSymbols.has(componentMeta.symbol)) {
    return componentMeta.symbol;
  }
  for (const variant of componentMeta.variants) {
    if (composableSymbols.has(variant)) {
      return variant;
    }
  }
  return null;
}

/**
 * Resolve a component symbol (such as 亻, 氵, 龶) back to a standalone practiceable character
 * in the active dataset (such as 人, 水, 生), excluding the current character itself.
 */
export function resolvePracticeBaseChar(
  symbol: string,
  currentChar: string,
  components: ComponentEntry[],
  availableChars: Set<string>,
): string | null {
  if (symbol !== currentChar && availableChars.has(symbol)) {
    return symbol;
  }
  const meta = components.find((c) => c.symbol === symbol || c.variants.includes(symbol));
  if (!meta) {
    return null;
  }
  const candidates = [meta.symbol, ...meta.variants];
  for (const cand of candidates) {
    if (cand !== currentChar && availableChars.has(cand)) {
      return cand;
    }
  }
  return null;
}

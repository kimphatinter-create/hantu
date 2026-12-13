import type { HanziEntry } from '../types/hanzi';
import { sanitizeVietnameseSpeechText } from './tones';

export interface GoldenStrokeRule {
  id:
    | 'ngang_truoc_so_sau'
    | 'phay_truoc_mac_sau'
    | 'tren_truoc_duoi_sau'
    | 'trai_truoc_phai_sau'
    | 'ngoai_truoc_trong_sau'
    | 'vao_truoc_dong_sau'
    | 'giua_truoc_hai_ben_sau';
  order: number;
  titleVi: string;
  zhLabel: string;
  explanationVi: string;
  exampleChars: string[];
}

export const SEVEN_STROKE_RULES: GoldenStrokeRule[] = [
  {
    id: 'ngang_truoc_so_sau',
    order: 1,
    titleVi: 'Ngang trước, sổ sau',
    zhLabel: '先横后竖',
    explanationVi: 'Khi nét ngang và nét sổ cắt nhau, luôn kéo nét ngang trước rồi mới kéo nét sổ dọc.',
    exampleChars: ['木', '青', '林'],
  },
  {
    id: 'phay_truoc_mac_sau',
    order: 2,
    titleVi: 'Phẩy trước, mác sau',
    zhLabel: '先撇后捺',
    explanationVi: 'Nét xiên sang trái (phẩy 丿) luôn viết trước nét xiên sang phải (mác ㇏).',
    exampleChars: ['木', '水', '休'],
  },
  {
    id: 'tren_truoc_duoi_sau',
    order: 3,
    titleVi: 'Trên trước, dưới sau',
    zhLabel: '从上到下',
    explanationVi: 'Các tầng nét hoặc bộ kiện xếp chồng dọc luôn viết từ trên xuống dưới.',
    exampleChars: ['青', '日', '好'],
  },
  {
    id: 'trai_truoc_phai_sau',
    order: 4,
    titleVi: 'Trái trước, phải sau',
    zhLabel: '从左到右',
    explanationVi: 'Với chữ ghép ngang (⿰), viết trọn bộ kiện bên trái rồi mới sang bộ kiện bên phải.',
    exampleChars: ['明', '清', '晴', '抱'],
  },
  {
    id: 'ngoai_truoc_trong_sau',
    order: 5,
    titleVi: 'Ngoài trước, trong sau',
    zhLabel: '从外到内',
    explanationVi: 'Gặp chữ có vỏ bao quanh (như 包 ⿹勹巳 hay khung chữ 日), dựng khung ngoài trước rồi mới điền phần lõi.',
    exampleChars: ['包', '泡', '跑', '日'],
  },
  {
    id: 'vao_truoc_dong_sau',
    order: 6,
    titleVi: 'Vào trước, đóng sau',
    zhLabel: '先里头后封口',
    explanationVi: 'Với khung kín (như 日, 巳), viết hết các nét bên trong rồi mới kéo nét ngang đáy khóa khung lại.',
    exampleChars: ['日', '明', '晴', '包'],
  },
  {
    id: 'giua_truoc_hai_ben_sau',
    order: 7,
    titleVi: 'Giữa trước, hai bên sau',
    zhLabel: '先中间后两边',
    explanationVi: 'Chữ đối xứng trục giữa (như 水, 小) viết nét trục giữa trước rồi mới viết hai bên trái-phải.',
    exampleChars: ['水', '情'],
  },
];

const RULE_BY_ID = new Map<string, GoldenStrokeRule>(
  SEVEN_STROKE_RULES.map((rule) => [rule.id, rule]),
);

export function getAppliedWritingRules(entry: HanziEntry): GoldenStrokeRule[] {
  const ids = entry.writing.applied_rule_ids ?? [];
  const matched = ids
    .map((id) => RULE_BY_ID.get(id))
    .filter((r): r is GoldenStrokeRule => Boolean(r));
  if (matched.length > 0) {
    return matched;
  }
  return [SEVEN_STROKE_RULES[2], SEVEN_STROKE_RULES[3]];
}

export function buildWritingMethodSummaryVi(entry: HanziEntry): string {
  const rules = getAppliedWritingRules(entry)
    .map((r) => `Quy tắc ${r.order}: ${r.titleVi}`)
    .join('. ');
  const parts = entry.structure.components
    .map((c, idx) => {
      const indices = c.stroke_indices;
      const range =
        indices && indices.length > 0
          ? `từ nét ${indices[0] + 1} đến nét ${indices[indices.length - 1] + 1}`
          : '';
      return `Khối ${idx + 1}: ${c.meaning_or_sound_vi} ${range}`.trim();
    })
    .join('; ');
  return sanitizeVietnameseSpeechText(
    `Cách viết chữ ${entry.pronunciation.han_viet} (${entry.writing.stroke_count} nét) theo bộ kiện: ${parts}. Áp dụng ${rules}. ${entry.writing.stroke_order_rules_vi}`,
  );
}

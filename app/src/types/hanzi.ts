export type LucThuType =
  | 'tuong_hinh'
  | 'chi_su'
  | 'hoi_y'
  | 'hinh_thanh'
  | 'chuyen_chu'
  | 'gia_ta';

export type ComponentRole =
  | 'semantic'
  | 'phonetic'
  | 'iconic'
  | 'distinguishing'
  | 'corrupted';

export type EvolutionStageKey =
  | 'giap_cot'
  | 'kim_van'
  | 'tieu_trien'
  | 'le_thu'
  | 'khai_thu';

export interface EvolutionStage {
  stage: EvolutionStageKey;
  label_vi: string;
  dynasty_vi: string;
  available: boolean;
  glyph_ref: string | null;
  note_vi: string;
}

export interface HanziComponentRef {
  symbol: string;
  role: ComponentRole;
  role_label_vi: string;
  meaning_or_sound_vi: string;
  stroke_indices?: number[];
}

export interface CompoundWord {
  word: string;
  pinyin: string;
  han_viet: string;
  meaning_vi: string;
  breakdown_vi: string;
  false_friend_warning_vi?: string | null;
}

export interface HanziLearningStage {
  stage_id: string;
  lesson_id: string;
  day?: number;
  prerequisites: string[];
}

export interface DailyDialogue {
  zh: string;
  pinyin: string;
  meaning_vi: string;
  note_vi: string;
}

export interface CurriculumWeek {
  week: number;
  stage_id: string;
  day_range: [number, number];
  badge_vi: string;
  title_vi: string;
  goal_vi: string;
}

export interface CurriculumDay {
  day: number;
  week: number;
  stage_id: string;
  title_vi: string;
  theme_vi: string;
  goal_vi: string;
  method_guide_vi: string;
  chars: string[];
  dialogues: DailyDialogue[];
}

export interface HanziManifest {
  schema_version: string;
  title_vi: string;
  description_vi: string;
  total_characters: number;
  total_days: number;
  chunks: string[];
  weeks: CurriculumWeek[];
  days: CurriculumDay[];
}

export interface ExampleSentence {
  zh: string;
  pinyin: string;
  meaning_vi: string;
  grammar_note_vi: string;
}

export interface HanziUsageGuide {
  part_of_speech_vi: string;
  usage_notes_vi: string;
  example_sentences: ExampleSentence[];
}

export interface PolyphoneReading {
  pinyin: string;
  pinyin_numbered: string;
  tone: 1 | 2 | 3 | 4 | 5;
  han_viet: string;
  meaning_vi: string;
  example_word: string;
  example_pinyin: string;
  example_meaning_vi: string;
}

export interface HanziEntry {
  char: string;
  traditional: string;
  hsk_level: number;
  meaning_vi_short: string;
  learning_stage?: HanziLearningStage;
  usage?: HanziUsageGuide;
  readings?: PolyphoneReading[];
  pronunciation: {
    pinyin: string;
    pinyin_numbered: string;
    tone: 1 | 2 | 3 | 4 | 5;
    initial: string;
    final: string;
    han_viet: string;
    han_viet_example_vi: string;
    vietnamese_pronunciation_tip: string;
    ytenx_sound_bridge: string;
  };
  etymology: {
    luc_thu: LucThuType;
    luc_thu_label_vi: string;
    original_meaning_vi: string;
    meaning_evolution_vi: string;
    story_vi: string;
    mnemonic_vi: string | null;
    evolution_stages: EvolutionStage[];
    sources: string[];
    verification_status: 'verified' | 'cross_checked' | 'needs_review' | 'ai_drafted';
  };
  structure: {
    ids: string;
    layout_vi: string;
    radical_kangxi: {
      symbol: string;
      index: number;
      name_vi: string;
    };
    components: HanziComponentRef[];
    phonetic_series_id: string | null;
    phonetic_family_examples: string[];
    composition_formula_vi: string;
    formula_short_vi?: string;
    composition_method_vi?: string;
    compound_words: CompoundWord[];
    confusable_chars: string[];
  };
  writing: {
    stroke_count: number;
    stroke_order_rules_vi: string;
    applied_rule_ids?: string[];
    hanzi_writer_compatible: boolean;
    makemeahanzi_source: boolean;
  };
}

export type ComponentCategory =
  | 'nature'
  | 'human_body'
  | 'life_tools'
  | 'animals'
  | 'structure'
  | 'phonetic_series';

export interface ComponentEntry {
  symbol: string;
  variants: string[];
  name_vi: string;
  core_meaning_vi: string;
  is_kangxi_radical: boolean;
  kangxi_radical_index: number | null;
  primary_roles: ('semantic' | 'phonetic' | 'iconic')[];
  dong_chinese_rank: number | null;
  category?: ComponentCategory;
  origin_image_vi: string;
  example_chars: string[];
  sources: string[];
}

export interface OpenSourceAttribution {
  id: string;
  name: string;
  category: string;
  tier: string;
  url: string;
  license: string;
  requires_cross_verification: boolean;
  cross_verify_with?: string[];
  coverage: string;
  pillars: string[];
  vietnamese_use_case: string;
}

export interface TonePairItem {
  pair_code: string;
  word: string;
  pinyin: string;
  han_viet: string;
  meaning_vi: string;
  tip_vi: string;
}

export interface SandhiExample {
  word: string;
  written_pinyin: string;
  spoken_pinyin: string;
  meaning_vi: string;
}

export interface SandhiRule {
  id: string;
  title_vi: string;
  rule_vi: string;
  examples: SandhiExample[];
}

export interface InitialItem {
  symbol: string;
  sample_char: string;
  sample_pinyin: string;
  mouth_tip_vi: string;
  vn_trap_vi: string;
}

export interface InitialsGroup {
  id: string;
  title_vi: string;
  summary_vi: string;
  items: InitialItem[];
}

export interface FinalItem {
  symbol: string;
  sample_char: string;
  sample_pinyin: string;
  tip_vi: string;
}

export interface FinalsGroup {
  id: string;
  title_vi: string;
  items: FinalItem[];
}

export interface SpellingTrap {
  id: string;
  title_vi: string;
  rule_vi: string;
}

export interface YtenxBridgeRule {
  ytenx: string;
  mandarin: string;
  han_viet: string;
  examples: string;
}

export interface SightToSoundPositionRule {
  ids_pattern: string;
  label_vi: string;
  rule_vi: string;
  examples: string[];
}

export interface SightToSoundTier {
  tier: 1 | 2 | 3;
  badge_vi: string;
  rule_vi: string;
  examples_vi: string;
}

export interface SightToSoundQuizItem {
  char: string;
  meaning_vi: string;
  han_viet: string;
  semantic_component: string;
  phonetic_component: string;
  phonetic_hint_vi: string;
  options: string[];
  correct_pinyin: string;
  tier: 1 | 2 | 3;
  explanation_vi: string;
}

export interface PhoneticsCurriculum {
  schema_version: string;
  description: string;
  tone_pairs: TonePairItem[];
  sandhi_rules: SandhiRule[];
  initials_groups: InitialsGroup[];
  finals_groups: FinalsGroup[];
  spelling_traps: SpellingTrap[];
  ytenx_bridges: YtenxBridgeRule[];
  sight_to_sound: {
    position_rules: SightToSoundPositionRule[];
    reliability_tiers: SightToSoundTier[];
    non_phonetic_guide: {
      title_vi: string;
      description_vi: string;
      examples: { char: string; pinyin: string; han_viet: string; bridge_vi: string }[];
    };
    guess_quiz: SightToSoundQuizItem[];
  };
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type AppRoute =
  | 'home'
  | 'studio'
  | 'composer'
  | 'boost'
  | 'phonetics'
  | 'components'
  | 'typing';

export type TypingScheme = 'quanpin' | 'xiaohe';

export interface TypingAltReading {
  p: string;
  k: string;
  i: string;
  f: string;
  t: number;
  x: string;
}

export interface TypingCharEntry {
  c: string;
  p: string;
  k: string;
  i: string;
  f: string;
  t: number;
  x: string;
  hv: string;
  m: string;
  w: 1 | 2 | 3 | 4;
  s: number;
  a?: TypingAltReading[];
}

export type TypingCompoundTuple = [
  word: string,
  plain: string,
  xiaohe: string,
  pinyinDisplay: string,
  meaningVi: string,
];

export type TypingSentenceTuple = [
  zh: string,
  plainJoined: string,
  xiaoheJoined: string,
  pinyinDisplay: string,
  meaningVi: string,
];

export interface TypingIndexDataset {
  schema_version: string;
  total_chars: number;
  v_warmup: string[];
  chars: TypingCharEntry[];
  meaning_groups: Record<string, string>;
  compounds: TypingCompoundTuple[];
  sentences: TypingSentenceTuple[];
}

export interface HandwritingIndexDataset {
  schema_version: string;
  total_chars: number;
  entries: Record<string, string>;
}

export type StudioPillarTab = 'etymology' | 'composition' | 'phonetics' | 'writing';

export interface BoostCompoundItem {
  word: string;
  pinyin: string;
  meaning_vi: string;
}

export interface BoostExampleSentence {
  zh: string;
  pinyin: string;
  meaning_vi: string;
}

export interface CompactEtymology {
  luc_thu: string;
  luc_thu_label_vi: string;
  original_meaning_vi: string;
  meaning_evolution_vi: string;
  verification_status: 'verified' | 'cross_checked' | 'needs_review' | 'ai_drafted';
}

export interface BoostVocabEntry {
  char: string;
  traditional: string;
  topic_id: string;
  hsk_level: number;
  pinyin: string;
  pinyin_numbered: string;
  tone: 1 | 2 | 3 | 4 | 5;
  initial: string;
  final: string;
  han_viet: string;
  meaning_vi: string;
  stroke_count: number;
  radical?: string;
  ids?: string;
  layout_vi?: string;
  semantic_part?: string | null;
  phonetic_part?: string | null;
  etymology?: CompactEtymology;
  etymology_compact?: string;
  readings?: PolyphoneReading[];
  compounds: BoostCompoundItem[];
  example: BoostExampleSentence;
  tip_vi: string;
}

export interface BoostTopicSummary {
  id: string;
  order: number;
  badge_vi: string;
  title_vi: string;
  goal_vi: string;
  char_count: number;
  chars: string[];
}

export interface BoostManifest {
  schema_version: string;
  title_vi: string;
  description_vi: string;
  core_characters: number;
  boost_characters: number;
  combined_live_characters: number;
  vocab_chunks: string[];
  sentence_builder_data: string;
  topics: BoostTopicSummary[];
}

export interface FormulaSlotOption {
  zh: string;
  pinyin: string;
  gloss_vi: string;
  han_viet: string;
  usage_note_vi?: string;
  auto_select?: Record<string, number>;
}

export interface FormulaSlot {
  id: string;
  label_vi: string;
  color: 'red' | 'amber' | 'teal' | 'slate' | 'ink';
  optional_label_vi?: string;
  options: FormulaSlotOption[];
}

export interface FormulaCompareItem {
  term_zh: string;
  pinyin: string;
  meaning_vi: string;
  usage_vi: string;
  example_zh: string;
  example_vi: string;
}

export interface FormulaTransformExamples {
  affirmative_zh: string;
  affirmative_py: string;
  affirmative_vi: string;
  negative_zh: string;
  negative_py: string;
  negative_vi: string;
  question_zh: string;
  question_py: string;
  question_vi: string;
}

export interface SentenceFormula {
  id: string;
  order: number;
  wave?: number;
  category?: 'basic' | 'neg_question' | 'tense' | 'advanced';
  badge_vi: string;
  title_vi: string;
  pattern_vi: string;
  summary_vi: string;
  when_to_use_vi?: string[];
  guide_steps_vi?: string[];
  vietnamese_order?: number[];
  compare_table?: FormulaCompareItem[];
  transform_examples?: FormulaTransformExamples;
  trap_wrong_zh: string;
  trap_wrong_why_vi: string;
  trap_right_zh: string;
  trap_right_vi: string;
  slots: FormulaSlot[];
}

export interface ScrambleDrill {
  id: string;
  wave?: number;
  category_vi: string;
  prompt_vi: string;
  target_zh: string;
  pinyin: string;
  tokens: string[];
  shuffled: string[];
  why_vi: string;
}

export interface SurvivalPhrase {
  zh: string;
  pinyin: string;
  literal_glue_vi: string;
  meaning_vi: string;
  avoid_mistake_vi: string;
}

export interface SurvivalScenario {
  id: string;
  wave?: number;
  title_vi: string;
  badge_vi: string;
  phrases: SurvivalPhrase[];
}

export interface FluencyPaceProfile {
  id: string;
  label_vi: string;
  chars_per_day: number;
  minutes_per_day: string;
  description_vi: string;
}

export interface FluencyStage {
  id: string;
  tier: number;
  badge_vi: string;
  title_vi: string;
  target_chars: number;
  cumulative_chars: number;
  hsk_band: string;
  coverage_pct: number;
  status: 'live' | 'planned';
  skills_unlocked_vi: string[];
  app_location_vi: string;
}

export interface VietnameseCoreGrammarRule {
  id: string;
  title_vi: string;
  formula_vi: string;
  wrong_vi: string;
  right_zh: string;
  right_py: string;
  right_vi: string;
}

export interface FluencyRoadmap {
  title_vi: string;
  summary_vi: string;
  pace_profiles: FluencyPaceProfile[];
  stages: FluencyStage[];
  vietnamese_core_rules: VietnameseCoreGrammarRule[];
}

export interface SentenceBuilderDataset {
  schema_version: string;
  roadmap: FluencyRoadmap;
  formulas: SentenceFormula[];
  scramble_drills: ScrambleDrill[];
  scenarios: SurvivalScenario[];
}

export interface BoostDatasetBundle {
  manifest: BoostManifest | null;
  vocab: BoostVocabEntry[];
  topics: BoostTopicSummary[];
  sentenceBuilder: SentenceBuilderDataset | null;
}

export type RoadmapStageNumber = 1 | 2 | 3 | 4;

export interface ExpansionVocabEntry {
  char: string;
  traditional: string;
  wave: 3 | 4;
  topic_id: string;
  hsk_level: number;
  pinyin: string;
  pinyin_numbered: string;
  tone: 1 | 2 | 3 | 4 | 5;
  initial: string;
  final: string;
  han_viet: string;
  meaning_vi: string;
  stroke_count: number;
  radical: string;
  ids: string;
  layout_vi: string;
  semantic_part: string | null;
  phonetic_part: string | null;
  etymology?: CompactEtymology;
  etymology_compact?: string;
  readings?: PolyphoneReading[];
  compounds: BoostCompoundItem[];
  example?: BoostExampleSentence;
  tip_vi: string;
}

export interface ExpansionTopicSummary {
  id: string;
  wave: 3 | 4;
  order: number;
  badge_vi: string;
  title_vi: string;
  goal_vi: string;
  char_count: number;
  chars: string[];
}

export interface ExpansionWaveSummary {
  wave: 3 | 4;
  id: string;
  badge_vi: string;
  title_vi: string;
  goal_vi: string;
  char_count: number;
  cumulative_chars: number;
  coverage_pct: number;
  chunks: string[];
  topics: ExpansionTopicSummary[];
}

export interface ExpansionManifest {
  schema_version: string;
  title_vi: string;
  description_vi: string;
  core_characters: number;
  wave2_characters: number;
  wave3_characters: number;
  wave4_characters: number;
  total_roadmap_characters: number;
  practice_data: string;
  waves: ExpansionWaveSummary[];
}

export interface ExpansionPracticeDataset {
  schema_version: string;
  formulas: SentenceFormula[];
  scramble_drills: ScrambleDrill[];
  scenarios: SurvivalScenario[];
}

export interface ExpansionDatasetBundle {
  manifest: ExpansionManifest | null;
  practice: ExpansionPracticeDataset | null;
  wave3Vocab: ExpansionVocabEntry[];
  wave4Vocab: ExpansionVocabEntry[];
}

export interface SrsProgressItem {
  char: string;
  mastered: boolean;
  writingCompleted: boolean;
  composedCount: number;
  lastStudiedAt: string;
  easeFactor?: number;
  intervalDays?: number;
  repetitions?: number;
  lapses?: number;
  dueAt?: string;
  lastRating?: ReviewRating;
}

export interface AudioManifest {
  schema_version: string;
  voices: {
    vi?: string;
    zh: string;
  };
  vi: Record<string, string>;
  zh: Record<string, string>;
  syllables?: Record<string, string>;
}

export type SrsProgressMap = Record<string, SrsProgressItem>;

export type AncientStageKey = 'giap_cot' | 'kim_van' | 'tieu_trien' | 'le_thu' | 'so_gian';

export interface AncientGlyphStageAsset {
  asset_type: 'archaeological_tracing_svg' | 'historical_script_svg' | 'open_historical_font';
  asset_url: string;
  source_id: string;
  artifact_ref: string;
  license: string;
  verified_at: string;
}

export interface AncientGlyphManifest {
  schema_version: string;
  generated_at_utc: string;
  source_summary_vi: string;
  total_characters: number;
  total_stage_assets: number;
  glyphs: Record<string, Partial<Record<AncientStageKey, AncientGlyphStageAsset>>>;
}

export type ComponentPosition =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'enclosing'
  | 'inside'
  | 'mixed';

export type SoundSimilarity = 'exact' | 'tone_diff' | 'near_sound' | 'drifted';

export interface PhoneticSeriesMember {
  char: string;
  pinyin: string;
  han_viet: string;
  meaning_vi: string;
  semantic_radical: string;
  semantic_hint_vi: string;
  semantic_role_vi?: string;
  ids_layout?: string;
  semantic_position?: ComponentPosition;
  phonetic_position?: ComponentPosition;
  sound_similarity?: SoundSimilarity;
  note_vi?: string;
  wave: 1 | 2 | 3 | 4;
  hsk_level: number;
}

export interface PhoneticSeriesEntry {
  series_id: string;
  phonetic_stem: string;
  stem_pinyin: string;
  stem_han_viet: string;
  stem_meaning_vi: string;
  sound_pattern_vi: string;
  hsk_min?: number;
  hsk_max?: number;
  easy_count?: number;
  similarity_counts?: Record<SoundSimilarity, number>;
  members: PhoneticSeriesMember[];
}

export interface PhoneticSeriesIndexEntry {
  series_id: string;
  phonetic_stem: string;
  stem_pinyin: string;
  stem_han_viet: string;
  stem_meaning_vi: string;
  sound_pattern_vi: string;
  hsk_min: number;
  hsk_max: number;
  easy_count: number;
  member_count: number;
  similarity_counts: Record<SoundSimilarity, number>;
  chunk_index: number;
  member_chars: string[];
}

export interface PhoneticSeriesManifest {
  schema_version: string;
  total_series: number;
  total_members: number;
  similarity_totals?: Record<SoundSimilarity, number>;
  chunks: string[];
  series_index: PhoneticSeriesIndexEntry[];
  char_to_series: Record<string, { series_id: string; chunk_index: number }>;
}

export interface PhoneticSeriesChunk {
  schema_version: string;
  chunk_index: number;
  total_series: number;
  series: PhoneticSeriesEntry[];
}

export interface PhoneticSeriesNetwork {
  schema_version: string;
  total_series: number;
  total_members: number;
  similarity_totals?: Record<SoundSimilarity, number>;
  series: PhoneticSeriesEntry[];
}

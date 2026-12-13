import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(appRoot, 'node_modules', 'hanzi-writer-data');
const dataDir = path.join(appRoot, 'public', 'data');
const destDir = path.join(appRoot, 'dist', 'data', 'strokes');

if (!fs.existsSync(srcDir)) {
  throw new Error(`[copy-strokes] Missing hanzi-writer-data directory at ${srcDir}`);
}

const strokeColorsPath = path.join(dataDir, 'stroke_colors.json');
let strokeColors = {};
if (fs.existsSync(strokeColorsPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(strokeColorsPath, 'utf8'));
    strokeColors = parsed.entries ?? {};
  } catch {
    strokeColors = {};
  }
}

const TARGET_PREFIXES = [
  'hanzi_chunk_',
  'boost_vocab_chunk_',
  'wave3_chunk_',
  'wave4_chunk_',
];
const TARGET_EXACT = new Set([
  'sentence_builder.json',
  'expansion_practice.json',
  'components_core.json',
]);

const cjkChars = new Set();
const CJK_REGEX = /[\u4e00-\u9fff]/g;

for (const fileName of fs.readdirSync(dataDir)) {
  if (!fileName.endsWith('.json')) continue;
  const matches =
    TARGET_EXACT.has(fileName) || TARGET_PREFIXES.some((prefix) => fileName.startsWith(prefix));
  if (!matches) continue;

  const content = fs.readFileSync(path.join(dataDir, fileName), 'utf8');
  for (const match of content.matchAll(CJK_REGEX)) {
    cjkChars.add(match[0]);
  }
}

fs.mkdirSync(destDir, { recursive: true });

let copied = 0;
let existing = 0;
let mergedColors = 0;
const publicStrokesDir = path.join(dataDir, 'strokes');
for (const char of cjkChars) {
  const enrichedSrc = path.join(publicStrokesDir, `${char}.json`);
  const pkgSrc = path.join(srcDir, `${char}.json`);
  const destFile = path.join(destDir, `${char}.json`);

  if (fs.existsSync(enrichedSrc)) {
    fs.copyFileSync(enrichedSrc, destFile);
    copied += 1;
    continue;
  }
  if (!fs.existsSync(pkgSrc)) continue;

  const colorMeta = strokeColors[char];
  if (colorMeta) {
    const baseData = JSON.parse(fs.readFileSync(pkgSrc, 'utf8'));
    if (colorMeta.s) baseData.semanticStrokes = colorMeta.s;
    if (colorMeta.p) baseData.phoneticStrokes = colorMeta.p;
    if (colorMeta.sp) baseData.semanticPart = colorMeta.sp;
    if (colorMeta.pp) baseData.phoneticPart = colorMeta.pp;
    fs.writeFileSync(destFile, JSON.stringify(baseData), 'utf8');
    copied += 1;
    mergedColors += 1;
    continue;
  }

  if (fs.existsSync(destFile)) {
    existing += 1;
    continue;
  }
  fs.copyFileSync(pkgSrc, destFile);
  copied += 1;
}

console.log(
  `[copy-strokes] Verified ${copied + existing} stroke JSONs (${copied} copied, ${mergedColors} color-merged, ${existing} existing) into dist/data/strokes/ from ${cjkChars.size} unique CJK characters.`,
);

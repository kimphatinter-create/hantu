# Design System: Hán Tự Gốc — Học Tiếng Trung Cho Người Việt

**Stitch Project ID:** `17209563000941501847` (`projects/17209563000941501847`)
**Target Platform:** Web Responsive (`1280px` Desktop & `375px` Mobile) deployed on Vercel

## 1. Visual Theme & Atmosphere

Warm, serene, and intellectually inviting — modeled after **modern Xuan paper study notes ("Sổ tay Giấy Tuyên & Mực Nho")** paired with crisp editorial clarity. Surfaces breathe with generous warm ivory paper (`#FAF6EE`), deep ink typography (`#1C1917`), and disciplined splashes of **Cinnabar Seal Red (`#B91C1C`)**, **Jade Semantic Green (`#0F766E`)**, and **Warm Amber Phonetic Ochre (`#C2410C`)**.

Every screen obeys the **Simple-First Vietnamese Learning Rule (Rule 01)**:
- **Maximum 3 layers of disclosure** on any Character Studio view so a Vietnamese beginner grasps a new Hanzi in **30–60 seconds**.
- **Zero visual clutter**: no generic SaaS dashboards, no dense dictionaries on first load, and only **1 Primary CTA** per view.
- **Pedagogical color coding is never color-only**: every semantic/phonetic tag and every Mandarin tone color always carries a plain Vietnamese text label and typographic symbol for colorblind accessibility.

## 2. Color Palette & Roles

### Primary Foundation (Paper & Ink)
- **Warm Xuan Paper (`#FAF6EE`)**: Primary full-page canvas background that reduces glare during 5–15 minute study sessions.
- **Crisp Study Card (`#FFFFFF`)**: Elevated card surface for the 4-Pillar Character Studio, Writing Pad (`田` grid), and Component Builder tiles.
- **Soft Parchment Tint (`#F2EAE0`)**: Secondary container fill for tabs, timeline pills, audio bars, and collapsed "Xem sâu hơn" academic drawers.
- **Ink Hairline Border (`#E5DCCD`)**: Structural `1px` borders separating paper cards, timeline nodes, and component slots.

### Accent & Interactive (Seal & Pedagogy)
- **Cinnabar Seal Red (`#B91C1C`)**: Primary call-to-action buttons ("Học ngay bài 5 phút", "Tự viết kiểm tra"), active navigation highlights, and stroke-order focus accents.
- **Cinnabar Deep Hover (`#991B1B`)**: Hover and pressed state for primary Cinnabar buttons.
- **Jade Meaning Green (`#0F766E`)** on **Soft Jade Wash (`#E6F4F1`)**: Exclusively denotes **Nghĩa phù (Mảnh gợi nghĩa)** — semantic components that carry meaning (e.g., `氵` Nước, `日` Mặt trời, `亻` Người).
- **Warm Amber Phonetic (`#C2410C`)** on **Soft Amber Wash (`#FFF1E6`)**: Exclusively denotes **Thanh phù (Mảnh gợi âm)** — phonetic components that cue pronunciation (e.g., `青` qīng/qíng, `包` bāo/pǎo).

### Typography & Text Hierarchy
- **Sumi Ink Black (`#1C1917`)**: Primary Hanzi glyphs, display titles, and high-contrast Vietnamese body copy (WCAG AAA on `#FAF6EE` and `#FFFFFF`).
- **Warm Charcoal (`#57534E`)**: Secondary metadata, Hán-Việt life examples, dynasty subtitles, and helper guidance.
- **Muted Stone (`#78716C`)**: Footnotes, Kangxi radical reference tags, stroke-count captions, and license attributions.

### Functional Tone & Academic States
- **Tone 1 — Thanh 1 (Ngang cao `ˉ`)**: **Vermilion Tone (`#DC2626`)** on `#FEF2F2` badge.
- **Tone 2 — Thanh 2 (Đi lên `ˊ`)**: **Forest Tone (`#15803D`)** on `#F0FDF4` badge.
- **Tone 3 — Thanh 3 (Võng xuống `ˇ`)**: **Cobalt Tone (`#1D4ED8`)** on `#EFF6FF` badge.
- **Tone 4 — Thanh 4 (Rơi dứt khoát `ˋ`)**: **Plum Tone (`#7E22CE`)** on `#FAF5FF` badge.
- **Tone 5 — Thanh nhẹ (`·`)**: **Neutral Slate (`#64748B`)** on `#F1F5F9` badge.
- **Verified Academic History (`#0F766E` / `#ECFDF5`)**: Marks archaeologically verified etymology (*Lịch sử thật* cross-checked with Tiểu Học Đường / CUHK).
- **Visual Mnemonic Notice (`#B45309` / `#FFFBEB`)**: Clearly separates visual memory aids (*Mẹo nhớ nhanh*) from historical etymology (Rule 02).

## 3. Typography Rules

- **Vietnamese UI & Body (`Be Vietnam Pro`, system sans-serif fallback)**: Native Vietnamese diacritic clarity with clean geometric proportions.
  - Display Headline: `32px / 40px`, weight `700`, letter-spacing `-0.02em`.
  - Section Title (`h2`): `20px / 28px`, weight `700`, letter-spacing `-0.01em`.
  - Card Heading (`h3`): `16px / 24px`, weight `600`.
  - Body Copy: `15px / 24px`, weight `400`, max measure `65ch`.
  - Pedagogical Labels & Badges: `12px / 16px`, weight `600`, letter-spacing `0.02em`.
- **Chinese Character Display (`Noto Serif SC`, `Kaiti SC`, `STKaiti`, serif)**: Clear stroke terminals and calligraphic proportions so beginners can distinguish hooks, sweeps, and proportions (`日` vs `曰`, `木` vs `本`).
  - Hero Hanzi Specimen: `88px / 96px` (desktop), `72px / 80px` (mobile), weight `500`.
  - Component Tile Glyph: `36px / 44px`, weight `500`.
  - Evolution Stage Glyph Preview: `32px / 40px`, weight `500`.
- **Structural & Phonetic Formulas (`JetBrains Mono`, monospace)**: Used for IDS expressions (`⿰氵青`), Pinyin numbered keys (`qing1`), and tone contour numbers (`55`, `35`, `214`, `51`) at `13px / 20px`, weight `500`.

## 4. Component Stylings

- **Primary Action Buttons**: Solid Cinnabar Seal Red (`#B91C1C`) fill with `#FFFFFF` text, gently rounded corners (`12px`), `48px` minimum height, subtle `1px` inner highlight, and `150ms` smooth darken on hover.
- **Secondary & Utility Buttons**: Crisp Study Card (`#FFFFFF`) fill with `1px` Ink Hairline Border (`#E5DCCD`), `#1C1917` text, `12px` radius, `44px` minimum height.
- **Study Cards & Containers**: `#FFFFFF` background, `1px solid #E5DCCD` structural border, generously rounded corners (`16px`), whisper-soft warm elevation (`0 2px 10px rgba(28, 25, 23, 0.04)`), `24px` desktop / `16px` mobile internal padding.
- **4-Pillar Segmented Tab Bar**: Soft Parchment (`#F2EAE0`) track with `12px` radius; active tab pops in `#FFFFFF` with `1px` hairline border, Cinnabar Red indicator accent, and clear icon + Vietnamese label (*1. Lịch sử*, *2. Ghép chữ*, *3. Phát âm*, *4. Tập viết*).
- **Semantic vs. Phonetic Component Chips**: Rounded rectangle cards (`14px` radius) with `1.5px` colored border — Jade (`#0F766E`) + leaf/meaning badge for **Nghĩa phù**, Warm Amber (`#C2410C`) + soundwave badge for **Thanh phù**. Never merge Kangxi dictionary radical into the same chip style; display Kangxi radical in a muted stone footnote strip.
- **Evolution Timeline Track (5 Stages)**: Horizontal 5-node stepped rail (`Giáp cốt → Kim văn → Tiểu triện → Lệ thư → Khải thư`) with clickable dynasty pills; unavailable historical stages render with dashed `#D6CCBC` border and honest Vietnamese note instead of fabricated glyphs.
- **Hanzi Writer Canvas (`田` Điền Grid)**: Square `240px × 240px` (mobile) to `280px × 280px` (desktop) crisp white square with dashed crosshairs and diagonals in `#E5DCCD`, solid `#D6CCBC` outer frame (`16px` radius), and 3 explicit mode buttons below (*Xem nét*, *Tô theo*, *Tự viết*).

## 5. Layout Principles

- **Canvas & Max Width**: Centered editorial container capped at `1120px` on `1280px` desktop viewport; comfortable single-column flow at `375px` mobile with `16px` side margins.
- **Spacing Scale**: Strict `4px` / `8px` spatial rhythm (`8px` tight gap, `16px` element gap, `24px` card padding, `32px` section separation).
- **Navigation Strategy**: Clean top sticky bar (`64px` height, `#FAF6EE` at `92%` opacity with `1px` bottom hairline) housing the brand seal (`Hán Tự Gốc`) and 5 concise Vietnamese destinations (*Hôm nay*, *Thẻ chữ*, *Ghép chữ*, *Phát âm*, *Bộ kiện & Nguồn*); collapses to a thumb-friendly bottom navigation bar on mobile (`< 768px`).
- **Above-the-Fold Discipline**: On Character Studio (`1280px` and `375px`), Layer 1 (Hanzi + Tone-colored Pinyin + Hán-Việt + 1-line meaning + short story) and the 4-Pillar Tab Bar are visible immediately without vertical scrolling.

## 6. Design System Notes for Stitch Generation

- **Atmosphere keywords**: Warm Xuan Paper (`#FAF6EE`), Sumi Ink Black (`#1C1917`), Cinnabar Seal Red (`#B91C1C`), Jade Meaning Green (`#0F766E`), Warm Amber Phonetic (`#C2410C`), tranquil modern Vietnamese Chinese-learning studio, uncluttered editorial pedagogy.
- **Screen Prompt Pattern 1 (Character Studio — Desktop)**: Two-zone calm layout on Warm Xuan Paper (`#FAF6EE`): left hero specimen card showing large Serif Hanzi `清`, tone-colored Pinyin `qīng` (Vermilion Tone 1 badge), Hán-Việt `Thanh (thanh khiết)`, 1-line meaning, and 2-sentence story; right interactive 4-tab studio (*Lịch sử & Nghĩa*, *Ghép chữ*, *Phát âm*, *Tập viết*) showing a 5-stage horizontal evolution timeline and color-coded Jade semantic (`氵`) + Amber phonetic (`青`) component equation, plus a collapsed "Xem sâu hơn" academic disclosure bar at the bottom.
- **Screen Prompt Pattern 2 (5-Minute Lesson Home & Component Builder — Mobile)**: Single-column `375px` mobile paper layout with top brand bar, 1 focused hero card with a single Cinnabar Seal Red CTA ("Học ngay bài 5 phút — Họ chữ 青"), compact progress pills for 6 core characters (`日`, `明`, `休`, `青`, `清`, `晴`), an interactive 2-slot Component Builder preview (`氵` Jade + `青` Amber → `清`), and a clean 5-item bottom navigation bar.

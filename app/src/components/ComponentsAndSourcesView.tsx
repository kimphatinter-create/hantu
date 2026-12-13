import { useMemo, useState } from 'react';
import { ChevronDown, Layers, RotateCcw, Search, X } from 'lucide-react';
import { COMPONENT_ROLE_STYLES } from '../lib/composition';
import type { ComponentCategory, ComponentEntry } from '../types/hanzi';

interface ComponentsAndSourcesViewProps {
  components: ComponentEntry[];
  availableChars?: Set<string>;
  composableSymbols?: Set<string>;
  onOpenStudio?: (char: string) => void;
  onTryComposeComponent?: (symbol: string) => void;
}

type ComponentFilter = 'all' | 'semantic' | 'phonetic' | 'non_radical' | 'composable';
type CategoryFilter = 'all' | ComponentCategory;

const PAGE_SIZE = 12;

const CATEGORY_META: Record<ComponentCategory, { label: string; shortLabel: string }> = {
  nature: { label: 'Thiên nhiên & Nguyên tố', shortLabel: 'Thiên nhiên' },
  human_body: { label: 'Con người & Cơ thể', shortLabel: 'Con người' },
  life_tools: { label: 'Nhà cửa & Đời sống', shortLabel: 'Đời sống' },
  animals: { label: 'Động vật & Sinh vật', shortLabel: 'Động vật' },
  structure: { label: 'Khung bao & Ký hiệu', shortLabel: 'Khung bao' },
  phonetic_series: { label: 'Họ Thanh phù cốt lõi', shortLabel: 'Thanh phù' },
};

const CATEGORY_ORDER: ComponentCategory[] = [
  'nature',
  'human_body',
  'life_tools',
  'animals',
  'structure',
  'phonetic_series',
];

function normalizeForSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isComposable(comp: ComponentEntry, composableSymbols: Set<string>): boolean {
  return (
    composableSymbols.has(comp.symbol) ||
    comp.variants.some((variant) => composableSymbols.has(variant))
  );
}

function buildSearchableText(comp: ComponentEntry): string {
  const roleLabels = comp.primary_roles
    .map((role) => COMPONENT_ROLE_STYLES[role].badgeText)
    .join(' ');
  return normalizeForSearch(
    [
      comp.symbol,
      comp.variants.join(' '),
      comp.name_vi,
      comp.core_meaning_vi,
      comp.origin_image_vi,
      roleLabels,
      comp.is_kangxi_radical
        ? `bo thu khang hy ${comp.kangxi_radical_index ?? ''}`
        : 'khong phai bo thu khang hy',
      comp.category ? CATEGORY_META[comp.category].label : '',
    ].join(' '),
  );
}

function matchesSearchQuery(
  comp: ComponentEntry,
  rawQuery: string,
  normQuery: string,
  tokens: string[],
  searchableText: string,
): boolean {
  if (!rawQuery) return true;

  const strippedRadicalNum = rawQuery.startsWith('#') ? rawQuery.slice(1).trim() : rawQuery;
  if (/^\d{1,3}$/.test(strippedRadicalNum)) {
    const numericQuery = Number.parseInt(strippedRadicalNum, 10);
    return comp.kangxi_radical_index === numericQuery;
  }

  if (
    comp.symbol.includes(rawQuery) ||
    comp.variants.some((v) => v.includes(rawQuery)) ||
    comp.example_chars.some((ch) => ch.includes(rawQuery))
  ) {
    return true;
  }

  if (!normQuery) return true;
  return tokens.every((token) => searchableText.includes(token));
}

export function ComponentsAndSourcesView({
  components,
  availableChars = new Set<string>(),
  composableSymbols = new Set<string>(),
  onOpenStudio,
  onTryComposeComponent,
}: ComponentsAndSourcesViewProps) {
  const [filter, setFilter] = useState<ComponentFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const stats = useMemo(() => {
    let kangxi = 0;
    let nonKangxi = 0;
    let semantic = 0;
    let phonetic = 0;
    let composable = 0;

    for (const comp of components) {
      if (comp.is_kangxi_radical) kangxi += 1;
      else nonKangxi += 1;
      if (comp.primary_roles.includes('semantic')) semantic += 1;
      if (comp.primary_roles.includes('phonetic')) phonetic += 1;
      if (isComposable(comp, composableSymbols)) composable += 1;
    }

    return { kangxi, nonKangxi, semantic, phonetic, composable };
  }, [components, composableSymbols]);

  const searchableBySymbol = useMemo(() => {
    const map = new Map<string, string>();
    for (const comp of components) {
      map.set(comp.symbol, buildSearchableText(comp));
    }
    return map;
  }, [components]);

  const roleAndSearchMatched = useMemo(() => {
    const rawQuery = searchQuery.trim();
    const normQuery = rawQuery ? normalizeForSearch(rawQuery) : '';
    const tokens = normQuery ? normQuery.split(' ') : [];
    return components.filter((comp) => {
      if (filter === 'semantic' && !comp.primary_roles.includes('semantic')) return false;
      if (filter === 'phonetic' && !comp.primary_roles.includes('phonetic')) return false;
      if (filter === 'non_radical' && comp.is_kangxi_radical) return false;
      if (filter === 'composable' && !isComposable(comp, composableSymbols)) return false;
      return matchesSearchQuery(
        comp,
        rawQuery,
        normQuery,
        tokens,
        searchableBySymbol.get(comp.symbol) ?? '',
      );
    });
  }, [components, filter, searchQuery, composableSymbols, searchableBySymbol]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ComponentCategory, number> = {
      nature: 0,
      human_body: 0,
      life_tools: 0,
      animals: 0,
      structure: 0,
      phonetic_series: 0,
    };
    for (const comp of roleAndSearchMatched) {
      if (comp.category && comp.category in counts) {
        counts[comp.category] += 1;
      }
    }
    return counts;
  }, [roleAndSearchMatched]);

  const filteredComponents = useMemo(() => {
    if (categoryFilter === 'all') return roleAndSearchMatched;
    return roleAndSearchMatched.filter((comp) => comp.category === categoryFilter);
  }, [roleAndSearchMatched, categoryFilter]);

  const visibleComponents = filteredComponents.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredComponents.length - visibleComponents.length);
  const hasActiveFilters =
    filter !== 'all' || categoryFilter !== 'all' || searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <section className="ancient-card relative overflow-hidden rounded-2xl p-3.5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0F766E] via-[#C8AE86] to-[#B91C1C]/75"
        />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E] sm:text-xs">
              Bộ kiện cốt lõi (Tách rạch ròi với 214 Bộ thủ Khang Hy)
            </p>
            <h1 className="mt-1 text-lg font-bold leading-snug text-[#1C1917] sm:text-2xl">
              Kho {components.length} Bộ Kiện Cốt Lõi
            </h1>
            <p className="mt-1 max-w-[68ch] text-xs leading-relaxed text-[#524A42] sm:text-sm">
              Gồm <strong className="text-[#1C1917]">{stats.kangxi}</strong> Bộ thủ Khang Hy thông
              dụng và <strong className="text-[#B91C1C]">{stats.nonKangxi}</strong> Bộ kiện ghép
              chữ / Thanh phù KHÔNG phải bộ thủ (như{' '}
              <strong className="font-hanzi text-[#1C1917]">包</strong> → 饱, 跑, 泡, 抱 hay{' '}
              <strong className="font-hanzi text-[#1C1917]">巴</strong> → 爸, 吧, 把, 爬) giúp mở
              khóa trọn bộ 2.500 chữ HSK 1–6 mà không cần học vẹt.
            </p>
          </div>
        </div>

        {/* Search Input */}
        <div className="mt-3 sm:mt-4">
          <label htmlFor="component-search-input" className="sr-only">
            Tìm kiếm bộ kiện cốt lõi
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#766B60]"
              aria-hidden="true"
            />
            <input
              id="component-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Tìm bộ kiện (氵, 包, 阝), nghĩa (nước, lửa), chữ (海) hoặc #85..."
              className="w-full min-w-0 rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] py-2 pl-10 pr-10 text-sm text-[#1C1917] placeholder:text-[#766B60] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 sm:py-2.5"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#766B60] hover:bg-[#EFE5D5] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Role & Radical Type Filter Bar — clean wrap on mobile & desktop so all filters stay visible */}
        <div
          className="mt-3 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2"
          role="group"
          aria-label="Lọc theo vai trò bộ kiện"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${components.length})` },
              { id: 'semantic', label: `◆ Mảnh gợi nghĩa (${stats.semantic})` },
              { id: 'phonetic', label: `♪ Mảnh gợi âm (${stats.phonetic})` },
              { id: 'non_radical', label: `Không phải Bộ thủ Khang Hy (${stats.nonKangxi})` },
              { id: 'composable', label: `Có trong Xưởng ghép (${stats.composable})` },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setFilter(btn.id);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-pressed={filter === btn.id}
              className={`min-h-[34px] max-w-full rounded-xl px-2.5 py-1.5 text-[11px] font-semibold leading-snug transition-colors sm:min-h-[38px] sm:px-3.5 sm:py-2 sm:text-xs ${
                filter === btn.id
                  ? 'bg-[#B91C1C] text-[#FFFFFF] shadow-2xs'
                  : 'border border-[#DFD2BC] bg-[#FAF6EE] text-[#524A42] hover:bg-[#F3EAD9]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Theme Category Filter Pills — clean wrap with full live counts */}
        <div
          className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#EFE5D5] pt-2.5 sm:mt-3 sm:pt-3"
          role="group"
          aria-label="Lọc theo chủ đề bộ kiện"
        >
          <span className="mr-0.5 shrink-0 text-[11px] font-bold uppercase tracking-wide text-[#766B60]">
            Chủ đề:
          </span>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setVisibleCount(PAGE_SIZE);
            }}
            aria-pressed={categoryFilter === 'all'}
            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs ${
              categoryFilter === 'all'
                ? 'bg-[#0F766E] text-[#FFFFFF]'
                : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
            }`}
          >
            Mọi chủ đề
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const count = categoryCounts[cat];
            const isSelected = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-pressed={isSelected}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors sm:px-3 sm:text-xs ${
                  isSelected
                    ? 'bg-[#0F766E] text-[#FFFFFF]'
                    : count === 0
                      ? 'border border-[#EFE5D5] bg-[#FAF6EE]/60 text-[#766B60]/70 hover:bg-[#F3EAD9]'
                      : 'border border-[#DFD2BC] bg-[#FFFDF9] text-[#524A42] hover:bg-[#F3EAD9]'
                }`}
              >
                {CATEGORY_META[cat].shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Active Result Count & Quick Reset */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#524A42]">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Đang hiển thị{' '}
              <strong className="text-[#1C1917]">{visibleComponents.length}</strong> /{' '}
              <strong className="text-[#1C1917]">{filteredComponents.length}</strong> bộ kiện
              {hasActiveFilters ? ' khớp bộ lọc' : ''}
            </span>
            {availableChars.size > 0 && (
              <span className="text-[11px] text-[#766B60]">
                · Chữ viền đỏ bấm để mở Thẻ Chữ
              </span>
            )}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
            >
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>

        {filteredComponents.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[#C8AE86] bg-[#FAF6EE]/75 p-7 text-center">
            <p className="text-sm font-semibold text-[#1C1917]">
              {searchQuery.trim() ? (
                <>
                  Không tìm thấy bộ kiện nào khớp với từ khóa &ldquo;{searchQuery.trim()}&rdquo;.
                </>
              ) : (
                <>Không có bộ kiện nào khớp với tổ hợp bộ lọc đang chọn.</>
              )}
            </p>
            <p className="mt-1 text-xs text-[#524A42]">
              Thử tìm bằng chữ Hán (như 氵, 包, 阝), nghĩa tiếng Việt không dấu (nuoc, lua, nha) hoặc
              đặt lại bộ lọc.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Xem lại toàn bộ {components.length} bộ kiện</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3.5 sm:mt-5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {visibleComponents.map((comp) => (
                <article
                  key={comp.symbol}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE]/75 p-3.5 transition-colors hover:border-[#C8AE86] sm:p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] font-hanzi text-3xl leading-none text-[#1C1917]">
                          {comp.symbol}
                        </span>
                        <div className="min-w-0">
                          <h2 className="break-words text-sm font-bold leading-snug text-[#1C1917]">
                            {comp.name_vi}
                          </h2>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#766B60]">
                            {comp.category && (
                              <span className="font-semibold text-[#0F766E]">
                                {CATEGORY_META[comp.category].shortLabel}
                              </span>
                            )}
                            {comp.dong_chinese_rank !== null && (
                              <span className="font-formula">
                                Dong Chinese Top #{comp.dong_chinese_rank}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {comp.variants.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#524A42]">
                        <span className="font-semibold text-[#766B60]">Biến thể ghép:</span>
                        {comp.variants.map((variant) => (
                          <span
                            key={variant}
                            className="rounded-md border border-[#DFD2BC] bg-[#FFFDF9] px-1.5 py-0.5 font-hanzi text-sm leading-none text-[#1C1917]"
                          >
                            {variant}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {comp.primary_roles.map((role) => {
                        const style = COMPONENT_ROLE_STYLES[role];
                        return (
                          <span
                            key={role}
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-snug ${style.bgClass} ${style.borderClass} ${style.textClass}`}
                          >
                            {style.iconSymbol} {style.shortTag}
                          </span>
                        );
                      })}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold leading-snug ${
                          comp.is_kangxi_radical
                            ? 'bg-[#EFE5D5] text-[#524A42]'
                            : 'border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {comp.is_kangxi_radical
                          ? `Bộ thủ Khang Hy #${comp.kangxi_radical_index}`
                          : 'Không phải Bộ thủ Khang Hy'}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#1C1917]">
                      {comp.core_meaning_vi}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#524A42]">
                      Hình gốc: {comp.origin_image_vi}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD2BC] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#766B60]">
                        Chữ tiêu biểu:
                      </span>
                      {comp.example_chars.map((ch) =>
                        availableChars.has(ch) && onOpenStudio ? (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => onOpenStudio(ch)}
                            title={`Mở chữ ${ch} trong Thẻ Chữ`}
                            className="inline-flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg border border-[#B91C1C]/45 bg-[#FFF6F4] px-2 py-0.5 font-hanzi text-base leading-none text-[#991B1B] transition-colors hover:border-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            {ch}
                          </button>
                        ) : (
                          <span
                            key={ch}
                            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[#DFD2BC] bg-[#FFFDF9] px-2 py-0.5 font-hanzi text-base leading-none text-[#1C1917]"
                          >
                            {ch}
                          </span>
                        ),
                      )}
                    </div>

                    {onTryComposeComponent && isComposable(comp, composableSymbols) && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetSym = composableSymbols.has(comp.symbol)
                            ? comp.symbol
                            : (comp.variants.find((v) => composableSymbols.has(v)) ?? comp.symbol);
                          onTryComposeComponent(targetSym);
                        }}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#0F766E]/35 bg-[#E6F4F1]/80 px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-[#E6F4F1]"
                      >
                        <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Ghép thử</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {remainingCount > 0 && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#991B1B]"
                >
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Xem thêm {Math.min(PAGE_SIZE, remainingCount)} bộ kiện (còn {remainingCount})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredComponents.length)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#DFD2BC] bg-[#FFFDF9] px-4 py-2.5 text-sm font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9]"
                >
                  Hiện tất cả ({filteredComponents.length})
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

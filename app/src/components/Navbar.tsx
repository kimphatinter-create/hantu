import { BookOpen, Compass, Keyboard, Layers, Library, MessageSquareText, Volume2 } from 'lucide-react';
import { TAB_SCENE_META } from '../lib/scenes';
import type { AppRoute } from '../types/hanzi';

interface NavbarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  masteredCount: number;
  totalCount: number;
  totalMasteredAll?: number;
  totalRoadmapCount?: number;
  dueReviewCount?: number;
  onOpenFlashcards?: () => void;
}

const NAV_ITEMS: {
  id: AppRoute;
  label: string;
  compactLabel: string;
  icon: typeof Compass;
}[] = [
  { id: 'home', label: 'Học chữ', compactLabel: 'Học', icon: Compass },
  { id: 'studio', label: 'Thẻ chữ', compactLabel: 'Thẻ', icon: BookOpen },
  { id: 'composer', label: 'Ghép chữ', compactLabel: 'Ghép', icon: Layers },
  { id: 'boost', label: 'Ghép câu', compactLabel: 'Câu', icon: MessageSquareText },
  { id: 'phonetics', label: 'Phát âm', compactLabel: 'Âm', icon: Volume2 },
  { id: 'components', label: 'Bộ kiện', compactLabel: 'Kiện', icon: Library },
  { id: 'typing', label: 'Gõ phím', compactLabel: 'Gõ', icon: Keyboard },
];

export function Navbar({
  activeRoute,
  onNavigate,
  masteredCount,
  totalCount,
  totalMasteredAll,
  totalRoadmapCount,
  dueReviewCount = 0,
  onOpenFlashcards,
}: NavbarProps) {
  const sceneMeta = TAB_SCENE_META[activeRoute];
  const roadmapTitle =
    totalRoadmapCount && totalRoadmapCount > totalCount
      ? `Chữ nền tảng: ${masteredCount}/${totalCount} · Toàn lộ trình: ${totalMasteredAll ?? masteredCount}/${totalRoadmapCount}`
      : 'Số chữ bạn đã đánh dấu nắm vững';

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#DFD2BC] bg-[#FAF6EE]/94 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[1140px] items-center justify-between gap-2 px-3 sm:h-14 sm:px-5 md:h-16 lg:px-6">
          {/* Classical Brand Chop Seal */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex min-w-0 shrink-0 items-center gap-2 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] lg:gap-2.5"
          >
            <span className="ancient-seal flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-hanzi text-base font-bold text-[#FAF6EE] md:h-9 md:w-9 md:text-lg">
              漢
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-snug tracking-tight text-[#1C1917] sm:text-[15px] lg:text-base">
                Hán Tự Gốc
              </p>
              <p className="hidden truncate text-[11px] font-medium leading-tight text-[#766B60] sm:block md:hidden 2xl:block">
                {sceneMeta.titleVi} · Cho người Việt
              </p>
            </div>
            <span
              data-testid="vtk-brand-stamp"
              title="Thương hiệu VTK"
              aria-label="Dấu thương hiệu VTK"
              className="vtk-brand-stamp inline-flex shrink-0 select-none items-center justify-center rounded-[5px] px-1.5 py-0.5 text-[10px] font-black leading-none tracking-[0.14em] uppercase sm:px-2 sm:py-1 sm:text-[11px]"
            >
              VTK
            </span>
          </button>

          {/* Desktop / Tablet Navigation — compact on md (768px+), full on lg/xl, zero overflow */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-0.5 rounded-2xl border border-[#DFD2BC]/80 bg-[#F3EAD9]/75 p-1 md:flex lg:gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-1.5 py-2 text-[11px] font-semibold leading-none transition-all lg:gap-1 lg:px-1.5 lg:text-xs xl:px-2 xl:text-[13px] ${
                    isActive
                      ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-xs ring-1 ring-[#C8AE86]/65'
                      : 'text-[#524A42] hover:bg-[#FFFDF9]/70 hover:text-[#1C1917]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" aria-hidden="true" />
                  <span className="lg:hidden">{item.compactLabel}</span>
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Mastered Progress & SM-2 Due Badges */}
          <div className="flex shrink-0 items-center gap-1.5">
            {dueReviewCount > 0 && (
              <button
                type="button"
                onClick={() => (onOpenFlashcards ? onOpenFlashcards() : onNavigate('home'))}
                title={`Có ${dueReviewCount} chữ đến hạn ôn SM-2 — bấm để mở phiên Flashcard`}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#B45309]/35 bg-[#FFFBEB] px-2 py-1 text-[11px] font-bold leading-none text-[#B45309] tabular-nums shadow-2xs transition-colors hover:bg-[#FEF3C7] md:py-1.5 lg:px-2.5 lg:text-xs"
              >
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#B45309]"
                  aria-hidden="true"
                />
                <span>{dueReviewCount} ôn</span>
              </button>
            )}
            <div
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#DFD2BC] bg-[#FFFDF9]/95 px-2 py-1 text-[11px] font-semibold leading-none text-[#524A42] tabular-nums shadow-2xs md:py-1.5 lg:px-2.5 lg:text-xs"
              title={roadmapTitle}
            >
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#0F766E]"
                aria-hidden="true"
              />
              <span>
                Đã thuộc {masteredCount}/{totalCount}
              </span>
              {totalRoadmapCount && totalRoadmapCount > totalCount && (
                <span className="hidden text-[#766B60] sm:inline md:hidden lg:inline">
                  · {(totalMasteredAll ?? masteredCount).toLocaleString('vi-VN')}/
                  {totalRoadmapCount.toLocaleString('vi-VN')}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar — compact ergonomic 7 columns, clear active pill, zero overflow */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#DFD2BC] bg-[#FAF6EE]/96 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(28,25,23,0.06)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid w-full max-w-lg grid-cols-7 gap-0.5 px-1 py-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-semibold leading-tight tracking-tight transition-colors ${
                  isActive
                    ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-2xs ring-1 ring-[#C8AE86]/75'
                    : 'text-[#524A42] hover:text-[#1C1917]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 h-0.5 w-5 rounded-full bg-[#B91C1C]"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="w-full truncate text-center">{item.compactLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

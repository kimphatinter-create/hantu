import { Component, type ReactNode } from 'react';

const RELOAD_GUARD_KEY = 'hantugoc_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS for|Failed to load module script|Loading (?:CSS )?chunk/i.test(
    message,
  );
}

export function triggerSafeOneShotReload(
  reloadFn: () => void = () => window.location.reload(),
  nowMs: number = Date.now(),
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawLast = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    const last = rawLast ? Number.parseInt(rawLast, 10) : 0;
    if (Number.isFinite(last) && last > 0 && nowMs - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(nowMs));
  } catch {
    // Ignore storage errors (private mode) and avoid infinite reload by bailing out
    return false;
  }
  reloadFn();
  return true;
}

export function handleVitePreloadError(
  event: Pick<Event, 'preventDefault'>,
  reloadFn?: () => void,
  nowMs?: number,
): boolean {
  const reloaded = triggerSafeOneShotReload(reloadFn, nowMs);
  // Only suppress Vite's re-throw if we actually initiated a reload;
  // otherwise let Vite reject so AppErrorBoundary shows the manual update screen.
  if (reloaded) {
    event.preventDefault();
  }
  return reloaded;
}

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
  };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: Error): void {
    if (isChunkLoadError(error)) {
      triggerSafeOneShotReload();
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF6EE] px-4 py-10 text-[#1C1917]">
        <section
          role="alert"
          className="ancient-card max-w-md rounded-2xl border border-[#DFD2BC] bg-[#FFFDF9] p-6 text-center shadow-sm"
        >
          <p className="text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
            Hán Tự Gốc · Đồng bộ phiên bản mới
          </p>
          <h1 className="mt-2 text-lg font-bold text-[#1C1917]">
            {this.state.isChunkError
              ? 'Ứng dụng vừa được cập nhật bản mới'
              : 'Đã xảy ra sự cố hiển thị'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#524A42]">
            {this.state.isChunkError
              ? 'Bấm nút bên dưới để tải bản mới nhất mượt mà và đồng bộ đầy đủ dữ liệu học.'
              : 'Vui lòng tải lại trang để tiếp tục học. Tiến độ học của bạn vẫn được lưu an toàn.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#B91C1C] px-5 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#991B1B]"
            >
              Cập nhật &amp; tải lại trang
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.assign('/');
              }}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-4 py-2 text-sm font-semibold text-[#1C1917] hover:bg-[#F3EAD9]"
            >
              Về trang chủ
            </button>
          </div>
        </section>
      </div>
    );
  }
}

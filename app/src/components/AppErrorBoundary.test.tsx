import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppErrorBoundary,
  handleVitePreloadError,
  isChunkLoadError,
  triggerSafeOneShotReload,
} from './AppErrorBoundary';
import { checkForAppUpdate, getBuildVersion, useAppVersionSync } from '../hooks/useAppVersionSync';

function Bomb({ error }: { error: Error }): never {
  throw error;
}

function VersionSyncHarness({ minIntervalMs = 0 }: { minIntervalMs?: number }) {
  const { updateAvailable, dismissUpdate } = useAppVersionSync(minIntervalMs);
  return (
    <div>
      <span data-testid="update-state">{updateAvailable ? 'available' : 'current'}</span>
      {updateAvailable && (
        <button type="button" onClick={dismissUpdate}>
          Dismiss
        </button>
      )}
    </div>
  );
}

describe('AppErrorBoundary, vite:preloadError, and smooth version sync', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('detects JS chunk, Vite CSS preload, and module script errors without misclassifying normal TypeErrors', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Boost.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/Boost.css'))).toBe(true);
    expect(isChunkLoadError(new Error('Failed to load module script: Expected a JavaScript module script'))).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 12 failed'))).toBe(true);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'BoostSentenceLabView')"))).toBe(false);
    expect(isChunkLoadError(new Error('Unexpected application state'))).toBe(false);
  });

  it('enforces 15s sessionStorage cooldown and only prevents vite:preloadError default when reload actually fires', () => {
    const reloadSpy = vi.fn();

    // First preload error triggers reload and calls preventDefault()
    const firstEvent = new Event('vite:preloadError', { cancelable: true });
    expect(handleVitePreloadError(firstEvent, reloadSpy, 100_000)).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(firstEvent.defaultPrevented).toBe(true);

    // Second preload error within 15s cooldown MUST NOT reload and MUST NOT preventDefault()
    // so Vite re-throws the real chunk error to AppErrorBoundary.
    const secondEvent = new Event('vite:preloadError', { cancelable: true });
    expect(handleVitePreloadError(secondEvent, reloadSpy, 105_000)).toBe(false);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(secondEvent.defaultPrevented).toBe(false);

    // After 15s cooldown expires, reload is allowed again
    const thirdEvent = new Event('vite:preloadError', { cancelable: true });
    expect(handleVitePreloadError(thirdEvent, reloadSpy, 116_000)).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(2);
    expect(thirdEvent.defaultPrevented).toBe(true);
  });

  it('bails out cleanly without preventDefault when sessionStorage throws in private mode', () => {
    const reloadSpy = vi.fn();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    const evt = new Event('vite:preloadError', { cancelable: true });
    expect(triggerSafeOneShotReload(reloadSpy, 200_000)).toBe(false);
    expect(handleVitePreloadError(evt, reloadSpy, 200_000)).toBe(false);
    expect(reloadSpy).not.toHaveBeenCalled();
    expect(evt.defaultPrevented).toBe(false);
  });

  it('renders update-sync alert UI for chunk & CSS preload errors and generic alert for non-chunk errors', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Pre-seed recent reload timestamp so componentDidCatch does not call jsdom window.location.reload
    window.sessionStorage.setItem('hantugoc_chunk_reload_at', String(Date.now()));

    const { unmount } = render(
      <AppErrorBoundary>
        <Bomb error={new Error('Unable to preload CSS for /assets/BoostSentenceLabView.css')} />
      </AppErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Ứng dụng vừa được cập nhật bản mới/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cập nhật & tải lại trang/i })).toBeInTheDocument();
    unmount();

    render(
      <AppErrorBoundary>
        <Bomb error={new Error('Generic UI runtime failure')} />
      </AppErrorBoundary>,
    );
    expect(screen.getByText(/Đã xảy ra sự cố hiển thị/i)).toBeInTheDocument();
    consoleErrorSpy.mockRestore();
  });

  it('detects new deployments from /version.json on tab focus and ignores matching or non-JSON responses', async () => {
    const buildVersion = getBuildVersion();
    expect(buildVersion.length).toBeGreaterThanOrEqual(3);

    // Matching version -> false
    const sameFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ version: buildVersion, dataVersion: 'same' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    ) as unknown as typeof fetch;
    expect(await checkForAppUpdate(sameFetch, buildVersion, 'same')).toBe(false);

    // HTML SPA fallback response -> false
    const htmlFetch = vi.fn(
      async () =>
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    ) as unknown as typeof fetch;
    expect(await checkForAppUpdate(htmlFetch, buildVersion, 'same')).toBe(false);

    // Different remote version -> true
    const newerFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ version: 'new-deploy-999', dataVersion: 'same' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    ) as unknown as typeof fetch;
    expect(await checkForAppUpdate(newerFetch, buildVersion, 'same')).toBe(true);

    // Hook reacts smoothly on window focus without fetching on initial mount
    const hookFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ version: 'next-build-abc123', dataVersion: 'next-data' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', hookFetch);

    const user = userEvent.setup();
    render(<VersionSyncHarness minIntervalMs={0} />);
    expect(screen.getByTestId('update-state')).toHaveTextContent('current');
    expect(hookFetch).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('update-state')).toHaveTextContent('available');
    });
    expect(hookFetch).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.getByTestId('update-state')).toHaveTextContent('current');
  });
});

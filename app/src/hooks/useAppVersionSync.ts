import { useEffect, useRef, useState } from 'react';
import { getDataVersion } from '../data/loader';

export interface AppVersionPayload {
  version?: string;
  dataVersion?: string;
}

export function getBuildVersion(): string {
  return typeof __APP_BUILD_VERSION__ === 'string' ? __APP_BUILD_VERSION__ : '';
}

export async function checkForAppUpdate(
  fetchImpl: typeof fetch = fetch,
  currentBuildVersion: string = getBuildVersion(),
  currentDataVersion: string = getDataVersion(),
): Promise<boolean> {
  if (!currentBuildVersion && !currentDataVersion) {
    return false;
  }
  try {
    const resp = await fetchImpl(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) {
      return false;
    }
    const contentType = resp.headers?.get?.('content-type') ?? '';
    if (contentType && !contentType.includes('json')) {
      return false;
    }
    const payload = (await resp.json()) as AppVersionPayload | null;
    if (!payload || typeof payload !== 'object') {
      return false;
    }
    const remoteVersion = typeof payload.version === 'string' ? payload.version.trim() : '';
    const remoteDataVersion =
      typeof payload.dataVersion === 'string' ? payload.dataVersion.trim() : '';
    if (!remoteVersion && !remoteDataVersion) {
      return false;
    }
    if (remoteVersion && currentBuildVersion && remoteVersion !== currentBuildVersion) {
      return true;
    }
    if (remoteDataVersion && currentDataVersion && remoteDataVersion !== currentDataVersion) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function useAppVersionSync(minIntervalMs = 60_000): {
  updateAvailable: boolean;
  dismissUpdate: () => void;
} {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const lastCheckAtRef = useRef<number>(Date.now());
  const inflightRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    if (typeof fetch !== 'function') {
      return;
    }
    let active = true;

    const maybeCheck = () => {
      if (!active || updateAvailable || inflightRef.current) return;
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckAtRef.current < minIntervalMs) return;
      lastCheckAtRef.current = now;
      inflightRef.current = true;
      void checkForAppUpdate()
        .then((hasUpdate) => {
          if (active && hasUpdate) {
            setUpdateAvailable(true);
          }
        })
        .finally(() => {
          inflightRef.current = false;
        });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        maybeCheck();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', maybeCheck);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', maybeCheck);
    };
  }, [minIntervalMs, updateAvailable]);

  return {
    updateAvailable,
    dismissUpdate: () => setUpdateAvailable(false),
  };
}

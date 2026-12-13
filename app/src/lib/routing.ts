import type { AppRoute } from '../types/hanzi';
import { splitUnicodeChars } from './composition';

export interface ParsedLocation {
  route: AppRoute;
  char: string | null;
  piece: string | null;
}

const SIMPLE_ROUTES: Record<string, AppRoute> = {
  '': 'home',
  home: 'home',
  studio: 'studio',
  composer: 'composer',
  boost: 'boost',
  phonetics: 'phonetics',
  components: 'components',
  typing: 'typing',
};

const ROUTE_TO_PATH: Record<AppRoute, string> = {
  home: '/',
  studio: '/studio',
  composer: '/composer',
  boost: '/boost',
  phonetics: '/phonetics',
  components: '/components',
  typing: '/typing',
};

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseAppLocation(pathname: string, search = ''): ParsedLocation {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  const segments = trimmed ? trimmed.split('/') : [];
  const head = segments[0]?.toLowerCase() ?? '';
  const route = SIMPLE_ROUTES[head] ?? 'home';

  if (route === 'studio') {
    if (search) {
      const params = new URLSearchParams(search);
      const rawChar = params.get('char')?.trim() ?? '';
      const chars = splitUnicodeChars(rawChar);
      if (chars.length >= 1) {
        return { route, char: chars[0], piece: null };
      }
    }
    if (segments[1]) {
      const decoded = safeDecodeSegment(segments[1]).trim();
      const chars = splitUnicodeChars(decoded);
      if (chars.length === 1) {
        return { route, char: chars[0], piece: null };
      }
    }
  }

  if (route === 'composer' && search) {
    const params = new URLSearchParams(search);
    const rawPiece = params.get('piece')?.trim() ?? '';
    const pieces = splitUnicodeChars(rawPiece);
    if (pieces.length >= 1) {
      return { route, char: null, piece: pieces[0] };
    }
  }

  return { route, char: null, piece: null };
}

export function parseDayParam(search = ''): number | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawDay = params.get('day')?.trim() ?? '';
  if (!/^\d{1,2}$/.test(rawDay)) return null;
  const num = Number.parseInt(rawDay, 10);
  if (!Number.isInteger(num) || num < 1 || num > 30) {
    return null;
  }
  return num;
}

export function buildAppUrl(
  route: AppRoute,
  char?: string | null,
  piece?: string | null,
  day?: number | null,
): string {
  const basePath = ROUTE_TO_PATH[route];
  if (route === 'home' && day && day >= 1 && day <= 30) {
    return `${basePath}?day=${day}`;
  }
  if (route === 'studio' && char) {
    return `${basePath}?char=${encodeURIComponent(char)}`;
  }
  if (route === 'composer' && piece) {
    return `${basePath}?piece=${encodeURIComponent(piece)}`;
  }
  return basePath;
}

import { useEffect, useState } from 'react';
import {
  getCachedStrokeData,
  loadLocalStrokeData,
  type StrokeJsonPayload,
} from '../lib/strokes';
import type { HanziComponentRef } from '../types/hanzi';

const ROLE_STROKE_FILL: Record<HanziComponentRef['role'], string> = {
  semantic: '#0F766E',
  phonetic: '#C2410C',
  iconic: '#B91C1C',
  distinguishing: '#1D4ED8',
  corrupted: '#B45309',
};

interface InteractiveHanziSvgProps {
  char: string;
  components: HanziComponentRef[];
  activeComponentIndex: number | null;
  onHoverComponent?: (index: number | null) => void;
  onSelectComponent?: (index: number) => void;
  size?: number;
}

export function InteractiveHanziSvg({
  char,
  components,
  activeComponentIndex,
  onHoverComponent,
  onSelectComponent,
  size = 152,
}: InteractiveHanziSvgProps) {
  const [strokeData, setStrokeData] = useState<StrokeJsonPayload | null>(() =>
    getCachedStrokeData(char),
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = getCachedStrokeData(char);
    if (cached) {
      setStrokeData(cached);
      setLoadFailed(false);
      return;
    }
    setStrokeData(null);
    setLoadFailed(false);
    loadLocalStrokeData(char)
      .then((data) => {
        if (active) setStrokeData(data);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [char]);

  const ownerByStroke = new Map<number, { compIndex: number; role: HanziComponentRef['role'] }>();
  if (components.length > 0) {
    components.forEach((comp, compIndex) => {
      for (const strokeIdx of comp.stroke_indices ?? []) {
        ownerByStroke.set(strokeIdx, { compIndex, role: comp.role });
      }
    });
  } else if (strokeData) {
    for (const strokeIdx of strokeData.semanticStrokes ?? []) {
      ownerByStroke.set(strokeIdx, { compIndex: 0, role: 'semantic' });
    }
    for (const strokeIdx of strokeData.phoneticStrokes ?? []) {
      ownerByStroke.set(strokeIdx, { compIndex: 1, role: 'phonetic' });
    }
  }
  const hasActiveOwnedStrokes =
    activeComponentIndex !== null &&
    Array.from(ownerByStroke.values()).some((owner) => owner.compIndex === activeComponentIndex);

  if (loadFailed || !strokeData) {
    return (
      <div
        className="hanzi-grid-bg flex shrink-0 items-center justify-center rounded-2xl border border-[#C8AE86] font-hanzi text-6xl text-[#1C1917]"
        style={{ width: size, height: size }}
        aria-label={`Chữ mẫu ${char}`}
      >
        {char}
      </div>
    );
  }

  return (
    <div
      className="hanzi-grid-bg relative flex shrink-0 items-center justify-center rounded-2xl border border-[#C8AE86] p-2 shadow-2xs"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 1024 1024"
        className="h-full w-full"
        role="img"
        aria-label={`Sơ đồ nét chữ ${char} theo từng bộ kiện`}
      >
        <g transform="translate(0, 900) scale(1, -1)">
          {strokeData.strokes.map((pathD, strokeIdx) => {
            const owner = ownerByStroke.get(strokeIdx);
            const isOwnedByActive =
              activeComponentIndex !== null && owner?.compIndex === activeComponentIndex;
            const baseColor = owner ? ROLE_STROKE_FILL[owner.role] : '#1C1917';
            const opacity = !hasActiveOwnedStrokes || isOwnedByActive ? 1 : 0.22;

            return (
              <path
                key={strokeIdx}
                d={pathD}
                fill={baseColor}
                fillOpacity={opacity}
                data-stroke-index={strokeIdx}
                data-component-index={owner?.compIndex ?? -1}
                className={owner ? 'cursor-pointer transition-opacity duration-150' : ''}
                onMouseEnter={() => owner && onHoverComponent?.(owner.compIndex)}
                onMouseLeave={() => onHoverComponent?.(null)}
                onClick={() => owner && onSelectComponent?.(owner.compIndex)}
              />
            );
          })}
        </g>
      </svg>
    </div>
  );
}

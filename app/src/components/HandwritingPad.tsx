import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Grid, PenTool, RotateCcw, Sparkles } from 'lucide-react';
import type { HanziEntry } from '../types/hanzi';
import { HanziWritingPad } from './HanziWritingPad';

interface HandwritingPadProps {
  selectedEntry: HanziEntry | null;
  onStrokesChange: (strokes: Array<Array<[number, number]>>) => void;
  onWritingComplete: (char: string) => void;
  writingCompleted?: boolean;
}

export function HandwritingPad({
  selectedEntry,
  onStrokesChange,
  onWritingComplete,
  writingCompleted = false,
}: HandwritingPadProps) {
  const [padMode, setPadMode] = useState<'draw' | 'practice'>('draw');
  const [showGrid, setShowGrid] = useState(true);
  const [strokes, setStrokes] = useState<Array<Array<[number, number]>>>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<Array<[number, number]>>([]);

  const redrawCanvas = useCallback(
    (allStrokes: Array<Array<[number, number]>>, currentStroke: Array<[number, number]> = []) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || 280;
      const height = rect.height || 280;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Xuan paper fill
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(0, 0, width, height);

      // Mễ Tự Cách guide grid
      if (showGrid) {
        ctx.save();
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(width / 2, 0);
        ctx.lineTo(width / 2, height);
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.moveTo(0, 0);
        ctx.lineTo(width, height);
        ctx.moveTo(width, 0);
        ctx.lineTo(0, height);
        ctx.stroke();
        ctx.restore();
      }

      const drawPath = (pts: Array<[number, number]>) => {
        if (pts.length === 0) return;
        ctx.save();
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        if (pts.length === 1) {
          ctx.lineTo(pts[0][0] + 0.5, pts[0][1] + 0.5);
        } else {
          for (let i = 1; i < pts.length; i += 1) {
            ctx.lineTo(pts[i][0], pts[i][1]);
          }
        }
        ctx.stroke();
        ctx.restore();
      };

      for (const stroke of allStrokes) {
        drawPath(stroke);
      }
      if (currentStroke.length > 0) {
        drawPath(currentStroke);
      }
      ctx.restore();
    },
    [showGrid],
  );

  useEffect(() => {
    if (padMode === 'draw') {
      redrawCanvas(strokes);
    }
  }, [padMode, strokes, redrawCanvas]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (padMode !== 'draw') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    const pt = getLocalPoint(e);
    activeStrokeRef.current = [pt];
    redrawCanvas(strokes, activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || padMode !== 'draw') return;
    const pt = getLocalPoint(e);
    const prev = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 2) {
      activeStrokeRef.current.push(pt);
      redrawCanvas(strokes, activeStrokeRef.current);
    }
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = [];
    if (finished.length === 0) return;
    const nextStrokes = [...strokes, finished];
    setStrokes(nextStrokes);
    onStrokesChange(nextStrokes);
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    const next = strokes.slice(0, -1);
    setStrokes(next);
    onStrokesChange(next);
  };

  const handleClear = () => {
    setStrokes([]);
    activeStrokeRef.current = [];
    onStrokesChange([]);
  };

  return (
    <div className="rounded-3xl border border-[#DFD2BC] bg-[#FFFDF9]/95 p-4 shadow-xs sm:p-5">
      {/* Mode Switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Chế độ bảng vẽ chữ"
          className="inline-flex rounded-xl border border-[#DFD2BC] bg-[#F3EAD9]/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={padMode === 'draw'}
            onClick={() => setPadMode('draw')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              padMode === 'draw'
                ? 'bg-[#FFFDF9] text-[#B91C1C] shadow-xs ring-1 ring-[#C8AE86]/70'
                : 'text-[#524A42] hover:text-[#1C1917]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vẽ tra chữ</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={padMode === 'practice'}
            onClick={() => setPadMode('practice')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              padMode === 'practice'
                ? 'bg-[#FFFDF9] text-[#0F766E] shadow-xs ring-1 ring-[#C8AE86]/70'
                : 'text-[#524A42] hover:text-[#1C1917]'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Luyện viết chuẩn nét</span>
          </button>
        </div>

        {padMode === 'draw' && (
          <span className="rounded-full border border-[#DFD2BC] bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-semibold text-[#524A42] tabular-nums">
            {strokes.length} nét
          </span>
        )}
      </div>

      {padMode === 'draw' ? (
        <div>
          <p className="mb-2.5 text-xs text-[#524A42]">
            Dùng chuột hoặc ngón tay vẽ chữ Hán vào ô Mễ Tự Cách. Hệ thống tự nhận dạng ngay sau mỗi nét, rồi liệt kê các chữ <strong>cùng nghĩa tiếng Việt</strong> & kho <strong>Thanh mẫu / Vận mẫu</strong>.
          </p>
          <div className="mx-auto w-full max-w-[290px]">
            <canvas
              ref={canvasRef}
              data-testid="handwriting-canvas"
              aria-label="Khung vẽ chữ Hán nhận dạng"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              className="aspect-square w-full touch-none cursor-crosshair rounded-2xl border-2 border-[#C8AE86] bg-[#FFFDF9] shadow-inner"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9] disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hoàn tác nét</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] disabled:opacity-45"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xóa hết</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#524A42] transition-colors hover:bg-[#F3EAD9]"
            >
              <Grid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showGrid ? 'Ẩn lưới' : 'Hiện lưới'}</span>
            </button>
          </div>
        </div>
      ) : selectedEntry ? (
        <HanziWritingPad
          entry={selectedEntry}
          writingCompleted={writingCompleted}
          onWritingComplete={onWritingComplete}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-[#DFD2BC] bg-[#FAF6EE] p-6 text-center text-xs text-[#524A42]">
          Hãy vẽ hoặc chọn 1 chữ Hán ở bảng bên cạnh để luyện viết chuẩn bút thuận.
        </div>
      )}
    </div>
  );
}

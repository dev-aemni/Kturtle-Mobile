import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Maximize2, Minimize2, Minus, Plus, X } from 'lucide-react';
import { TurtleState } from '../kturtle/engine';
import { getTheme, KTurtleTheme } from '../kturtle/themes';

export type CanvasViewMode = 'hidden' | 'half' | 'full';

interface PannableCanvasProps {
  mode: CanvasViewMode;
  onModeChange: (mode: CanvasViewMode) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  turtleState: TurtleState;
  activeLine: number | null;
  running: boolean;
  heightStyle?: string;
  spriteSrc?: string;
  theme?: KTurtleTheme;
  darkMode?: boolean;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;

export const PannableCanvas: React.FC<PannableCanvasProps> = ({
  mode,
  onModeChange,
  canvasRef,
  turtleState,
  activeLine,
  running,
  heightStyle,
  spriteSrc = '/assets/kturtle/turtle.svg',
  theme,
  darkMode = false,
}) => {
  const activeTheme = theme || getTheme(darkMode ? 'breeze-dark' : 'breeze-light');
  const viewportRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const fitToView = () => {
    const vp = viewportRef.current;
    if (!vp) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const pad = 16;
    const availW = Math.max(100, vp.clientWidth - pad);
    const availH = Math.max(100, vp.clientHeight - pad);
    const nextZoom = Math.min(
      1.5,
      Math.max(MIN_ZOOM, Math.min(availW / turtleState.canvasWidth, availH / turtleState.canvasHeight))
    );
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (mode === 'hidden') return;
    const frame = requestAnimationFrame(() => {
      fitToView();
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turtleState.canvasWidth, turtleState.canvasHeight]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      setIsDragging(false);
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(1, dist), zoom };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStartRef.current.dist;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pinchStartRef.current.zoom * ratio));
      setZoom(Number(nextZoom.toFixed(2)));
      return;
    }

    if (pointersRef.current.size === 1) {
      setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z * delta)).toFixed(2)));
  };

  const isHidden = mode === 'hidden';
  const isFull = mode === 'full';

  return (
    <section
      style={{
        ...(!isHidden && !isFull && heightStyle
          ? ({ '--canvas-basis': heightStyle } as React.CSSProperties)
          : {}),
        backgroundColor: activeTheme.editorBg,
        borderColor: activeTheme.border,
      }}
      className={
        isHidden
          ? 'hidden'
          : isFull
          ? 'flex flex-col flex-1 min-w-0 min-h-0 border rounded-[2px] overflow-hidden'
          : 'flex flex-col basis-[var(--canvas-basis,52%)] lg:basis-auto lg:flex-1 min-w-0 min-h-[120px] shrink-0 lg:shrink border rounded-[2px] overflow-hidden'
      }
      aria-label="Kturtle Canvas"
    >
      {/* Ultra-compact Canvas Header */}
      <div
        className="min-h-[24px] py-0.5 shrink-0 border-b px-1.5 flex items-center justify-between gap-1 text-[11px]"
        style={{
          backgroundColor: activeTheme.barBg,
          borderColor: activeTheme.barBorder,
          color: activeTheme.text,
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium whitespace-nowrap">Canvas</span>
          {running && activeLine !== null && (
            <span
              className="text-[10px] tabular-nums whitespace-nowrap"
              style={{ color: activeTheme.accentText }}
            >
              L{activeLine}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.max(MIN_ZOOM, z - 0.25).toFixed(2)))}
            className="min-h-[20px] min-w-[20px] flex items-center justify-center rounded-[2px] hover:opacity-80"
            style={{ color: activeTheme.mutedText }}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus className="w-3 h-3" />
          </button>

          <span
            className="text-[10px] kturtle-mono min-w-[34px] text-center select-none"
            style={{ color: activeTheme.mutedText }}
          >
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.min(MAX_ZOOM, z + 0.25).toFixed(2)))}
            className="min-h-[20px] min-w-[20px] flex items-center justify-center rounded-[2px] hover:opacity-80"
            style={{ color: activeTheme.mutedText }}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus className="w-3 h-3" />
          </button>

          <div
            className="w-[1px] h-3.5 mx-0.5"
            style={{ backgroundColor: activeTheme.divider }}
          />

          <button
            type="button"
            onClick={fitToView}
            className="min-h-[20px] px-1.5 py-0.5 flex items-center gap-1 rounded-[2px] hover:opacity-85 text-[10.5px] font-medium whitespace-nowrap"
            style={{ color: activeTheme.text }}
            title="Center Camera"
            aria-label="Center Camera"
          >
            <Crosshair className="w-3 h-3" style={{ color: activeTheme.accentText }} />
            <span>Center</span>
          </button>

          <button
            type="button"
            onClick={() => onModeChange(isFull ? 'half' : 'full')}
            className="min-h-[20px] min-w-[20px] flex items-center justify-center rounded-[2px] hover:opacity-80"
            style={{ color: activeTheme.mutedText }}
            title={isFull ? 'Exit Full Screen' : 'Full Screen Canvas'}
            aria-label={isFull ? 'Exit Full Screen' : 'Full Screen Canvas'}
          >
            {isFull ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => onModeChange('hidden')}
            className="min-h-[20px] min-w-[20px] flex items-center justify-center rounded-[2px] hover:opacity-80"
            style={{ color: activeTheme.mutedText }}
            title="Hide Canvas"
            aria-label="Hide Canvas"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* High-DPI Pan & Pinch-Zoom Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{ backgroundColor: activeTheme.canvasBackdrop }}
        className={`relative flex-1 min-h-0 overflow-hidden flex items-center justify-center touch-none select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          className="relative shrink-0 border border-[#232629]/80 shadow-[0_2px_10px_rgba(0,0,0,0.18)]"
          style={{
            width: `${turtleState.canvasWidth}px`,
            height: `${turtleState.canvasHeight}px`,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          <canvas ref={canvasRef} className="w-full h-full block" />
          {turtleState.spriteVisible && (
            <img
              src={spriteSrc}
              alt="Turtle"
              draggable={false}
              className="absolute pointer-events-none select-none w-[26px] h-[26px] object-contain"
              style={{
                left: `${(turtleState.x / turtleState.canvasWidth) * 100}%`,
                top: `${(turtleState.y / turtleState.canvasHeight) * 100}%`,
                transform: `translate(-50%, -50%) rotate(${turtleState.direction}deg)`,
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
};

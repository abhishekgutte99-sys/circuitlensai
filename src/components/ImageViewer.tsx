import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import { Grid, Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { CapturedFrame } from "../types/circuit";

interface ImageViewerProps {
  frame: CapturedFrame;
  onRescan: () => void;
  isScanning: boolean;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function ImageViewer({ frame, onRescan, isScanning }: ImageViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [showOverlayGrid, setShowOverlayGrid] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(
    null
  );

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [frame.id]);

  const clampScale = (next: number) =>
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(next.toFixed(2))));

  const handleZoomIn = () => {
    setScale((prev) => clampScale(prev + 0.5));
  };

  const handleZoomOut = () => {
    setScale((prev) => {
      const next = clampScale(prev - 0.5);
      if (next === 1) {
        setOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleReset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((prev) => {
      const next = clampScale(prev + delta);
      if (next === 1) {
        setOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPanning || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: dragStartRef.current.originX + dx,
      y: dragStartRef.current.originY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    dragStartRef.current = null;
  };

  const modeLabel = frame.analysis?.detectedMode ?? "pending";

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-bench-border bg-bench-surface">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bench-border px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-bench-muted">
          <span className="font-medium text-bench-ink capitalize">
            {modeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-bench-dim">
            {Math.round(scale * 100)}%
          </span>
          {frame.width && frame.height && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden font-mono tabular-nums text-bench-dim sm:inline">
                {frame.width}×{frame.height}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            title="Zoom out"
            aria-label="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded-sm text-bench-muted transition-colors hover:bg-bench-elevated hover:text-bench-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            title="Zoom in"
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded-sm text-bench-muted transition-colors hover:bg-bench-elevated hover:text-bench-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={scale === 1 && offset.x === 0 && offset.y === 0}
            title="Fit to frame"
            aria-label="Fit image to frame"
            className="flex h-8 w-8 items-center justify-center rounded-sm text-bench-muted transition-colors hover:bg-bench-elevated hover:text-bench-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowOverlayGrid((prev) => !prev)}
            aria-pressed={showOverlayGrid}
            title="Toggle inspection grid"
            aria-label="Toggle inspection grid"
            className={`flex h-8 w-8 items-center justify-center rounded-sm transition-colors ${
              showOverlayGrid
                ? "bg-bench-cyan-soft/50 text-bench-cyan"
                : "text-bench-muted hover:bg-bench-elevated hover:text-bench-ink"
            }`}
          >
            <Grid className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRescan}
            disabled={isScanning}
            title="Re-analyze this image"
            className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-sm border border-bench-border bg-bench-elevated px-2.5 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Re-scan</span>
          </button>
        </div>
      </div>

      {/* Interactive viewport */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => (scale > 1 ? handleReset() : setScale(2))}
        className={`relative flex min-h-[300px] flex-1 items-center justify-center overflow-hidden bench-reticle-bg select-none lg:min-h-[420px] ${
          scale > 1
            ? isPanning
              ? "cursor-grabbing"
              : "cursor-grab"
            : "cursor-zoom-in"
        }`}
      >
        <img
          src={frame.imageUrl}
          alt={frame.analysis?.title || frame.label}
          draggable={false}
          referrerPolicy="no-referrer"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          }}
          className="max-h-[520px] w-full object-contain transition-transform duration-100 ease-out will-change-transform"
        />

        {showOverlayGrid && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(6, 182, 212, 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(6, 182, 212, 0.22) 1px, transparent 1px)",
              backgroundSize: "40px 40px",
            }}
          />
        )}
      </div>

      {/* Quiet caption bar */}
      <div className="flex items-center justify-between gap-4 border-t border-bench-border px-3 py-2 text-[11px] text-bench-dim">
        <span className="truncate">
          {frame.label} · Scroll or double-click to inspect component markings
        </span>
        <span className="shrink-0 font-mono tabular-nums">
          {new Date(frame.capturedAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </div>
  );
}

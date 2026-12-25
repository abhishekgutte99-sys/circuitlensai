import { AlertTriangle, Check, Loader2, Play, Trash2 } from "lucide-react";
import type { CapturedFrame } from "../types/circuit";

interface SessionStripProps {
  frames: CapturedFrame[];
  activeFrameId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAnalyze: (id: string) => void;
}

export function SessionStrip({
  frames,
  activeFrameId,
  onSelect,
  onRemove,
  onAnalyze,
}: SessionStripProps) {
  if (frames.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Captured session queue"
      className="border-t border-bench-border bg-bench-surface"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-bench-muted">
            <span className="font-medium text-bench-ink">Session Queue</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {frames.length} {frames.length === 1 ? "snapshot" : "snapshots"}
            </span>
          </div>
          <span className="text-xs text-bench-dim">
            Select a frame to inspect or re-run analysis
          </span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1">
          {frames.map((frame) => {
            const isActive = frame.id === activeFrameId;
            return (
              <div
                key={frame.id}
                className={`group relative flex w-[210px] shrink-0 flex-col overflow-hidden rounded-md border transition-colors ${
                  isActive
                    ? "border-bench-cyan bg-bench-elevated"
                    : "border-bench-border bg-bench-bg hover:border-bench-border-strong"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(frame.id)}
                  className="flex w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bench-cyan"
                >
                  <div className="relative h-24 w-full overflow-hidden bg-slate-950">
                    <img
                      src={frame.imageUrl}
                      alt={frame.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-2 text-[11px] font-medium">
                      <span className="truncate text-white">
                        {frame.analysis?.detectedMode ?? frame.source}
                      </span>
                      <StatusText status={frame.status} />
                    </div>
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="truncate text-xs font-medium text-bench-ink">
                      {frame.analysis?.title || frame.label}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-bench-dim">
                      {new Date(frame.capturedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {frame.analysis && (
                        <>
                          {" · "}
                          {frame.analysis.components.length} parts
                        </>
                      )}
                    </p>
                  </div>
                </button>

                <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                  {frame.status === "queued" || frame.status === "error" ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAnalyze(frame.id);
                      }}
                      title="Run diagnostic scan"
                      aria-label={`Analyze ${frame.label}`}
                      className="flex h-7 w-7 items-center justify-center rounded-sm bg-bench-cyan text-slate-950 transition-colors hover:bg-cyan-300"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(frame.id);
                    }}
                    title="Remove snapshot"
                    aria-label={`Remove ${frame.label}`}
                    className="flex h-7 w-7 items-center justify-center rounded-sm bg-black/70 text-slate-300 transition-colors hover:bg-bench-rose hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function StatusText({ status }: { status: CapturedFrame["status"] }) {
  if (status === "analyzing") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-cyan-300">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        Scanning
      </span>
    );
  }
  if (status === "ready") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-emerald-300">
        <Check className="h-3 w-3" aria-hidden="true" />
        Ready
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-rose-300">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Error
      </span>
    );
  }
  return <span className="shrink-0 text-amber-300">Queued</span>;
}

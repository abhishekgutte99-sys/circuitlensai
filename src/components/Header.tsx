import { Download, Upload } from "lucide-react";
import type { WorkspaceView } from "../types/circuit";

interface HeaderProps {
  view: WorkspaceView;
  hasActiveAnalysis: boolean;
  sessionCount: number;
  onNavigate: (view: WorkspaceView) => void;
  onUploadClick: () => void;
  onExportReport: () => void;
}

export function Header({
  view,
  hasActiveAnalysis,
  sessionCount,
  onNavigate,
  onUploadClick,
  onExportReport,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-bench-border bg-bench-bg/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("capture")}
          className="whitespace-nowrap shrink-0 text-left text-base font-semibold tracking-tight text-bench-ink hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bench-cyan rounded-sm"
        >
          CircuitLens AI
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Workspace navigation"
          className="flex items-center gap-5 sm:gap-7 text-sm"
        >
          <button
            type="button"
            onClick={() => onNavigate("capture")}
            className={`whitespace-nowrap shrink-0 py-1 font-medium transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bench-cyan rounded-xs ${
              view === "capture"
                ? "border-bench-cyan text-bench-ink"
                : "border-transparent text-bench-muted hover:text-bench-ink"
            }`}
          >
            Capture
          </button>
          <button
            type="button"
            onClick={() => onNavigate("diagnostics")}
            className={`whitespace-nowrap shrink-0 py-1 font-medium transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bench-cyan rounded-xs ${
              view === "diagnostics"
                ? "border-bench-cyan text-bench-ink"
                : "border-transparent text-bench-muted hover:text-bench-ink"
            }`}
          >
            Diagnostics
            {sessionCount > 0 && (
              <span className="ml-1.5 font-mono text-xs tabular-nums text-bench-dim">
                ({sessionCount})
              </span>
            )}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {view === "diagnostics" && hasActiveAnalysis ? (
            <button
              type="button"
              onClick={onExportReport}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-bench-cyan px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bench-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-bench-bg sm:px-4"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export Lab Report</span>
              <span className="sm:hidden">Export</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-bench-border-strong bg-bench-elevated px-3.5 py-2 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bench-cyan sm:px-4"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload Image</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

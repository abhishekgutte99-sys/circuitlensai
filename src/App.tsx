import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { CameraView } from "./components/CameraView";
import { DiagnosticTabs } from "./components/DiagnosticTabs";
import { EngineeringChat } from "./components/EngineeringChat";
import { Header } from "./components/Header";
import { ImageViewer } from "./components/ImageViewer";
import { SessionStrip } from "./components/SessionStrip";
import {
  analyzeCircuitImage,
  askCircuitFollowUp,
  fileToEncodedImage,
} from "./services/geminiService";
import type {
  CapturedFrame,
  ChatMessage,
  DiagnosticTabId,
  SampleBoard,
  WorkspaceView,
} from "./types/circuit";
import { downloadLabReport } from "./utils/exportMarkdown";

const STORAGE_KEY = "circuitlens_sessions_v1";
const MAX_STORED_FRAMES = 6;

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadStoredFrames(): CapturedFrame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CapturedFrame =>
          item &&
          typeof item.id === "string" &&
          typeof item.imageUrl === "string"
      )
      .map((item) => ({
        ...item,
        status:
          item.status === "analyzing"
            ? item.analysis
              ? "ready"
              : "queued"
            : item.status,
        checkedSteps: Array.isArray(item.checkedSteps)
          ? item.checkedSteps
          : [],
        chatMessages: Array.isArray(item.chatMessages)
          ? item.chatMessages
          : [],
      }));
  } catch {
    return [];
  }
}

export default function App() {
  const [frames, setFrames] = useState<CapturedFrame[]>(() =>
    loadStoredFrames()
  );
  const [activeFrameId, setActiveFrameId] = useState<string | null>(() => {
    const initial = loadStoredFrames();
    return initial[0]?.id ?? null;
  });
  const [view, setView] = useState<WorkspaceView>("capture");
  const [activeTab, setActiveTab] = useState<DiagnosticTabId>("components");
  const [sendingChatFrameId, setSendingChatFrameId] = useState<string | null>(
    null
  );
  const [globalError, setGlobalError] = useState<string>("");
  const [exportNotice, setExportNotice] = useState<boolean>(false);

  const globalUploadRef = useRef<HTMLInputElement | null>(null);
  const hintsRef = useRef<Record<string, string | undefined>>({});

  useEffect(() => {
    try {
      const toPersist = frames.slice(0, MAX_STORED_FRAMES);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toPersist));
    } catch {
      // Gracefully skip persistence if browser storage quota is exceeded by large images.
    }
  }, [frames]);

  const activeFrame =
    frames.find((f) => f.id === activeFrameId) ?? frames[0] ?? null;

  const isAnyScanning = frames.some((f) => f.status === "analyzing");

  const runAnalysis = useCallback(
    async (frameId: string, imageUrl: string, userHint?: string) => {
      setGlobalError("");
      setFrames((prev) =>
        prev.map((f) =>
          f.id === frameId
            ? { ...f, status: "analyzing", errorMessage: undefined }
            : f
        )
      );

      try {
        const result = await analyzeCircuitImage(imageUrl, userHint);
        setFrames((prev) =>
          prev.map((f) =>
            f.id === frameId
              ? {
                  ...f,
                  analysis: result.analysis,
                  width: f.width ?? result.width,
                  height: f.height ?? result.height,
                  status: "ready",
                  errorMessage: undefined,
                }
              : f
          )
        );
        setActiveTab("components");
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Diagnostic analysis failed. Please try again.";
        setGlobalError(message);
        setFrames((prev) =>
          prev.map((f) =>
            f.id === frameId
              ? { ...f, status: "error", errorMessage: message }
              : f
          )
        );
      }
    },
    []
  );

  const handleCaptureFrame = useCallback(
    async ({
      imageUrl,
      width,
      height,
      label,
      source,
      userHint,
      autoAnalyze,
    }: {
      imageUrl: string;
      width: number;
      height: number;
      label: string;
      source: "camera" | "upload" | "sample";
      userHint?: string;
      autoAnalyze: boolean;
    }) => {
      const id = createId("frame");
      if (userHint) {
        hintsRef.current[id] = userHint;
      }

      const newFrame: CapturedFrame = {
        id,
        label,
        imageUrl,
        mimeType: "image/jpeg",
        capturedAt: Date.now(),
        width,
        height,
        source,
        analysis: null,
        checkedSteps: [],
        chatMessages: [],
        status: autoAnalyze ? "analyzing" : "queued",
      };

      setFrames((prev) => [newFrame, ...prev]);
      setActiveFrameId(id);

      if (autoAnalyze) {
        setView("diagnostics");
        await runAnalysis(id, imageUrl, userHint);
      }
    },
    [runAnalysis]
  );

  const handleUploadFile = useCallback(
    async (file: File, userHint?: string, autoAnalyze = true) => {
      setGlobalError("");
      try {
        const encoded = await fileToEncodedImage(file);
        const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 42);
        await handleCaptureFrame({
          imageUrl: encoded.dataUrl,
          width: encoded.width,
          height: encoded.height,
          label: cleanName || "Uploaded Photo",
          source: "upload",
          userHint,
          autoAnalyze,
        });
      } catch (err: unknown) {
        setGlobalError(
          err instanceof Error
            ? err.message
            : "Could not read the selected image file."
        );
      }
    },
    [handleCaptureFrame]
  );

  const handleSelectSample = useCallback(
    async (sample: SampleBoard) => {
      await handleCaptureFrame({
        imageUrl: sample.imageUrl,
        width: 0,
        height: 0,
        label: sample.label,
        source: "sample",
        userHint: sample.suggestedHint,
        autoAnalyze: true,
      });
    },
    [handleCaptureFrame]
  );

  const handleAnalyzeExisting = useCallback(
    (frameId: string) => {
      const target = frames.find((f) => f.id === frameId);
      if (!target) return;
      setActiveFrameId(frameId);
      setView("diagnostics");
      runAnalysis(frameId, target.imageUrl, hintsRef.current[frameId]);
    },
    [frames, runAnalysis]
  );

  const handleSelectFromStrip = useCallback((frameId: string) => {
    setActiveFrameId(frameId);
    setGlobalError("");
    setView("diagnostics");
  }, []);

  const handleRemoveFrame = useCallback(
    (frameId: string) => {
      setFrames((prev) => {
        const next = prev.filter((f) => f.id !== frameId);
        if (activeFrameId === frameId) {
          setActiveFrameId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeFrameId]
  );

  const handleToggleStep = useCallback((frameId: string, stepId: string) => {
    setFrames((prev) =>
      prev.map((f) => {
        if (f.id !== frameId) return f;
        const exists = f.checkedSteps.includes(stepId);
        return {
          ...f,
          checkedSteps: exists
            ? f.checkedSteps.filter((id) => id !== stepId)
            : [...f.checkedSteps, stepId],
        };
      })
    );
  }, []);

  const handleSendQuestion = useCallback(
    async (frame: CapturedFrame, question: string) => {
      setGlobalError("");
      const userMsg: ChatMessage = {
        id: createId("msg"),
        role: "user",
        content: question,
        timestamp: Date.now(),
      };

      setFrames((prev) =>
        prev.map((f) =>
          f.id === frame.id
            ? { ...f, chatMessages: [...f.chatMessages, userMsg] }
            : f
        )
      );
      setSendingChatFrameId(frame.id);

      try {
        const answer = await askCircuitFollowUp(
          { ...frame, chatMessages: [...frame.chatMessages, userMsg] },
          question
        );
        const assistantMsg: ChatMessage = {
          id: createId("msg"),
          role: "assistant",
          content: answer,
          timestamp: Date.now(),
        };
        setFrames((prev) =>
          prev.map((f) =>
            f.id === frame.id
              ? { ...f, chatMessages: [...f.chatMessages, assistantMsg] }
              : f
          )
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not answer your follow-up question.";
        setGlobalError(message);
      } finally {
        setSendingChatFrameId(null);
      }
    },
    []
  );

  const handleClearChat = useCallback((frameId: string) => {
    setFrames((prev) =>
      prev.map((f) => (f.id === frameId ? { ...f, chatMessages: [] } : f))
    );
  }, []);

  const handleExportReport = useCallback(() => {
    if (!activeFrame || !activeFrame.analysis) return;
    downloadLabReport(activeFrame);
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 2600);
  }, [activeFrame]);

  return (
    <div className="flex min-h-screen flex-col bg-bench-bg text-bench-ink">
      {/* Hidden global file input for Header upload CTA */}
      <input
        ref={globalUploadRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleUploadFile(file, undefined, true);
            e.target.value = "";
          }
        }}
      />

      <Header
        view={view}
        hasActiveAnalysis={Boolean(activeFrame?.analysis)}
        sessionCount={frames.length}
        onNavigate={(nextView) => {
          setGlobalError("");
          setView(nextView);
        }}
        onUploadClick={() => globalUploadRef.current?.click()}
        onExportReport={handleExportReport}
      />

      {/* Quiet export confirmation banner */}
      {exportNotice && (
        <div
          role="status"
          className="border-b border-emerald-500/30 bg-emerald-950/35 px-4 py-2 text-center text-xs text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Markdown lab report downloaded for your record.
          </span>
        </div>
      )}

      {/* Explicit error banner */}
      {globalError && (
        <div
          role="alert"
          className="border-b border-rose-500/35 bg-rose-950/35 px-4 py-2.5 text-xs text-rose-200"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{globalError}</span>
            </span>
            <button
              type="button"
              onClick={() => setGlobalError("")}
              className="text-rose-200/80 underline-offset-2 hover:text-white hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex flex-1 flex-col">
        {view === "capture" ? (
          <CameraView
            onCaptureFrame={handleCaptureFrame}
            onUploadFile={handleUploadFile}
            onSelectSample={handleSelectSample}
            isBusy={isAnyScanning}
          />
        ) : (
          <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:py-6">
            {!activeFrame ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-bench-border bg-bench-surface px-6 py-16 text-center">
                <Camera
                  className="mb-3 h-8 w-8 text-bench-dim"
                  aria-hidden="true"
                />
                <h1 className="text-lg font-semibold text-bench-ink">
                  No circuit captured yet
                </h1>
                <p className="mt-1.5 max-w-md text-sm text-bench-muted">
                  Capture a breadboard, textbook schematic, or PCB with your camera, upload an image, or scan one of the ready-made sample captures.
                </p>
                <button
                  type="button"
                  onClick={() => setView("capture")}
                  className="mt-5 inline-flex items-center gap-2 rounded-md bg-bench-cyan px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
                >
                  Open Capture Studio
                </button>
              </div>
            ) : (
              <>
                {/* Quiet back/navigation bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setView("capture")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-bench-muted transition-colors hover:text-bench-ink"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back to Capture Viewfinder
                  </button>
                  <div className="text-xs text-bench-dim">
                    {activeFrame.analysis ? (
                      <span>
                        Press <span className="font-medium text-bench-ink">Export Lab Report</span> to save Markdown notes
                      </span>
                    ) : activeFrame.status === "queued" ? (
                      <button
                        type="button"
                        onClick={() => handleAnalyzeExisting(activeFrame.id)}
                        className="font-medium text-bench-cyan hover:underline"
                      >
                        Run analysis on this queued frame
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Split-view diagnostic workspace */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
                  <div className="lg:col-span-5">
                    <ImageViewer
                      frame={activeFrame}
                      isScanning={activeFrame.status === "analyzing"}
                      onRescan={() => handleAnalyzeExisting(activeFrame.id)}
                    />
                  </div>

                  <div className="lg:col-span-7">
                    {activeFrame.status === "analyzing" ? (
                      <DiagnosticSkeleton />
                    ) : activeFrame.analysis ? (
                      <DiagnosticTabs
                        analysis={activeFrame.analysis}
                        activeTab={activeTab}
                        onTabChange={setActiveTab}
                        checkedSteps={activeFrame.checkedSteps}
                        onToggleStep={(stepId) =>
                          handleToggleStep(activeFrame.id, stepId)
                        }
                      />
                    ) : (
                      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-md border border-bench-border bg-bench-surface p-8 text-center">
                        <AlertTriangle
                          className="mb-3 h-7 w-7 text-bench-amber"
                          aria-hidden="true"
                        />
                        <h2 className="text-base font-semibold text-bench-ink">
                          {activeFrame.status === "error"
                            ? "Analysis could not complete"
                            : "Snapshot queued for inspection"}
                        </h2>
                        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-bench-muted">
                          {activeFrame.errorMessage ||
                            "This captured frame has not been scanned yet. Click below to detect components, trace nets, and flag wiring faults."}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleAnalyzeExisting(activeFrame.id)}
                          className="mt-5 inline-flex items-center gap-2 rounded-md bg-bench-cyan px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          {activeFrame.status === "error"
                            ? "Retry Diagnostic Scan"
                            : "Analyze Snapshot"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pinned contextual follow-up engineering Q&A */}
                <EngineeringChat
                  frame={activeFrame}
                  isSending={sendingChatFrameId === activeFrame.id}
                  onSendQuestion={(question) =>
                    handleSendQuestion(activeFrame, question)
                  }
                  onClearChat={() => handleClearChat(activeFrame.id)}
                />
              </>
            )}
          </div>
        )}
      </main>

      {/* Session snapshot strip */}
      <SessionStrip
        frames={frames}
        activeFrameId={activeFrameId}
        onSelect={handleSelectFromStrip}
        onRemove={handleRemoveFrame}
        onAnalyze={handleAnalyzeExisting}
      />

      <footer className="border-t border-bench-border bg-bench-bg px-4 py-4 text-center text-xs text-bench-dim sm:px-6">
        Always verify power rails with a calibrated multimeter before energizing student circuits.
      </footer>
    </div>
  );
}

function DiagnosticSkeleton() {
  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-md border border-bench-border bg-bench-surface">
      <div className="border-b border-bench-border px-5 py-4">
        <div className="flex items-center gap-2 text-xs text-bench-cyan">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Inspecting components, wiring paths, and lab hazards...</span>
        </div>
        <div className="mt-3 h-5 w-2/3 animate-pulse rounded-sm bg-bench-elevated" />
        <div className="mt-2 h-3.5 w-full animate-pulse rounded-sm bg-bench-elevated/70" />
        <div className="mt-1.5 h-3.5 w-5/6 animate-pulse rounded-sm bg-bench-elevated/70" />
      </div>

      <div className="flex gap-6 border-b border-bench-border px-5 py-3">
        <div className="h-3.5 w-20 animate-pulse rounded-sm bg-bench-elevated" />
        <div className="h-3.5 w-20 animate-pulse rounded-sm bg-bench-elevated/60" />
        <div className="h-3.5 w-24 animate-pulse rounded-sm bg-bench-elevated/60" />
        <div className="h-3.5 w-24 animate-pulse rounded-sm bg-bench-elevated/60" />
      </div>

      <div className="flex-1 space-y-4 p-5">
        {[0, 1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="grid grid-cols-12 gap-4 border-b border-bench-border/50 pb-3"
          >
            <div className="col-span-4 h-4 animate-pulse rounded-sm bg-bench-elevated" />
            <div className="col-span-3 h-4 animate-pulse rounded-sm bg-bench-elevated/70" />
            <div className="col-span-4 h-4 animate-pulse rounded-sm bg-bench-elevated/60" />
            <div className="col-span-1 h-4 animate-pulse rounded-sm bg-bench-elevated/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

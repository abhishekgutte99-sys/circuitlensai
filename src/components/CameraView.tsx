import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import {
  Camera,
  CameraOff,
  Grid,
  Pause,
  Play,
  RefreshCw,
  Scan,
  Upload,
} from "lucide-react";
import { SAMPLE_BOARDS } from "../data/samples";
import { encodeCanvasToJpeg } from "../services/geminiService";
import type { SampleBoard } from "../types/circuit";

interface CameraViewProps {
  onCaptureFrame: (payload: {
    imageUrl: string;
    width: number;
    height: number;
    label: string;
    source: "camera" | "upload" | "sample";
    userHint?: string;
    autoAnalyze: boolean;
  }) => void;
  onUploadFile: (file: File, userHint?: string, autoAnalyze?: boolean) => void;
  onSelectSample: (sample: SampleBoard) => void;
  isBusy: boolean;
}

type CameraStatus = "initializing" | "active" | "denied" | "unavailable";

export function CameraView({
  onCaptureFrame,
  onUploadFile,
  onSelectSample,
  isBusy,
}: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraStatus, setCameraStatus] =
    useState<CameraStatus>("initializing");
  const [cameraError, setCameraError] = useState<string>("");
  const [showReticle, setShowReticle] = useState<boolean>(true);
  const [frozenData, setFrozenData] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [userHint, setUserHint] = useState<string>("");
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setFrozenData(null);
      setCameraError("");

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraStatus("unavailable");
        setCameraError(
          "Camera access is not supported in this browser context. Use Upload Image or a sample board below."
        );
        return;
      }

      setCameraStatus("initializing");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Autoplay fallback handled by muted + playsInline attributes.
          });
        }
        setCameraStatus("active");
      } catch (err: unknown) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraStatus("denied");
          setCameraError(
            "Camera permission was denied. Enable camera access in your browser bar or upload a circuit photo directly."
          );
        } else {
          setCameraStatus("unavailable");
          setCameraError(
            "No usable webcam or rear camera was detected on this device. Upload a photo or test a sample board."
          );
        }
      }
    },
    [stopStream]
  );

  useEffect(() => {
    startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  const snapshotCurrentVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return encodeCanvasToJpeg(canvas);
  };

  const handleToggleFreeze = () => {
    if (frozenData) {
      setFrozenData(null);
      return;
    }
    const encoded = snapshotCurrentVideo();
    if (encoded) {
      setFrozenData({
        dataUrl: encoded.dataUrl,
        width: encoded.width,
        height: encoded.height,
      });
    }
  };

  const handleCaptureAndAnalyze = (autoAnalyze: boolean) => {
    const captured =
      frozenData ??
      (() => {
        const encoded = snapshotCurrentVideo();
        return encoded
          ? {
              dataUrl: encoded.dataUrl,
              width: encoded.width,
              height: encoded.height,
            }
          : null;
      })();

    if (!captured) return;

    const timestampLabel = `Capture ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })}`;

    onCaptureFrame({
      imageUrl: captured.dataUrl,
      width: captured.width,
      height: captured.height,
      label: timestampLabel,
      source: "camera",
      userHint: userHint.trim() || undefined,
      autoAnalyze,
    });
    setFrozenData(null);
  };

  const handleSwitchCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file, userHint.trim() || undefined, true);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Live Viewfinder Stage (7 cols on desktop) */}
        <div className="lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1
                className="text-xl font-semibold tracking-tight text-bench-ink sm:text-2xl"
                style={{ textWrap: "balance" }}
              >
                Bench Camera Viewfinder
              </h1>
              <p className="mt-1 text-xs text-bench-muted sm:text-sm">
                Frame a breadboard, schematic page, PCB, or component straight-on under even light.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-bench-dim font-mono tabular-nums">
              <span>{facingMode === "environment" ? "Rear Lens" : "Front Lens"}</span>
              <span aria-hidden="true">·</span>
              <span>{frozenData ? "Frozen" : cameraStatus === "active" ? "Live Feed" : "Upload Mode"}</span>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative aspect-[4/3] w-full overflow-hidden rounded-md border transition-colors bench-reticle-bg ${
              isDragging
                ? "border-bench-cyan bg-bench-cyan-soft/30"
                : "border-bench-border"
            }`}
          >
            {/* Video feed */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                cameraStatus === "active" && !frozenData ? "block" : "hidden"
              }`}
            />

            {/* Frozen frame preview */}
            {frozenData && (
              <img
                src={frozenData.dataUrl}
                alt="Frozen camera capture ready for inspection"
                className="h-full w-full object-cover"
              />
            )}

            {/* Alignment reticle overlay when video or freeze is displayed */}
            {showReticle && (cameraStatus === "active" || frozenData) && (
              <svg
                aria-hidden="true"
                viewBox="0 0 400 300"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {/* Rule-of-thirds hairline guides */}
                <line
                  x1="133.3"
                  y1="0"
                  x2="133.3"
                  y2="300"
                  stroke="rgba(232, 238, 246, 0.22)"
                  strokeWidth="0.8"
                  strokeDasharray="4 4"
                />
                <line
                  x1="266.6"
                  y1="0"
                  x2="266.6"
                  y2="300"
                  stroke="rgba(232, 238, 246, 0.22)"
                  strokeWidth="0.8"
                  strokeDasharray="4 4"
                />
                <line
                  x1="0"
                  y1="100"
                  x2="400"
                  y2="100"
                  stroke="rgba(232, 238, 246, 0.22)"
                  strokeWidth="0.8"
                  strokeDasharray="4 4"
                />
                <line
                  x1="0"
                  y1="200"
                  x2="400"
                  y2="200"
                  stroke="rgba(232, 238, 246, 0.22)"
                  strokeWidth="0.8"
                  strokeDasharray="4 4"
                />
                {/* Center precision crosshair */}
                <line
                  x1="186"
                  y1="150"
                  x2="214"
                  y2="150"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="1.2"
                />
                <line
                  x1="200"
                  y1="136"
                  x2="200"
                  y2="164"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="1.2"
                />
                {/* Corner alignment brackets */}
                <path
                  d="M24 44 L24 24 L44 24"
                  fill="none"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="2"
                />
                <path
                  d="M356 24 L376 24 L376 44"
                  fill="none"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="2"
                />
                <path
                  d="M24 256 L24 276 L44 276"
                  fill="none"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="2"
                />
                <path
                  d="M356 276 L376 276 L376 256"
                  fill="none"
                  stroke="rgba(6, 182, 212, 0.85)"
                  strokeWidth="2"
                />
              </svg>
            )}

            {/* Initializing state */}
            {cameraStatus === "initializing" && !frozenData && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <Camera
                  className="mb-3 h-7 w-7 text-bench-dim"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-bench-ink">
                  Requesting camera feed...
                </p>
                <p className="mt-1 max-w-xs text-xs text-bench-muted">
                  Grant permission if prompted, or drop a circuit image directly into this frame.
                </p>
              </div>
            )}

            {/* Denied / Unavailable graceful fallback */}
            {(cameraStatus === "denied" || cameraStatus === "unavailable") &&
              !frozenData && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  <CameraOff
                    className="mb-3 h-8 w-8 text-bench-amber"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-bench-ink">
                    {cameraStatus === "denied"
                      ? "Camera Permission Required"
                      : "Camera Unavailable"}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-bench-muted">
                    {cameraError}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-md bg-bench-cyan px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Upload Circuit Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="inline-flex items-center gap-2 rounded-md border border-bench-border-strong bg-bench-elevated px-4 py-2 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry Camera
                    </button>
                  </div>
                </div>
              )}

            {/* Drag overlay */}
            {isDragging && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-sm font-semibold text-bench-cyan">
                Drop circuit image to inspect
              </div>
            )}
          </div>

          {/* Primary capture toolbar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={cameraStatus !== "active" && !frozenData}
                onClick={handleToggleFreeze}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-bench-border-strong bg-bench-elevated px-3.5 py-2 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan disabled:cursor-not-allowed disabled:opacity-45"
              >
                {frozenData ? (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume Live
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Freeze Frame
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-bench-border bg-bench-surface px-3.5 py-2 text-xs font-medium text-bench-muted transition-colors hover:border-bench-border-strong hover:text-bench-ink"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Switch Lens
              </button>

              <button
                type="button"
                onClick={() => setShowReticle((prev) => !prev)}
                aria-pressed={showReticle}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                  showReticle
                    ? "border-bench-cyan/50 bg-bench-cyan-soft/40 text-cyan-200"
                    : "border-bench-border bg-bench-surface text-bench-muted hover:text-bench-ink"
                }`}
              >
                <Grid className="h-3.5 w-3.5" aria-hidden="true" />
                Reticle
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={(cameraStatus !== "active" && !frozenData) || isBusy}
                onClick={() => handleCaptureAndAnalyze(false)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-bench-border-strong bg-bench-surface px-3.5 py-2 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan disabled:cursor-not-allowed disabled:opacity-45"
              >
                Queue Frame
              </button>
              <button
                type="button"
                disabled={(cameraStatus !== "active" && !frozenData) || isBusy}
                onClick={() => handleCaptureAndAnalyze(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-bench-cyan px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Scan className="h-3.5 w-3.5" aria-hidden="true" />
                Capture &amp; Analyze
              </button>
            </div>
          </div>

          {/* Optional lab context input */}
          <div className="mt-4">
            <label
              htmlFor="lab-context-hint"
              className="block text-xs font-medium text-bench-muted"
            >
              Optional lab context (supply voltage, target experiment, or symptom)
            </label>
            <input
              id="lab-context-hint"
              type="text"
              value={userHint}
              onChange={(e) => setUserHint(e.target.value)}
              placeholder="e.g., 5V USB supply, LED stays dim, verifying Experiment 3 op-amp gain"
              className="mt-1.5 w-full rounded-md border border-bench-border bg-bench-surface px-3 py-2 text-sm text-bench-ink placeholder:text-bench-dim focus:border-bench-cyan focus:outline-none"
            />
          </div>
        </div>

        {/* Right: Quick Upload & Sample Lab Benches (5 cols on desktop) */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Upload fallback block */}
          <div className="rounded-md border border-bench-border bg-bench-surface p-5">
            <h2 className="text-sm font-semibold text-bench-ink">
              Upload Bench Photo
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-bench-muted">
              Already photographed a breadboard, textbook schematic, or PCB on your phone? Import JPEG, PNG, or WEBP directly.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadFile(file, userHint.trim() || undefined, true);
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              className="mt-4 inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-md border border-bench-border-strong bg-bench-elevated px-4 py-2 text-xs font-medium text-bench-ink transition-colors hover:border-bench-cyan hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Choose Image File
            </button>
          </div>

          {/* Sample circuits strip */}
          <div>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-bench-ink">
                Try Sample Lab Captures
              </h2>
              <span className="text-xs text-bench-dim">Instant scan</span>
            </div>

            <div className="flex flex-col divide-y divide-bench-border overflow-hidden rounded-md border border-bench-border bg-bench-surface">
              {SAMPLE_BOARDS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onSelectSample(sample)}
                  className="group flex w-full items-center gap-3.5 p-3 text-left transition-colors hover:bg-bench-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bench-cyan disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="relative h-16 w-22 shrink-0 overflow-hidden rounded-sm border border-bench-border bg-slate-950">
                    <img
                      src={sample.imageUrl}
                      alt={sample.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-bench-ink group-hover:text-cyan-200 transition-colors">
                      {sample.label}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-bench-muted">
                      {sample.description}
                    </p>
                    <p className="mt-1 text-[11px] font-mono text-bench-dim">
                      {sample.mode}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Practical capture tips */}
          <div className="border-t border-bench-border pt-4 text-xs text-bench-muted">
            <p className="font-medium text-bench-ink">Capture guidelines</p>
            <ul className="mt-2 space-y-1.5 leading-relaxed">
              <li>Shoot perpendicular to breadboard rails so resistor color bands stay readable.</li>
              <li>Include the entire power rail and ground return path in frame for fault checks.</li>
              <li>Always disconnect power before performing continuity or resistance measurements.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

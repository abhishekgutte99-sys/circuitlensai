import type {
  CapturedFrame,
  ChatMessage,
  CircuitAnalysis,
} from "../types/circuit";

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.86;

export interface EncodedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

/**
 * Downscales and normalizes any HTMLImageElement/Blob/File/dataURL into a crisp
 * JPEG base64 payload suitable for fast multimodal analysis.
 */
export function encodeCanvasToJpeg(canvas: HTMLCanvasElement): EncodedImage {
  let targetW = canvas.width;
  let targetH = canvas.height;

  if (targetW > MAX_DIMENSION || targetH > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / targetW, MAX_DIMENSION / targetH);
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  let workingCanvas = canvas;
  if (targetW !== canvas.width || targetH !== canvas.height) {
    workingCanvas = document.createElement("canvas");
    workingCanvas.width = targetW;
    workingCanvas.height = targetH;
    const ctx = workingCanvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas context.");
    }
    ctx.drawImage(canvas, 0, 0, targetW, targetH);
  }

  const dataUrl = workingCanvas.toDataURL("image/jpeg", JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(",");
  return {
    dataUrl,
    base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
    mimeType: "image/jpeg",
    width: targetW,
    height: targetH,
  };
}

export async function fileToEncodedImage(file: File): Promise<EncodedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose a JPEG, PNG, or WEBP image file.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not read image data.");
    }
    ctx.drawImage(img, 0, 0);
    return encodeCanvasToJpeg(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function urlToEncodedImage(url: string): Promise<EncodedImage> {
  if (url.startsWith("data:")) {
    const commaIdx = url.indexOf(",");
    const header = url.slice(0, commaIdx);
    const mimeMatch = header.match(/^data:([^;]+)/);
    const img = await loadImage(url);
    return {
      dataUrl: url,
      base64: commaIdx >= 0 ? url.slice(commaIdx + 1) : url,
      mimeType: mimeMatch ? mimeMatch[1] : "image/jpeg",
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load sample image (${response.status}).`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImage(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not prepare sample image for analysis.");
    }
    ctx.drawImage(img, 0, 0);
    return encodeCanvasToJpeg(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image."));
    img.src = src;
  });
}

async function parseErrorResponse(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") {
      return data.error;
    }
  } catch {
    // Ignore JSON parse errors and fall through to HTTP status message.
  }
  return `Request failed with HTTP ${res.status}.`;
}

export async function analyzeCircuitImage(
  imageUrl: string,
  userHint?: string
): Promise<{ analysis: CircuitAnalysis; width: number; height: number }> {
  const encoded = await urlToEncodedImage(imageUrl);

  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      imageBase64: encoded.base64,
      mimeType: encoded.mimeType,
      userHint: userHint?.trim() || undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = await response.json();
  if (!data?.analysis) {
    throw new Error("Server returned an incomplete diagnostic response.");
  }

  return {
    analysis: normalizeAnalysis(data.analysis),
    width: encoded.width,
    height: encoded.height,
  };
}

export async function askCircuitFollowUp(
  frame: CapturedFrame,
  question: string
): Promise<string> {
  const encoded = await urlToEncodedImage(frame.imageUrl);

  const priorMessages = frame.chatMessages
    .slice(-10)
    .map((m: ChatMessage) => ({
      role: m.role,
      content: m.content,
    }));

  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      imageBase64: encoded.base64,
      mimeType: encoded.mimeType,
      analysis: frame.analysis,
      messages: priorMessages,
      question,
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = await response.json();
  if (typeof data?.answer !== "string" || !data.answer.trim()) {
    throw new Error("Empty answer received from server.");
  }

  return data.answer.trim();
}

function normalizeAnalysis(raw: Partial<CircuitAnalysis>): CircuitAnalysis {
  const validModes = new Set([
    "breadboard",
    "schematic",
    "component",
    "pcb",
    "unknown",
  ]);
  const detectedMode =
    raw.detectedMode && validModes.has(raw.detectedMode)
      ? raw.detectedMode
      : "unknown";

  return {
    detectedMode,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : "Captured Circuit Inspection",
    summary:
      typeof raw.summary === "string"
        ? raw.summary.trim()
        : "No summary was provided.",
    components: Array.isArray(raw.components) ? raw.components : [],
    connections: Array.isArray(raw.connections) ? raw.connections : [],
    faultsAndWarnings: Array.isArray(raw.faultsAndWarnings)
      ? raw.faultsAndWarnings
      : [],
    formulaeAndTheory: Array.isArray(raw.formulaeAndTheory)
      ? raw.formulaeAndTheory
      : [],
    nextSteps: Array.isArray(raw.nextSteps)
      ? raw.nextSteps.map((step, index) => ({
          ...step,
          id:
            typeof step.id === "string" && step.id.trim()
              ? step.id
              : `step-${index + 1}`,
        }))
      : [],
  };
}
